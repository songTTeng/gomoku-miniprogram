/**
 * 中国象棋：规则 + AI。纯逻辑，不依赖 wx / canvas，可在 Node 里直接跑自对弈。
 *
 * 棋盘 10 行 × 9 列，row 0 是黑方底线，row 9 是红方底线。
 * 棋子用带符号整数表示：正数红方、负数黑方，绝对值是兵种。
 */

const ROWS = 10;
const COLS = 9;

const K = 1; // 帅 / 将
const A = 2; // 仕 / 士
const B = 3; // 相 / 象
const N = 4; // 马
const R = 5; // 车
const C = 6; // 炮
const P = 7; // 兵 / 卒

const RED = 1;
const BLACK = -1;

const CHARS = {
    1: { 1: '帅', 2: '仕', 3: '相', 4: '马', 5: '车', 6: '炮', 7: '兵' },
    '-1': { 1: '将', 2: '士', 3: '象', 4: '马', 5: '车', 6: '炮', 7: '卒' },
};

const VALUE = [0, 10000, 200, 200, 400, 900, 450, 100];

function createBoard() {
    const board = [];
    for (let r = 0; r < ROWS; r++) {
        board.push([0, 0, 0, 0, 0, 0, 0, 0, 0]);
    }
    const back = [R, N, B, A, K, A, B, N, R];
    for (let c = 0; c < COLS; c++) {
        board[0][c] = -back[c];
        board[9][c] = back[c];
    }
    board[2][1] = -C;
    board[2][7] = -C;
    board[7][1] = C;
    board[7][7] = C;
    for (let c = 0; c < COLS; c += 2) {
        board[3][c] = -P;
        board[6][c] = P;
    }
    return board;
}

function inBounds(r, c) {
    return r >= 0 && r < ROWS && c >= 0 && c < COLS;
}

// 九宫：红方 7-9 行，黑方 0-2 行，列固定 3-5
function inPalace(side, r, c) {
    if (c < 3 || c > 5) {
        return false;
    }
    return side > 0 ? r >= 7 && r <= 9 : r >= 0 && r <= 2;
}

// 己方半场（象不能过河）
function onOwnSide(side, r) {
    return side > 0 ? r >= 5 : r <= 4;
}

function crossedRiver(side, r) {
    return side > 0 ? r <= 4 : r >= 5;
}

function pieceChar(p) {
    const side = p > 0 ? 1 : -1;
    return CHARS[side][Math.abs(p)];
}

function findGeneral(board, side) {
    const target = side * K;
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (board[r][c] === target) {
                return { r: r, c: c };
            }
        }
    }
    return null;
}

const ORTHO = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
];

const DIAG = [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
];

// 马的八个方向：[dr, dc, 马腿 dr, 马腿 dc]
const HORSE = [
    [-2, -1, -1, 0],
    [-2, 1, -1, 0],
    [2, -1, 1, 0],
    [2, 1, 1, 0],
    [-1, -2, 0, -1],
    [1, -2, 0, -1],
    [-1, 2, 0, 1],
    [1, 2, 0, 1],
];

// ---------- 着法生成 ----------

function addMove(list, fr, fc, tr, tc) {
    list.push({ fr: fr, fc: fc, tr: tr, tc: tc });
}

