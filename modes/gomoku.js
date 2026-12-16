/**
 * 五子棋玩法模块。
 * 规则与 AI 在 utils/rules.js、utils/ai.js，这里只负责交互、状态和绘制。
 */

const core = require('../core.js');
const ui = require('../ui.js');
const rules = require('../utils/rules.js');
const ai = require('../utils/ai.js');
const GUIDES = require('../guides/gomoku.js');

const env = core.env;
const C = core.C;

const SIZE = rules.SIZE;
const EMPTY = rules.EMPTY;
const BLACK = rules.BLACK;
const WHITE = rules.WHITE;

const LEVELS = [
    { key: 'easy', name: '简单', desc: '电脑随手落子，偶尔会漏看你的杀棋' },
    { key: 'medium', name: '中等', desc: '电脑会堵你的连珠，但不会往后算杀' },
    { key: 'hard', name: '困难', desc: '电脑向后推演四层，攻守兼备' },
    { key: 'hell', name: '地狱', desc: '电脑先算杀再推演六层，几乎不留活路' },
];

const DEFAULT_LEVEL = 'hard';

const ORDERS = [
    { key: 'first', name: '我先手', sub: '执黑先行' },
    { key: 'second', name: '我后手', sub: '执白后行' },
];

const STARS = [
    [3, 3],
    [3, 11],
    [11, 3],
    [11, 11],
    [7, 7],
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
        screen: 'setup', // 'setup' | 'play'
        setupOpen: true,
        guideOpen: false,
        guideIndex: 0,
        level: DEFAULT_LEVEL,
        order: 'first',
        board: rules.createBoard(),
        moves: [],
        playerColor: BLACK,
        aiColor: WHITE,
        turn: 'player',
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
        winCells: null,
        result: null,
        review: false,
        reviewTitle: '',
        reviewDetail: [],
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

    function colorName() {
        return state.playerColor === BLACK ? '黑子' : '白子';
    }

    // 棋盘记谱：列 A-O，行从下往上 15-1
    function cellName(r, c) {
        return String.fromCharCode(65 + c) + (SIZE - r);
    }

    // 把决胜连珠翻译成复盘说明：哪一手、什么方向、哪几个点
    function buildReviewDetail(cells, result) {
        const a = cells[0];
        const b = cells[cells.length - 1];
        const dr = Math.sign(b[0] - a[0]);
        const dc = Math.sign(b[1] - a[1]);
        let dir = '横向';
        if (dr !== 0 && dc === 0) {
            dir = '纵向';
        } else if (dr > 0 && dc > 0) {
            dir = '正斜（左上到右下）';
        } else if (dr > 0 && dc < 0) {
            dir = '反斜（右上到左下）';
        }

        const last = state.moves[state.moves.length - 1];
        const who = result === 'win' ? '你' : '电脑';
        const stone = state.board[last.r][last.c] === BLACK ? '黑棋' : '白棋';
        const level = levelItem(state.level);
        return [
            '第 ' + state.moveCount + ' 手 ' + who + '落 ' + cellName(last.r, last.c) + '，' + stone + dir + '连成 ' + cells.length + ' 子',
            '连珠 ' + cellName(a[0], a[1]) + ' → ' + cellName(b[0], b[1]) + ' · ' + (level ? level.name : '困难') + '难度 · 你执' + colorName() + (state.order === 'first' ? '先手' : '后手'),
        ];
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
        state.board = rules.createBoard();
        state.moves = [];
        state.moveCount = 0;
        state.playerMoveCount = 0;
        state.aiMoveCount = 0;
        state.lastMoveTime = '--:--:--';
        state.lastMoveCost = '';
        state.undoUsed = false;
        state.winCells = null;
        state.result = null;
        state.review = false;
        state.reviewTitle = '';
        state.reviewDetail = [];
        state.statusText = '请选择难度和先后手';
        core.requestRender();
    }

    function onStartTap() {
        clearAiTimer();
        state.board = rules.createBoard();
        state.moves = [];
        state.playerColor = state.order === 'first' ? BLACK : WHITE;
        state.aiColor = state.playerColor === BLACK ? WHITE : BLACK;
        state.turn = state.order === 'first' ? 'player' : 'ai';
        state.gameOver = false;
        state.locked = false;
        state.thinking = false;
        state.undoUsed = false;
        state.winCells = null;
        state.result = null;
        state.review = false;
        state.reviewTitle = '';
        state.reviewDetail = [];
        state.moveCount = 0;
        state.playerMoveCount = 0;
        state.aiMoveCount = 0;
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

    function placePiece(r, c, color) {
        state.board[r][c] = color;

        const now = new Date();
        const clock = core.formatClock(now);
        const costMs = state.turnStartAt ? now.getTime() - state.turnStartAt : 0;
        const costText = (Math.max(0, costMs) / 1000).toFixed(1) + ' 秒';
        state.turnStartAt = now.getTime();

        const isPlayer = color === state.playerColor;
        const costLabel = (isPlayer ? '你' : '电脑') + '用时 ' + costText;

        state.moves.push({
            r: r,
            c: c,
            color: color === BLACK ? 'black' : 'white',
            time: clock,
            cost: costLabel,
            who: isPlayer ? '你' : '电脑',
        });
        state.moveCount = state.moves.length;
        if (isPlayer) {
            state.playerMoveCount++;
        } else {
            state.aiMoveCount++;
        }
        state.lastMoveTime = clock;
        state.lastMoveCost = costLabel;
    }

    function finishGame(result, winCells) {
        clearAiTimer();
        state.gameOver = true;
        state.locked = true;
        state.thinking = false;
        state.turn = 'over';
        state.winCells = winCells;

        let title = '平局';
        let status = '棋盘已下满，本局平局';
        if (result === 'win') {
            title = '你赢了';
            status = '五子连珠，你赢了';
        } else if (result === 'lose') {
            title = '你输了';
            status = '电脑五子连珠，你输了';
        }
        state.statusText = status;
        state.reviewTitle = title;
        state.reviewDetail = winCells
            ? buildReviewDetail(winCells, result)
            : ['棋盘已下满，本局平局', '共 ' + state.moveCount + ' 手，双方都没有连成五子'];
        state.result = {
            title: title,
            content:
                '本局共 ' +
                state.moveCount +
                ' 步：你落 ' +
                state.playerMoveCount +
                ' 子，电脑落 ' +
                state.aiMoveCount +
                ' 子。\n点下方按钮查看输赢复盘。',
        };
    }

    // 返回 true 表示对局已结束
    function checkGameEnd(r, c) {
        const winCells = rules.checkWin(state.board, r, c);
        if (winCells) {
            const playerWon = state.board[r][c] === state.playerColor;
            finishGame(playerWon ? 'win' : 'lose', winCells);
            return true;
        }
        if (rules.isBoardFull(state.board)) {
            finishGame('draw', null);
            return true;
        }
        return false;
    }

    function scheduleAiMove() {
        clearAiTimer();
        state.locked = true;
        aiTimer = setTimeout(function () {
            aiTimer = null;
            if (state.gameOver || state.screen !== 'play') {
                return;
            }
            const move = ai.chooseMove(state.board, state.aiColor, state.playerColor, state.level);
            const valid = move && rules.inBounds(move.r, move.c);
            const r = valid ? move.r : 7;
            const c = valid ? move.c : 7;
            if (state.board[r][c] === EMPTY) {
                placePiece(r, c, state.aiColor);
            }
            state.locked = false;

            if (checkGameEnd(r, c)) {
                core.requestRender();
                return;
            }
            state.turn = 'player';
            state.thinking = false;
            state.statusText = '轮到你落子';
            core.requestRender();
        }, 350);
    }

    function onBoardTap(x, y) {
        if (state.screen !== 'play' || state.gameOver || state.locked) {
            return;
        }
        const b = layout.board;
        const cell = b.w / SIZE;
        const c = Math.floor((x - b.x) / cell);
        const r = Math.floor((y - b.y) / cell);
        if (!rules.inBounds(r, c) || state.board[r][c] !== EMPTY) {
            return;
        }

        placePiece(r, c, state.playerColor);
        if (checkGameEnd(r, c)) {
            core.requestRender();
            return;
        }

        state.turn = 'ai';
        state.thinking = true;
        state.statusText = '电脑正在思考…';
        core.requestRender();
        scheduleAiMove();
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
        for (let i = state.moves.length - 1; i >= 0; i--) {
            if (state.moves[i].who === '你') {
                idx = i;
                break;
            }
        }
        if (idx < 0) {
            return;
        }

        const kept = state.moves.slice(0, idx);
        const board = rules.createBoard();
        let playerCount = 0;
        let aiCount = 0;
        for (let i = 0; i < kept.length; i++) {
            board[kept[i].r][kept[i].c] = kept[i].color === 'black' ? BLACK : WHITE;
            if (kept[i].who === '你') {
                playerCount++;
            } else {
                aiCount++;
            }
        }

        const last = kept.length > 0 ? kept[kept.length - 1] : null;

        state.board = board;
        state.moves = kept;
        state.moveCount = kept.length;
        state.playerMoveCount = playerCount;
        state.aiMoveCount = aiCount;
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

    function drawBoard() {
        const b = layout.board;
        const stones = [];
        for (let i = 0; i < state.moves.length; i++) {
            const m = state.moves[i];
            stones.push([m.r, m.c, m.color === 'black' ? 'b' : 'w']);
        }
        const lastMove = state.moves.length ? state.moves[state.moves.length - 1] : null;
        ui.drawGridBoard(b.x, b.y, b.w, SIZE, {
            stones: stones,
            stars: STARS,
            winCells: state.winCells,
            last: lastMove ? [lastMove.r, lastMove.c] : null,
        });
        core.addHit(b.x, b.y, b.w, b.h, onBoardTap);
    }

    function drawSide() {
        const level = levelItem(state.level);
        const sub =
            '五子连珠即胜 · ' +
            (level ? level.name : '困难') +
            '难度 · 你执' +
            colorName() +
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
                : state.review
                  ? [
                        { label: '再来一局', primary: true, onTap: openSetup },
                        { label: '查看攻略', onTap: openGuide },
                        { label: '返回首页', onTap: host.goHome },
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
            title: state.review ? '复盘 · ' + state.reviewTitle : '五子棋',
            sub: sub,
            stats: [
                { label: '操作数', value: state.moveCount },
                { label: '你落子', value: state.playerMoveCount },
                { label: '电脑落子', value: state.aiMoveCount },
            ],
            timeLabel: state.review ? '最后一手' : '落子时间',
            timeText: state.lastMoveTime,
            costText: state.lastMoveCost,
            statusText: state.statusText,
            details: state.review ? state.reviewDetail : null,
            thinking: state.thinking,
            buttons: buttons,
            hint: state.review
                ? '棋盘上红圈标出的五子就是决胜连珠'
                : state.screen === 'setup'
                  ? '选择难度和先后手后开局'
                  : '每局只能悔棋一步',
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
                buttonText: '查看复盘',
                onConfirm: function () {
                    state.result = null;
                    state.review = true;
                    core.requestRender();
                },
                secondaryText: '重新开始',
                onSecondary: function () {
                    state.result = null;
                    openSetup();
                },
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
    id: 'gomoku',
    name: '五子棋',
    tagline: '五子连珠即胜',
    desc: '15×15 棋盘，先连成五子者胜',
    accent: C.blue,
    create: create,
};
