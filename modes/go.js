/**
 * 围棋玩法模块（9 路）。
 * 规则与 AI 在 utils/go.js，这里只负责交互、状态和绘制。
 * 交互：点空点落子；「虚手」跳过一手；「终局」立刻数子结算。
 */

const core = require('../core.js');
const ui = require('../ui.js');
const go = require('../utils/go.js');
const GUIDES = require('../guides/go.js');

const C = core.C;

const LEVELS = [
    { key: 'easy', name: '简单', desc: '电脑落子随意，只看眼前的吃子' },
    { key: 'medium', name: '中等', desc: '电脑会救子、会紧气，但不算劫' },
    { key: 'hard', name: '困难', desc: '电脑会预判你的反打，不轻易送吃' },
    { key: 'hell', name: '地狱', desc: '电脑预判更深，围空和战斗都更稳' },
];

const DEFAULT_LEVEL = 'hard';

const ORDERS = [
    { key: 'first', name: '我先手', sub: '执黑先行' },
    { key: 'second', name: '我后手', sub: '执白后行' },
];

const STARS = [
    [2, 2],
    [2, 6],
    [6, 2],
    [6, 6],
    [4, 4],
];

function levelItem(key) {
    for (let i = 0; i < LEVELS.length; i++) {
        if (LEVELS[i].key === key) {
            return LEVELS[i];
        }
    }
    return null;
}