function genMoves(board, side) {
    const moves = [];
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            const p = board[r][c];
            if (p === 0 || (p > 0) !== (side > 0)) {
                continue;
            }
            const t = Math.abs(p);

            if (t === K) {
                for (let i = 0; i < 4; i++) {
                    const tr = r + ORTHO[i][0];
                    const tc = c + ORTHO[i][1];
                    if (inPalace(side, tr, tc) && board[tr][tc] * side <= 0) {
                        addMove(moves, r, c, tr, tc);
                    }
                }
            } else if (t === A) {
                for (let i = 0; i < 4; i++) {
                    const tr = r + DIAG[i][0];
                    const tc = c + DIAG[i][1];
                    if (inPalace(side, tr, tc) && board[tr][tc] * side <= 0) {
                        addMove(moves, r, c, tr, tc);
                    }
                }
            } else if (t === B) {
                for (let i = 0; i < 4; i++) {
                    const tr = r + DIAG[i][0] * 2;
                    const tc = c + DIAG[i][1] * 2;
                    if (!inBounds(tr, tc) || !onOwnSide(side, tr)) {
                        continue;
                    }
                    // 象眼被塞住就不能走
                    if (board[r + DIAG[i][0]][c + DIAG[i][1]] !== 0) {
                        continue;
                    }
                    if (board[tr][tc] * side <= 0) {
                        addMove(moves, r, c, tr, tc);
                    }
                }
            } else if (t === N) {
                for (let i = 0; i < 8; i++) {
                    const h = HORSE[i];
                    const tr = r + h[0];
                    const tc = c + h[1];
                    if (!inBounds(tr, tc)) {
                        continue;
                    }
                    // 蹩马腿
                    if (board[r + h[2]][c + h[3]] !== 0) {
                        continue;
                    }
                    if (board[tr][tc] * side <= 0) {
                        addMove(moves, r, c, tr, tc);
                    }
                }
            } else if (t === R) {
                for (let i = 0; i < 4; i++) {
                    let tr = r + ORTHO[i][0];
                    let tc = c + ORTHO[i][1];
                    while (inBounds(tr, tc)) {
                        const target = board[tr][tc];
                        if (target === 0) {
                            addMove(moves, r, c, tr, tc);
                        } else {
                            if (target * side < 0) {
                                addMove(moves, r, c, tr, tc);
                            }
                            break;
                        }
                        tr += ORTHO[i][0];
                        tc += ORTHO[i][1];
                    }
                }
            } else if (t === C) {
                for (let i = 0; i < 4; i++) {
                    let tr = r + ORTHO[i][0];
                    let tc = c + ORTHO[i][1];
                    let screen = false;
                    while (inBounds(tr, tc)) {
                        const target = board[tr][tc];
                        if (!screen) {
                            if (target === 0) {
                                addMove(moves, r, c, tr, tc);
                            } else {
                                screen = true; // 找到炮架
                            }
                        } else if (target !== 0) {
                            // 隔一个子打吃
                            if (target * side < 0) {
                                addMove(moves, r, c, tr, tc);
                            }
                            break;
                        }
                        tr += ORTHO[i][0];
                        tc += ORTHO[i][1];
                    }
                }
            } else if (t === P) {
                const fwd = side > 0 ? -1 : 1;
                const tr = r + fwd;
                if (inBounds(tr, c) && board[tr][c] * side <= 0) {
                    addMove(moves, r, c, tr, c);
                }
                // 过河后可以横走
                if (crossedRiver(side, r)) {
                    for (let d = -1; d <= 1; d += 2) {
                        const tc = c + d;
                        if (inBounds(r, tc) && board[r][tc] * side <= 0) {
                            addMove(moves, r, c, r, tc);
                        }
                    }
                }
            }
        }
    }
    return moves;
}

// ---------- 将军判定 ----------

// (r,c) 是否被 bySide 攻击
function attacked(board, r, c, bySide) {
    // 车、炮：沿四个方向扫
    for (let i = 0; i < 4; i++) {
        const dr = ORTHO[i][0];
        const dc = ORTHO[i][1];
        let tr = r + dr;
        let tc = c + dc;
        let jumped = false;
        while (inBounds(tr, tc)) {
            const p = board[tr][tc];
            if (p !== 0) {
                if (!jumped) {
                    if (p === bySide * R) {
                        return true;
                    }
                    jumped = true;
                } else {
                    if (p === bySide * C) {
                        return true;
                    }
                    break;
                }
            }
            tr += dr;
            tc += dc;
        }
    }

    // 马：反向找马位并检查马腿
    for (let i = 0; i < 8; i++) {
        const h = HORSE[i];
        const hr = r - h[0];
        const hc = c - h[1];
        if (!inBounds(hr, hc)) {
            continue;
        }
        if (board[hr][hc] !== bySide * N) {
            continue;
        }
        // 马从 (hr,hc) 跳到 (r,c)，马腿在马那一侧
        const legR = hr + h[2];
        const legC = hc + h[3];
        if (board[legR][legC] === 0) {
            return true;
        }
    }

    // 兵：只检查能走到 (r,c) 的位置
    const fwd = bySide > 0 ? -1 : 1;
    // 兵在 (r - fwd, c) 可以向前吃到 (r,c)
    const pr = r - fwd;
    if (inBounds(pr, c) && board[pr][c] === bySide * P) {
        return true;
    }
    // 过河兵从左右吃
    for (let d = -1; d <= 1; d += 2) {
        const pc = c + d;
        if (inBounds(r, pc) && board[r][pc] === bySide * P && crossedRiver(bySide, r)) {
            return true;
        }
    }

    return false;
}

function isInCheck(board, side) {
    const g = findGeneral(board, side);
    if (!g) {
        return true;
    }
    if (attacked(board, g.r, g.c, -side)) {
        return true;
    }
    // 将帅照面：同一列且中间无子，等同被将军
    const eg = findGeneral(board, -side);
    if (eg && eg.c === g.c) {
        let clear = true;
        for (let r = Math.min(eg.r, g.r) + 1; r < Math.max(eg.r, g.r); r++) {
            if (board[r][g.c] !== 0) {
                clear = false;
                break;
            }
        }
        if (clear) {
            return true;
        }
    }
    return false;
}

// 过滤掉走完后自己被将军的着法
function legalMoves(board, side) {
    const pseudo = genMoves(board, side);
    const out = [];
    for (let i = 0; i < pseudo.length; i++) {
        const m = pseudo[i];
        const saved = board[m.tr][m.tc];
        board[m.tr][m.tc] = board[m.fr][m.fc];
        board[m.fr][m.fc] = 0;
        if (!isInCheck(board, side)) {
            out.push(m);
        }
        board[m.fr][m.fc] = board[m.tr][m.tc];
        board[m.tr][m.tc] = saved;
    }
    return out;
}

