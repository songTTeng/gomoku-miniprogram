/**
 * 象棋玩法模块。
 * 规则与 AI 在 utils/xiangqi.js，这里只负责交互、状态和绘制。
 * 交互：点自己的子选中（蓝圈 + 可走位置提示），再点目标格走子。
 */

const core = require('../core.js');
const ui = require('../ui.js');
const xq = require('../utils/xiangqi.js');
const GUIDES = require('../guides/xiangqi.js');

const C = core.C;

const LEVELS = [
    { key: 'easy', name: '简单', desc: '电脑只看眼前一步，经常白送子' },
    { key: 'medium', name: '中等', desc: '电脑能看两步，会主动吃你的子' },
    { key: 'hard', name: '困难', desc: '电脑往后算三步，会设伏' },
    { key: 'hell', name: '地狱', desc: '电脑往后算四步，杀法很准' },
];

const DEFAULT_LEVEL = 'hard';

const ORDERS = [
    { key: 'first', name: '我先手', sub: '执红先行' },
    { key: 'second', name: '我后手', sub: '执黑后行' },
];

function levelItem(key) {
    for (let i = 0; i < LEVELS.length; i++) {
        if (LEVELS[i].key === key) {
            return LEVELS[i];
        }
    }
    return null;
}

function sideName(side) {
    return side > 0 ? '红方' : '黑方';
}

