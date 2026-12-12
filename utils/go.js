/**
 * 围棋（9 路）：规则 + AI。纯逻辑，不依赖 wx / canvas，可在 Node 里直接跑自对弈。
 *
 * 采用中国规则（子空皆地）数子，贴子 3.5 目，避免平局。
 * 劫争用「不可立即还原上一手局面」判定，简单但足以防循环。
 */

const N = 9;
const EMPTY = 0;
const BLACK = 1;
const WHITE = 2;

const KOMI = 3.5;

function createBoard() {
    const board = [];
    for (let r = 0; r < N; r++) {
        board.push([0, 0, 0, 0, 0, 0, 0, 0, 0]);
    }
    return board;
}

function cloneBoard(board) {
    const out = [];
    for (let r = 0; r < N; r++) {
        out.push(board[r].slice());
    }
    return out;
}

function inBounds(r, c) {
    return r >= 0 && r < N && c >= 0 && c < N;
}

function opponent(color) {
    return color === BLACK ? WHITE : BLACK;
}

const DIRS = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
];

// 返回某块棋的所有子和气
function group(board, r, c) {
    const color = board[r][c];
    const stones = [];
    const libertySet = {};
    const seen = {};
    const stack = [[r, c]];
    seen[r * N + c] = true;

    while (stack.length) {
        const cur = stack.pop();
        stones.push(cur);
        for (let i = 0; i < 4; i++) {
            const nr = cur[0] + DIRS[i][0];
            const nc = cur[1] + DIRS[i][1];
            if (!inBounds(nr, nc)) {
                continue;
            }
            const v = board[nr][nc];
            if (v === EMPTY) {
                libertySet[nr * N + nc] = true;
            } else if (v === color && !seen[nr * N + nc]) {
                seen[nr * N + nc] = true;
                stack.push([nr, nc]);
            }
        }
    }

    const liberties = [];
    for (const k in libertySet) {
        liberties.push([Math.floor(k / N), k % N]);
    }
    return { color: color, stones: stones, liberties: liberties };
}

// 落子：先提掉无气的对方棋块，再检查自己是否有气（自杀禁手）
// prevBoard 不为空时，禁止走出与它完全相同的局面（劫）
function tryMove(board, r, c, color, prevBoard) {
    if (!inBounds(r, c) || board[r][c] !== EMPTY) {
        return { ok: false, reason: 'occupied' };
    }

    const next = cloneBoard(board);
    next[r][c] = color;

    const opp = opponent(color);
    const captured = [];
    const checked = {};
    for (let i = 0; i < 4; i++) {
        const nr = r + DIRS[i][0];
        const nc = c + DIRS[i][1];
        if (!inBounds(nr, nc) || next[nr][nc] !== opp || checked[nr * N + nc]) {
            continue;
        }
        const g = group(next, nr, nc);
        for (let k = 0; k < g.stones.length; k++) {
            checked[g.stones[k][0] * N + g.stones[k][1]] = true;
        }
        if (g.liberties.length === 0) {
            for (let k = 0; k < g.stones.length; k++) {
                next[g.stones[k][0]][g.stones[k][1]] = EMPTY;
                captured.push(g.stones[k]);
            }
        }
    }

    // 提完子后自己仍无气，就是自杀
    const own = group(next, r, c);
    if (own.liberties.length === 0) {
        return { ok: false, reason: 'suicide' };
    }

    if (prevBoard && sameBoard(next, prevBoard)) {
        return { ok: false, reason: 'ko' };
    }

    return { ok: true, board: next, captured: captured, liberties: own.liberties.length };
}

function sameBoard(a, b) {
    for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
            if (a[r][c] !== b[r][c]) {
                return false;
            }
        }
    }
    return true;
}

function isFull(board) {
    for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
            if (board[r][c] === EMPTY) {
                return false;
            }
        }
    }
    return true;
}

// ---------- 终局数子（中国规则：子空皆地） ----------

function score(board) {
    let black = 0;
    let white = 0;
    const visited = {};

    for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
            const v = board[r][c];
            if (v === BLACK) {
                black++;
                continue;
            }
            if (v === WHITE) {
                white++;
                continue;
            }
            if (visited[r * N + c]) {
                continue;
            }

            // 空点连通块：看它只被哪一方包围
            const region = [];
            const stack = [[r, c]];
            visited[r * N + c] = true;
            let touchBlack = false;
            let touchWhite = false;

            while (stack.length) {
                const cur = stack.pop();
                region.push(cur);
                for (let i = 0; i < 4; i++) {
                    const nr = cur[0] + DIRS[i][0];
                    const nc = cur[1] + DIRS[i][1];
                    if (!inBounds(nr, nc)) {
                        continue;
                    }
                    const nv = board[nr][nc];
                    if (nv === BLACK) {
                        touchBlack = true;
                    } else if (nv === WHITE) {
                        touchWhite = true;
                    } else if (!visited[nr * N + nc]) {
                        visited[nr * N + nc] = true;
                        stack.push([nr, nc]);
                    }
                }
            }

            if (touchBlack && !touchWhite) {
                black += region.length;
            } else if (touchWhite && !touchBlack) {
                white += region.length;
            }
        }
    }

    return { black: black, white: white + KOMI };
}

// ---------- AI ----------

function lineValue(r, c) {
    // 距边线的距离（0 表示一路），一路和二路开局不宜过早落子
    const d = Math.min(r, c, N - 1 - r, N - 1 - c);
    if (d === 0) {
        return -28;
    }
    if (d === 1) {
        return -6;
    }
    if (d === 2) {
        return 14;
    }
    if (d === 3) {
        return 10;
    }
    return 6;
}