function legalMovesFrom(board, side, r, c) {
    const all = legalMoves(board, side);
    const out = [];
    for (let i = 0; i < all.length; i++) {
        if (all[i].fr === r && all[i].fc === c) {
            out.push(all[i]);
        }
    }
    return out;
}

// ---------- 评估与搜索 ----------

function evaluate(board, side) {
    let score = 0;
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            const p = board[r][c];
            if (p === 0) {
                continue;
            }
            const t = Math.abs(p);
            let v = VALUE[t];
            const center = 4 - Math.abs(c - 4);

            if (t === P) {
                const adv = p > 0 ? 9 - r : r; // 离对方底线越近越值钱
                v += adv * 8;
                if (crossedRiver(p > 0 ? RED : BLACK, r)) {
                    v += 120;
                }
            } else if (t === N) {
                v += center * 10 + (4.5 - Math.abs(r - 4.5)) * 6;
            } else if (t === R) {
                v += center * 6;
            } else if (t === C) {
                v += center * 8;
            }
            score += p > 0 ? v : -v;
        }
    }
    return score * side;
}

// 吃子着法优先，同价值时先吃大子
function orderMoves(board, moves) {
    moves.sort(function (a, b) {
        const va = Math.abs(board[a.tr][a.tc]);
        const vb = Math.abs(board[b.tr][b.tc]);
        return vb - va;
    });
}

function search(board, depth, alpha, beta, side, deadline, state) {
    if (Date.now() > deadline) {
        state.timeout = true;
        return 0;
    }
    const moves = legalMoves(board, side);
    if (moves.length === 0) {
        // 无子可动：被将军是绝杀，否则是困毙，象棋里都判负
        return -90000 - depth * 100;
    }
    if (depth === 0) {
        return evaluate(board, side);
    }

    orderMoves(board, moves);
    let best = -Infinity;
    for (let i = 0; i < moves.length; i++) {
        const m = moves[i];
        const saved = board[m.tr][m.tc];
        board[m.tr][m.tc] = board[m.fr][m.fc];
        board[m.fr][m.fc] = 0;

        const v = -search(board, depth - 1, -beta, -alpha, -side, deadline, state);

        board[m.fr][m.fc] = board[m.tr][m.tc];
        board[m.tr][m.tc] = saved;

        if (state.timeout) {
            return 0;
        }
        if (v > best) {
            best = v;
        }
        if (best > alpha) {
            alpha = best;
        }
        if (alpha >= beta) {
            break;
        }
    }
    return best;
}

const LEVEL_CFG = {
    easy: { depth: 1, budget: 300, noise: 60 },
    medium: { depth: 2, budget: 600, noise: 0 },
    hard: { depth: 3, budget: 1200, noise: 0 },
    hell: { depth: 4, budget: 2500, noise: 0 },
};

function chooseMove(board, side, level) {
    const cfg = LEVEL_CFG[level] || LEVEL_CFG.hard;
    const moves = legalMoves(board, side);
    if (moves.length === 0) {
        return null;
    }
    if (moves.length === 1) {
        return moves[0];
    }

    const deadline = Date.now() + cfg.budget;
    let bestMove = moves[0];

    // 迭代加深：超时前能搜多深算多深
    for (let depth = 1; depth <= cfg.depth; depth++) {
        const state = { timeout: false };
        orderMoves(board, moves);
        let currentBest = null;
        let currentScore = -Infinity;

        for (let i = 0; i < moves.length; i++) {
            const m = moves[i];
            const saved = board[m.tr][m.tc];
            board[m.tr][m.tc] = board[m.fr][m.fc];
            board[m.fr][m.fc] = 0;

            let v = -search(board, depth - 1, -Infinity, Infinity, -side, deadline, state);

            board[m.fr][m.fc] = board[m.tr][m.tc];
            board[m.tr][m.tc] = saved;

            if (state.timeout) {
                break;
            }
            if (cfg.noise) {
                v += (Math.random() - 0.5) * cfg.noise;
            }
            if (v > currentScore) {
                currentScore = v;
                currentBest = m;
            }
        }

        if (state.timeout) {
            break;
        }
        if (currentBest) {
            bestMove = currentBest;
        }
        // 已经算到必杀，不用再深搜
        if (currentScore >= 80000) {
            break;
        }
    }

    return bestMove;
}

// 供界面显示：当前方是否被将军、是否已无路可走
function status(board, side) {
    const moves = legalMoves(board, side);
    return {
        inCheck: isInCheck(board, side),
        noMoves: moves.length === 0,
    };
}

module.exports = {
    ROWS: ROWS,
    COLS: COLS,
    K: K,
    A: A,
    B: B,
    N: N,
    R: R,
    C: C,
    P: P,
    RED: RED,
    BLACK: BLACK,
    createBoard: createBoard,
    inBounds: inBounds,
    pieceChar: pieceChar,
    findGeneral: findGeneral,
    genMoves: genMoves,
    legalMoves: legalMoves,
    legalMovesFrom: legalMovesFrom,
    isInCheck: isInCheck,
    status: status,
    chooseMove: chooseMove,
};