function create(host) {
    let layout = ui.computeLayout(1);
    let aiTimer = null;
    let guideLayout = null;

    const state = {
        screen: 'setup',
        setupOpen: true,
        guideOpen: false,
        guideIndex: 0,
        level: DEFAULT_LEVEL,
        order: 'first',
        board: go.createBoard(),
        koBoard: null, // 对手落子之前的局面，走成它就是打劫
        history: [], // 每步 { r, c, color, who, captured, pass, time, cost }
        playerColor: go.BLACK,
        aiColor: go.WHITE,
        turn: 'player',
        passes: 0,
        lastMove: null,
        gameOver: false,
        thinking: false,
        locked: false,
        undoUsed: false,
        moveCount: 0,
        playerMoveCount: 0,
        aiMoveCount: 0,
        playerCaptures: 0,
        aiCaptures: 0,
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

    function colorLabel() {
        return state.playerColor === go.BLACK ? '黑子' : '白子';
    }

    // 按历史重放棋盘（悔棋用）
    function replay(history) {
        let b = go.createBoard();
        for (let i = 0; i < history.length; i++) {
            const h = history[i];
            if (h.pass) {
                continue;
            }
            const res = go.tryMove(b, h.r, h.c, h.color, null);
            if (res.ok) {
                b = res.board;
            }
        }
        return b;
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
        state.board = go.createBoard();
        state.koBoard = null;
        state.history = [];
        state.passes = 0;
        state.lastMove = null;
        state.moveCount = 0;
        state.playerMoveCount = 0;
        state.aiMoveCount = 0;
        state.playerCaptures = 0;
        state.aiCaptures = 0;
        state.lastMoveTime = '--:--:--';
        state.lastMoveCost = '';
        state.undoUsed = false;
        state.result = null;
        state.statusText = '请选择难度和先后手';
        core.requestRender();
    }

    function onStartTap() {
        clearAiTimer();
        state.board = go.createBoard();
        state.koBoard = null;
        state.history = [];
        state.playerColor = state.order === 'first' ? go.BLACK : go.WHITE;
        state.aiColor = go.opponent(state.playerColor);
        state.turn = state.order === 'first' ? 'player' : 'ai';
        state.passes = 0;
        state.lastMove = null;
        state.gameOver = false;
        state.locked = false;
        state.thinking = false;
        state.undoUsed = false;
        state.result = null;
        state.moveCount = 0;
        state.playerMoveCount = 0;
        state.aiMoveCount = 0;
        state.playerCaptures = 0;
        state.aiCaptures = 0;
        state.lastMoveTime = '--:--:--';
        state.lastMoveCost = '';
        state.screen = 'play';
        state.setupOpen = false;
        state.turnStartAt = Date.now();
        state.statusText =
            state.order === 'first' ? '轮到你落子（你执黑先手）' : '电脑先手，正在思考…';
        core.requestRender();

        if (state.order !== 'first') {
            scheduleAiMove();
        }
    }

    function record(who, costLabel, clock) {
        state.moveCount = state.history.length;
        if (who === '你') {
            state.playerMoveCount++;
        } else {
            state.aiMoveCount++;
        }
        state.lastMoveTime = clock;
        state.lastMoveCost = costLabel;
    }

    function tickClock(who) {
        const now = new Date();
        const clock = core.formatClock(now);
        const costMs = state.turnStartAt ? now.getTime() - state.turnStartAt : 0;
        const costText = (Math.max(0, costMs) / 1000).toFixed(1) + ' 秒';
        state.turnStartAt = now.getTime();
        return { clock: clock, costLabel: who + '用时 ' + costText };
    }

    // 落子：成功返回 true
    function doMove(r, c, color, who) {
        const res = go.tryMove(state.board, r, c, color, state.koBoard);
        if (!res.ok) {
            return false;
        }
        const t = tickClock(who);
        state.koBoard = go.cloneBoard(state.board);
        state.board = res.board;
        state.history.push({
            r: r,
            c: c,
            color: color,
            who: who,
            captured: res.captured.length,
            pass: false,
            time: t.clock,
            cost: t.costLabel,
        });
        state.passes = 0;
        state.lastMove = [r, c];
        if (who === '你') {
            state.playerCaptures += res.captured.length;
        } else {
            state.aiCaptures += res.captured.length;
        }
        record(who, t.costLabel, t.clock);
        return true;
    }

    function doPass(who) {
        const t = tickClock(who);
        state.koBoard = go.cloneBoard(state.board);
        state.history.push({
            r: -1,
            c: -1,
            color: 0,
            who: who,
            captured: 0,
            pass: true,
            time: t.clock,
            cost: t.costLabel,
        });
        state.passes++;
        state.lastMove = null;
        record(who, t.costLabel, t.clock);
    }

    function finishGame() {
        clearAiTimer();
        state.gameOver = true;
        state.locked = true;
        state.thinking = false;
        state.turn = 'over';

        const sc = go.score(state.board);
        const mine = state.playerColor === go.BLACK ? sc.black : sc.white;
        const theirs = state.playerColor === go.BLACK ? sc.white : sc.black;
        const playerWon = mine > theirs;

        state.statusText = playerWon ? '数子结束，你赢了' : '数子结束，你输了';
        state.result = {
            title: playerWon ? '你赢了' : '你输了',
            content:
                '黑方 ' +
                sc.black +
                ' 目，白方 ' +
                sc.white +
                ' 目（含贴 ' +
                go.KOMI +
                '）。本局共 ' +
                state.moveCount +
                ' 手。',
        };
    }

    function scheduleAiMove() {
        clearAiTimer();
        state.locked = true;
        aiTimer = setTimeout(function () {
            aiTimer = null;
            if (state.gameOver || state.screen !== 'play') {
                return;
            }
            const m = go.chooseMove(state.board, state.aiColor, state.level, state.koBoard);
            if (m) {
                doMove(m.r, m.c, state.aiColor, '电脑');
            } else {
                doPass('电脑');
            }
            state.locked = false;

            if (state.passes >= 2 || go.isFull(state.board)) {
                finishGame();
                core.requestRender();
                return;
            }
            state.turn = 'player';
            state.thinking = false;
            state.statusText = state.passes === 1 ? '电脑虚手了，你可以继续下或点「终局」' : '轮到你落子';
            core.requestRender();
        }, 350);
    }

    function onBoardTap(x, y) {
        if (state.screen !== 'play' || state.gameOver || state.locked) {
            return;
        }
        const b = layout.board;
        const cell = b.w / go.N;
        const c = Math.floor((x - b.x) / cell);
        const r = Math.floor((y - b.y) / cell);
        if (!go.inBounds(r, c)) {
            return;
        }
        if (state.board[r][c] !== go.EMPTY) {
            state.statusText = '这里已经有子了';
            core.requestRender();
            return;
        }

        const res = go.tryMove(state.board, r, c, state.playerColor, state.koBoard);
        if (!res.ok) {
            state.statusText =
                res.reason === 'ko' ? '打劫：不能立刻走回上一手' : '不能自杀，换个位置';
            core.requestRender();
            return;
        }

        doMove(r, c, state.playerColor, '你');

        if (go.isFull(state.board)) {
            finishGame();
            core.requestRender();
            return;
        }
        state.turn = 'ai';
        state.thinking = true;
        state.statusText = '电脑正在思考…';
        core.requestRender();
        scheduleAiMove();
    }

    function onPassTap() {
        if (state.screen !== 'play' || state.gameOver || state.locked) {
            return;
        }
        doPass('你');
        if (state.passes >= 2) {
            finishGame();
            core.requestRender();
            return;
        }
        state.turn = 'ai';
        state.thinking = true;
        state.statusText = '你虚手了，电脑正在思考…';
        core.requestRender();
        scheduleAiMove();
    }

    function onFinishTap() {
        if (state.screen !== 'play' || state.gameOver) {
            return;
        }
        finishGame();
        core.requestRender();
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
        state.board = replay(kept);
        state.history = kept;
        state.moveCount = kept.length;

        let playerCount = 0;
        let aiCount = 0;
        let playerCap = 0;
        let aiCap = 0;
        let passes = 0;
        for (let i = 0; i < kept.length; i++) {
            const h = kept[i];
            if (h.who === '你') {
                playerCount++;
                playerCap += h.captured;
            } else {
                aiCount++;
                aiCap += h.captured;
            }
            passes = h.pass ? passes + 1 : 0;
        }

        const last = kept.length > 0 ? kept[kept.length - 1] : null;
        state.playerMoveCount = playerCount;
        state.aiMoveCount = aiCount;
        state.playerCaptures = playerCap;
        state.aiCaptures = aiCap;
        state.passes = passes;
        state.koBoard = kept.length >= 2 ? replay(kept.slice(0, kept.length - 1)) : null;
        state.lastMove = last && !last.pass ? [last.r, last.c] : null;
        state.lastMoveTime = last ? last.time : '--:--:--';
        state.lastMoveCost = last ? last.cost : '';
        state.undoUsed = true;
        state.thinking = false;
        state.turn = 'player';
        state.turnStartAt = Date.now();
        state.statusText = '已悔棋一步，轮到你落子（本局悔棋机会已用完）';
        core.requestRender();
    }

    // ---------- 绘制 ----------

    function boardStones() {
        const list = [];
        for (let r = 0; r < go.N; r++) {
            for (let c = 0; c < go.N; c++) {
                const v = state.board[r][c];
                if (v !== go.EMPTY) {
                    list.push([r, c, v === go.BLACK ? 'b' : 'w']);
                }
            }
        }
        return list;
    }

    function drawBoard() {
        const b = layout.board;
        ui.drawGridBoard(b.x, b.y, b.w, go.N, {
            stones: boardStones(),
            stars: STARS,
            last: state.lastMove,
        });
        core.addHit(b.x, b.y, b.w, b.h, onBoardTap);
    }

    function drawSide() {
        const level = levelItem(state.level);
        const sub =
            '围空多者胜 · ' +
            (level ? level.name : '困难') +
            '难度 · 你执' +
            colorLabel() +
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
                          label: state.undoUsed ? '已悔' : '悔棋',
                          disabled: !canUndoNow(),
                          accent: C.blue,
                          onTap: onUndoTap,
                      },
                      { label: '虚手', onTap: onPassTap },
                      { label: '终局', onTap: onFinishTap },
                      { label: '重开', onTap: openSetup },
                  ];

        ui.drawSide(layout.side, {
            title: '围棋',
            sub: sub,
            stats: [
                { label: '操作数', value: state.moveCount },
                { label: '你提子', value: state.playerCaptures },
                { label: '电脑提子', value: state.aiCaptures },
            ],
            timeLabel: '落子时间',
            timeText: state.lastMoveTime,
            costText: state.lastMoveCost,
            statusText: state.statusText,
            thinking: state.thinking,
            buttons: buttons,
            hint: state.screen === 'setup' ? '选择难度和先后手后开局' : '白方贴 3.5 目 · 每局只能悔棋一步',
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
            layout = ui.computeLayout(1);
        },
        draw: draw,
    };
}

module.exports = {
    id: 'go',
    name: '围棋',
    tagline: '围空多者胜',
    desc: '9×9 棋盘，中国规则数子，白方贴 3.5 目',
    accent: '#2e9e5b',
    create: create,
};