function create(host) {
    let layout = ui.computeLayout(10 / 9);
    let aiTimer = null;
    let guideLayout = null;

    const state = {
        screen: 'setup',
        setupOpen: true,
        guideOpen: false,
        guideIndex: 0,
        level: DEFAULT_LEVEL,
        order: 'first',
        board: xq.createBoard(),
        history: [], // 每步 { fr, fc, tr, tc, moved, captured, who, time, cost }
        playerSide: xq.RED,
        aiSide: xq.BLACK,
        turn: 'player',
        selected: null, // { r, c }
        targets: [],
        lastMove: null,
        gameOver: false,
        thinking: false,
        locked: false,
        undoUsed: false,
        moveCount: 0,
        playerMoveCount: 0,
        aiMoveCount: 0,
        lastMoveTime: '--:--:--',
        lastMoveCost: '',
        statusText: '请选择难度和先后手',
        result: null,
        turnStartAt: 0,
    };

    function clearAiTimer() {
        if (aiTimer) {
            clearTimeout(aiTimer);
            aiTimer = null;
        }
    }

    function canUndoNow() {
        return (
            !state.undoUsed &&
            !state.gameOver &&
            !state.locked &&
            state.turn === 'player' &&
            state.playerMoveCount > 0
        );
    }

    function sideLabel() {
        return state.playerSide > 0 ? '红子' : '黑子';
    }

    // ---------- 对局流程 ----------

    function openSetup() {
        clearAiTimer();
        state.screen = 'setup';
        state.setupOpen = true;
        state.guideOpen = false;
        state.gameOver = true;
        state.locked = true;
        state.thinking = false;
        state.board = xq.createBoard();
        state.history = [];
        state.selected = null;
        state.targets = [];
        state.lastMove = null;
        state.moveCount = 0;
        state.playerMoveCount = 0;
        state.aiMoveCount = 0;
        state.lastMoveTime = '--:--:--';
        state.lastMoveCost = '';
        state.undoUsed = false;
        state.result = null;
        state.statusText = '请选择难度和先后手';
        core.requestRender();
    }

    function onStartTap() {
        clearAiTimer();
        state.board = xq.createBoard();
        state.history = [];
        state.playerSide = state.order === 'first' ? xq.RED : xq.BLACK;
        state.aiSide = -state.playerSide;
        state.turn = state.order === 'first' ? 'player' : 'ai';
        state.selected = null;
        state.targets = [];
        state.lastMove = null;
        state.gameOver = false;
        state.locked = false;
        state.thinking = false;
        state.undoUsed = false;
        state.result = null;
        state.moveCount = 0;
        state.playerMoveCount = 0;
        state.aiMoveCount = 0;
        state.lastMoveTime = '--:--:--';
        state.lastMoveCost = '';
        state.screen = 'play';
        state.setupOpen = false;
        state.turnStartAt = Date.now();
        state.statusText =
            state.order === 'first' ? '轮到你走子（你执红先手）' : '电脑先手，正在思考…';
        core.requestRender();

        if (state.order !== 'first') {
            scheduleAiMove();
        }
    }

    function applyMove(m, who) {
        const moved = state.board[m.fr][m.fc];
        const captured = state.board[m.tr][m.tc];
        state.board[m.tr][m.tc] = moved;
        state.board[m.fr][m.fc] = 0;

        const now = new Date();
        const clock = core.formatClock(now);
        const costMs = state.turnStartAt ? now.getTime() - state.turnStartAt : 0;
        const costText = (Math.max(0, costMs) / 1000).toFixed(1) + ' 秒';
        state.turnStartAt = now.getTime();

        const isPlayer = who === '你';
        const costLabel = who + '用时 ' + costText;

        state.history.push({
            fr: m.fr,
            fc: m.fc,
            tr: m.tr,
            tc: m.tc,
            moved: moved,
            captured: captured,
            who: who,
            time: clock,
            cost: costLabel,
        });

        state.moveCount = state.history.length;
        if (isPlayer) {
            state.playerMoveCount++;
        } else {
            state.aiMoveCount++;
        }
        state.lastMoveTime = clock;
        state.lastMoveCost = costLabel;
        state.lastMove = { from: [m.fr, m.fc], to: [m.tr, m.tc] };
        state.selected = null;
        state.targets = [];
    }

    function finishGame(playerWon, reason) {
        clearAiTimer();
        state.gameOver = true;
        state.locked = true;
        state.thinking = false;
        state.turn = 'over';

        const title = playerWon ? '你赢了' : '你输了';
        state.statusText = playerWon ? reason + '，你赢了' : reason + '，你输了';
        state.result = {
            title: title,
            content:
                reason +
                '。本局共 ' +
                state.moveCount +
                ' 步：你走 ' +
                state.playerMoveCount +
                ' 步，电脑走 ' +
                state.aiMoveCount +
                ' 步。',
        };
    }

    // 返回 true 表示对局已结束
    function checkGameEnd(nextSide) {
        const st = xq.status(state.board, nextSide);
        if (!st.noMoves) {
            return false;
        }
        // 绝杀（被将军）或困毙（无子可动）都判负
        const reason = st.inCheck ? '绝杀' : '困毙';
        finishGame(nextSide === state.aiSide, reason);
        return true;
    }

    function scheduleAiMove() {
        clearAiTimer();
        state.locked = true;
        aiTimer = setTimeout(function () {
            aiTimer = null;
            if (state.gameOver || state.screen !== 'play') {
                return;
            }
            const m = xq.chooseMove(state.board, state.aiSide, state.level);
            state.locked = false;
            if (!m) {
                finishGame(true, '困毙');
                core.requestRender();
                return;
            }
            applyMove(m, '电脑');

            if (checkGameEnd(state.playerSide)) {
                core.requestRender();
                return;
            }
            state.turn = 'player';
            state.thinking = false;
            state.statusText = xq.isInCheck(state.board, state.playerSide)
                ? '将军！请应将'
                : '轮到你走子';
            core.requestRender();
        }, 400);
    }

    function onBoardTap(x, y) {
        if (state.screen !== 'play' || state.gameOver || state.locked) {
            return;
        }
        const b = layout.board;
        const cell = b.w / xq.COLS;
        const c = Math.floor((x - b.x) / cell);
        const r = Math.floor((y - b.y) / cell);
        if (!xq.inBounds(r, c)) {
            return;
        }

        // 已选中棋子：点在可走位置上就落子
        if (state.selected) {
            for (let i = 0; i < state.targets.length; i++) {
                if (state.targets[i][0] === r && state.targets[i][1] === c) {
                    applyMove(
                        { fr: state.selected.r, fc: state.selected.c, tr: r, tc: c },
                        '你'
                    );
                    if (checkGameEnd(state.aiSide)) {
                        core.requestRender();
                        return;
                    }
                    state.turn = 'ai';
                    state.thinking = true;
                    state.statusText = xq.isInCheck(state.board, state.aiSide)
                        ? '将军！电脑正在应将…'
                        : '电脑正在思考…';
                    core.requestRender();
                    scheduleAiMove();
                    return;
                }
            }
        }

        // 点自己的子：切换选中
        const p = state.board[r][c];
        if (p !== 0 && (p > 0) === (state.playerSide > 0)) {
            state.selected = { r: r, c: c };
            const moves = xq.legalMovesFrom(state.board, state.playerSide, r, c);
            state.targets = [];
            for (let i = 0; i < moves.length; i++) {
                state.targets.push([moves[i].tr, moves[i].tc]);
            }
            state.statusText =
                moves.length > 0
                    ? '已选中' + xq.pieceChar(p) + '，点蓝点走子'
                    : '这个子暂时走不了';
            core.requestRender();
            return;
        }

        // 点别处：取消选中
        if (state.selected) {
            state.selected = null;
            state.targets = [];
            state.statusText = '轮到你走子';
            core.requestRender();
        }
    }

    // 悔棋：撤销玩家最近一步（电脑随后的应手一并撤回），每局仅限一次
    function onUndoTap() {
        if (state.screen !== 'play' || state.gameOver || state.locked || state.undoUsed) {
            return;
        }
        if (state.turn !== 'player') {
            return;
        }

        let idx = -1;
        for (let i = state.history.length - 1; i >= 0; i--) {
            if (state.history[i].who === '你') {
                idx = i;
                break;
            }
        }
        if (idx < 0) {
            return;
        }

        const kept = state.history.slice(0, idx);
        const board = xq.createBoard();
        let playerCount = 0;
        let aiCount = 0;
        for (let i = 0; i < kept.length; i++) {
            const h = kept[i];
            board[h.tr][h.tc] = h.moved;
            board[h.fr][h.fc] = 0;
            if (h.who === '你') {
                playerCount++;
            } else {
                aiCount++;
            }
        }

        const last = kept.length > 0 ? kept[kept.length - 1] : null;

        state.board = board;
        state.history = kept;
        state.moveCount = kept.length;
        state.playerMoveCount = playerCount;
        state.aiMoveCount = aiCount;
        state.lastMoveTime = last ? last.time : '--:--:--';
        state.lastMoveCost = last ? last.cost : '';
        state.lastMove = last
            ? { from: [last.fr, last.fc], to: [last.tr, last.tc] }
            : null;
        state.selected = null;
        state.targets = [];
        state.undoUsed = true;
        state.thinking = false;
        state.turn = 'player';
        state.turnStartAt = Date.now();
        state.statusText = '已悔棋一步，轮到你走子（本局悔棋机会已用完）';
        core.requestRender();
    }

    // ---------- 绘制 ----------

    function boardPieces() {
        const list = [];
        for (let r = 0; r < xq.ROWS; r++) {
            for (let c = 0; c < xq.COLS; c++) {
                const p = state.board[r][c];
                if (p !== 0) {
                    list.push({ r: r, c: c, side: p > 0 ? 'r' : 'b', char: xq.pieceChar(p) });
                }
            }
        }
        return list;
    }

    // 当前该走的一方被将军时，返回提示文案和被将军的将/帅坐标
    function checkInfo() {
        if (state.screen !== 'play' || state.gameOver) {
            return null;
        }
        const side = state.turn === 'player' ? state.playerSide : state.aiSide;
        if (!xq.isInCheck(state.board, side)) {
            return null;
        }
        const king = xq.findGeneral(state.board, side);
        return {
            king: king ? [king.r, king.c] : null,
            text: side === state.playerSide ? '将军！你必须应将' : '将军！电脑正在应将',
        };
    }

    function drawBoard() {
        const b = layout.board;
        const cell = b.w / xq.COLS;
        const check = checkInfo();
        ui.drawXiangqiBoard(b.x, b.y, cell, {
            pieces: boardPieces(),
            selected: state.selected ? [state.selected.r, state.selected.c] : null,
            targets: state.targets,
            last: state.lastMove,
            checkKing: check ? check.king : null,
        });
        core.addHit(b.x, b.y, b.w, b.h, onBoardTap);
    }

    function drawSide() {
        const level = levelItem(state.level);
        const check = checkInfo();
        const sub =
            '将死对方即胜 · ' +
            (level ? level.name : '困难') +
            '难度 · 你执' +
            sideLabel() +
            (state.order === 'first' ? '先手' : '后手');

        const buttons =
            state.screen === 'setup'
                ? [
                      {
                          label: '开始对局',
                          primary: true,
                          onTap: function () {
                              state.setupOpen = true;
                              core.requestRender();
                          },
                      },
                  ]
                : [
                      {
                          label: state.undoUsed ? '悔棋已用完' : '悔棋',
                          disabled: !canUndoNow(),
                          accent: C.blue,
                          onTap: onUndoTap,
                      },
                      { label: '重新开始', onTap: openSetup },
                  ];

        ui.drawSide(layout.side, {
            title: '象棋',
            sub: sub,
            stats: [
                { label: '操作数', value: state.moveCount },
                { label: '你走子', value: state.playerMoveCount },
                { label: '电脑走子', value: state.aiMoveCount },
            ],
            timeLabel: '走子时间',
            timeText: state.lastMoveTime,
            costText: state.lastMoveCost,
            statusText: state.statusText,
            check: check ? check.text : null,
            thinking: state.thinking,
            buttons: buttons,
            hint: state.screen === 'setup' ? '选择难度和先后手后开局' : '每局只能悔棋一步',
            onGuide: openGuide,
            onHome: host.goHome,
        });
    }

    function openGuide() {
        state.guideOpen = true;
        state.guideIndex = 0;
        core.requestRender();
    }

    function drawGuide() {
        guideLayout = ui.drawGuide(GUIDES[state.guideIndex], state.guideIndex, GUIDES.length, {
            onBack: function () {
                state.guideOpen = false;
                core.requestRender();
            },
            onPrev: function () {
                if (state.guideIndex > 0) {
                    state.guideIndex--;
                    core.requestRender();
                }
            },
            onNext: function () {
                if (state.guideIndex < GUIDES.length - 1) {
                    state.guideIndex++;
                } else {
                    state.guideOpen = false;
                }
                core.requestRender();
            },
        });
    }

    function draw() {
        if (state.guideOpen) {
            drawGuide();
            return;
        }
        drawBoard();
        drawSide();

        if (state.screen === 'setup' && state.setupOpen) {
            ui.drawSetup({
                title: '开始对局',
                desc: '选择难度，并确认你先手还是后手',
                levels: LEVELS,
                level: state.level,
                orders: ORDERS,
                order: state.order,
                onLevel: function (key) {
                    state.level = key;
                    core.requestRender();
                },
                onOrder: function (key) {
                    state.order = key;
                    core.requestRender();
                },
                onStart: onStartTap,
                onGuide: openGuide,
                onClose: function () {
                    state.setupOpen = false;
                    state.statusText = '点击「开始对局」选择难度和先后手';
                    core.requestRender();
                },
            });
        } else if (state.result) {
            ui.drawResult({
                title: state.result.title,
                content: state.result.content,
                onConfirm: openSetup,
            });
        }
    }

    return {
        state: state,
        layout: function () {
            return layout;
        },
        guideLayout: function () {
            return guideLayout;
        },
        enter: function () {
            openSetup();
        },
        leave: function () {
            clearAiTimer();
        },
        resize: function () {
            layout = ui.computeLayout(10 / 9);
        },
        draw: draw,
    };
}

module.exports = {
    id: 'xiangqi',
    name: '象棋',
    tagline: '将死对方即胜',
    desc: '9×10 棋盘，红先黑后，将死或困毙对方',
    accent: '#e34d59',
    create: create,
};