function countStones(board) {
    let n = 0;
    for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
            if (board[r][c] !== EMPTY) {
                n++;
            }
        }
    }
    return n;
}

// 单点启发式打分，越高越好
function scorePoint(board, r, c, color) {
    const res = tryMove(board, r, c, color, null);
    if (!res.ok) {
        return -Infinity;
    }

    const opp = opponent(color);
    let score = 0;

    // 提子收益最大
    score += res.captured.length * 120;

    // 自己的气：只剩一口气是送吃
    if (res.liberties === 1) {
        score -= 180;
    } else {
        score += Math.min(res.liberties, 6) * 12;
    }

    // 救回被打吃的自己人 / 继续紧对方的气
    for (let i = 0; i < 4; i++) {
        const nr = r + DIRS[i][0];
        const nc = c + DIRS[i][1];
        if (!inBounds(nr, nc)) {
            continue;
        }
        const before = board[nr][nc];
        if (before === color) {
            const g = group(board, nr, nc);
            if (g.liberties.length === 1) {
                score += g.stones.length * 110; // 救子
            }
        } else if (before === opp) {
            const g = group(board, nr, nc);
            if (g.liberties.length === 1) {
                score += g.stones.length * 35; // 叫吃
            } else if (g.liberties.length === 2) {
                score += g.stones.length * 8; // 紧气
            }
        }
    }

    // 位置价值：开局重星位与中腹
    const stones = countStones(board);
    score += lineValue(r, c);
    if (stones < 12) {
        const star = Math.min(Math.abs(r - 2), Math.abs(r - 6)) + Math.min(Math.abs(c - 2), Math.abs(c - 6));
        if (star === 0) {
            score += 30; // 星位
        } else if (r === 4 && c === 4) {
            score += 24; // 天元
        }
    }

    // 势力：靠近自己的子、别贴对方的子
    let own = 0;
    let enemy = 0;
    for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
            if (dr === 0 && dc === 0) {
                continue;
            }
            const nr = r + dr;
            const nc = c + dc;
            if (!inBounds(nr, nc)) {
                continue;
            }
            const dist = Math.abs(dr) + Math.abs(dc);
            const w = dist === 1 ? 6 : dist === 2 ? 3 : 1;
            if (board[nr][nc] === color) {
                own += w;
            } else if (board[nr][nc] === opp) {
                enemy += w;
            }
        }
    }
    score += own - enemy * 0.4;

    // 靠近自己已有棋子的方向优先，孤子不宜远走
    if (own === 0 && stones > 4) {
        score -= 20;
    }

    return score;
}

// 对手在 best 之后的最强回应有多疼
function replyThreat(board, color, prevBoard) {
    const opp = opponent(color);
    let worst = 0;
    for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
            if (board[r][c] !== EMPTY) {
                continue;
            }
            const res = tryMove(board, r, c, opp, prevBoard);
            if (!res.ok) {
                continue;
            }
            // 对手这一步的收益：提子 + 让我方某块只剩一口气
            let gain = res.captured.length * 100;
            for (let i = 0; i < 4; i++) {
                const nr = r + DIRS[i][0];
                const nc = c + DIRS[i][1];
                if (inBounds(nr, nc) && res.board[nr][nc] === color) {
                    const g = group(res.board, nr, nc);
                    if (g.liberties.length === 1) {
                        gain += g.stones.length * 60;
                    }
                }
            }
            if (gain > worst) {
                worst = gain;
            }
        }
    }
    return worst;
}

const LEVEL_CFG = {
    easy: { topN: 6, jitter: 90, lookahead: false, passThreshold: 10 },
    medium: { topN: 4, jitter: 25, lookahead: false, passThreshold: 5 },
    hard: { topN: 6, jitter: 0, lookahead: true, passThreshold: 2 },
    hell: { topN: 10, jitter: 0, lookahead: true, deep: true, passThreshold: 0 },
};

function chooseMove(board, color, level, prevBoard) {
    const cfg = LEVEL_CFG[level] || LEVEL_CFG.hard;
    const cands = [];

    for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
            if (board[r][c] !== EMPTY) {
                continue;
            }
            const res = tryMove(board, r, c, color, prevBoard);
            if (!res.ok) {
                continue;
            }
            let v = scorePoint(board, r, c, color);
            if (cfg.jitter) {
                v += (Math.random() - 0.5) * cfg.jitter;
            }
            cands.push({ r: r, c: c, v: v, board: res.board });
        }
    }

    if (cands.length === 0) {
        return null;
    }

    cands.sort(function (a, b) {
        return b.v - a.v;
    });
    const pool = cands.slice(0, Math.min(cfg.topN, cands.length));

    // 预判对手回应：把会被反打的位置降权
    if (cfg.lookahead) {
        for (let i = 0; i < pool.length; i++) {
            const threat = replyThreat(pool[i].board, color, board);
            pool[i].v -= threat * (cfg.deep ? 0.9 : 0.6);
        }
        pool.sort(function (a, b) {
            return b.v - a.v;
        });
    }

    const best = pool[0];
    // 已经没有有价值的点：虚手
    if (best.v < cfg.passThreshold) {
        return null;
    }
    return { r: best.r, c: best.c };
}

module.exports = {
    N: N,
    EMPTY: EMPTY,
    BLACK: BLACK,
    WHITE: WHITE,
    KOMI: KOMI,
    createBoard: createBoard,
    cloneBoard: cloneBoard,
    inBounds: inBounds,
    opponent: opponent,
    group: group,
    tryMove: tryMove,
    sameBoard: sameBoard,
    isFull: isFull,
    score: score,
    chooseMove: chooseMove,
};
