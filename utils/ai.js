// 五子棋 AI：三个难度（easy / medium / hard），纯函数，不依赖小程序 API
const rules = require('./rules.js');

const SIZE = rules.SIZE;
const EMPTY = rules.EMPTY;
const BLACK = rules.BLACK;
const WHITE = rules.WHITE;
const DIRS = rules.DIRS;

const WIN_SCORE = 100000;

// 沿一个方向扫描：统计同色连续子数、跨过的单空位（跳子）数、末端是否留空
function scan(board, r, c, dr, dc, color, allowGap) {
    let count = 0;
    let gaps = 0;
    let open = false;
    let i = 1;

    while (i < SIZE) {
        const nr = r + dr * i;
        const nc = c + dc * i;
        if (!rules.inBounds(nr, nc)) {
            break;
        }
        const v = board[nr][nc];
        if (v === color) {
            count++;
            i++;
            continue;
        }
        if (v === EMPTY) {
            const jr = r + dr * (i + 1);
            const jc = c + dc * (i + 1);
            if (allowGap && gaps < 1 && rules.inBounds(jr, jc) && board[jr][jc] === color) {
                gaps++;
                i += 2;
                continue;
            }
            open = true;
            break;
        }
        break;
    }

    return { count: count, gaps: gaps, open: open };
}

function runScore(len, gaps, open) {
    if (len >= 5) {
        return WIN_SCORE;
    }
    let s = 0;
    if (len === 4) {
        s = open === 2 ? 12000 : open === 1 ? 1500 : 0;
    } else if (len === 3) {
        s = open === 2 ? 1200 : open === 1 ? 150 : 0;
    } else if (len === 2) {
        s = open === 2 ? 120 : open === 1 ? 15 : 0;
    }
    if (gaps > 0 && s > 0) {
        s = Math.round(s * 0.8);
    }
    return s;
}

// 评估在 (r,c) 落 color 子的价值：返回 { score, win }
function pointScore(board, r, c, color) {
    board[r][c] = color;

    let total = 0;
    let strong = 0;
    let win = false;

    for (let i = 0; i < DIRS.length; i++) {
        const dr = DIRS[i][0];
        const dc = DIRS[i][1];
        const f = scan(board, r, c, dr, dc, color, true);
        const b = scan(board, r, c, -dr, -dc, color, true);
        const len = 1 + f.count + b.count;
        const gaps = f.gaps + b.gaps;
        const open = (f.open ? 1 : 0) + (b.open ? 1 : 0);

        if (len >= 5) {
            win = true;
        }
        const s = runScore(len, gaps, open);
        if (s >= 1000) {
            strong++;
        }
        total += s;
    }

    board[r][c] = EMPTY;

    if (win) {
        total = WIN_SCORE;
    } else if (strong >= 2) {
        total += 4000;
    }

    return { score: total, win: win };
}

// 全盘评估：某一方所有棋型的分值之和
function sumRuns(board, color) {
    let total = 0;
    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            if (board[r][c] !== color) {
                continue;
            }
            for (let i = 0; i < DIRS.length; i++) {
                const dr = DIRS[i][0];
                const dc = DIRS[i][1];
                const pr = r - dr;
                const pc = c - dc;
                if (rules.inBounds(pr, pc) && board[pr][pc] === color) {
                    continue;
                }
                const f = scan(board, r, c, dr, dc, color, false);
                const b = scan(board, r, c, -dr, -dc, color, false);
                const len = 1 + f.count + b.count;
                const open = (f.open ? 1 : 0) + (b.open ? 1 : 0);
                total += runScore(len, 0, open);
            }
        }
    }
    return total;
}

function evaluateBoard(board, aiColor, humanColor) {
    return sumRuns(board, aiColor) - sumRuns(board, humanColor) * 1.1;
}

function otherColor(color) {
    return color === BLACK ? WHITE : BLACK;
}

function orderedCandidates(board, color, limit) {
    const cands = rules.getCandidates(board, 2);
    const opp = otherColor(color);
    for (let i = 0; i < cands.length; i++) {
        const m = cands[i];
        const attack = pointScore(board, m.r, m.c, color).score;
        const defend = pointScore(board, m.r, m.c, opp).score;
        m.priority = attack + defend;
    }
    cands.sort(function (a, b) {
        return b.priority - a.priority;
    });
    if (limit && cands.length > limit) {
        return cands.slice(0, limit);
    }
    return cands;
}

function search(board, depth, alpha, beta, maximizing, aiColor, humanColor, limit, deadline, state, strict) {
    if (state.timeout) {
        return 0;
    }
    if (Date.now() > deadline) {
        state.timeout = true;
        return 0;
    }
    if (depth === 0) {
        return evaluateBoard(board, aiColor, humanColor);
    }

    const color = maximizing ? aiColor : humanColor;
    const opp = otherColor(color);

    // 严格模式（地狱难度）：先判杀棋，再把候选点压缩到"必须堵"的点，大幅剪枝
    let cands;
    if (strict) {
        const all = rules.getCandidates(board, 2);
        if (all.length === 0) {
            return evaluateBoard(board, aiColor, humanColor);
        }
        const myWin = findImmediateWin(board, color, all);
        if (myWin) {
            return maximizing ? WIN_SCORE + depth * 100 : -WIN_SCORE - depth * 100;
        }
        const oppWin = findImmediateWin(board, opp, all);
        cands = oppWin ? [oppWin] : orderedCandidates(board, color, limit);
    } else {
        cands = orderedCandidates(board, color, limit);
    }

    if (cands.length === 0) {
        return evaluateBoard(board, aiColor, humanColor);
    }

    if (maximizing) {
        let best = -Infinity;
        for (let i = 0; i < cands.length; i++) {
            const m = cands[i];
            board[m.r][m.c] = color;
            let v;
            if (rules.checkWin(board, m.r, m.c)) {
                v = WIN_SCORE + depth * 100;
            } else {
                v = search(board, depth - 1, alpha, beta, false, aiColor, humanColor, limit, deadline, state, strict);
            }
            board[m.r][m.c] = EMPTY;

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

    let best = Infinity;
    for (let i = 0; i < cands.length; i++) {
        const m = cands[i];
        board[m.r][m.c] = color;
        let v;
        if (rules.checkWin(board, m.r, m.c)) {
            v = -WIN_SCORE - depth * 100;
        } else {
            v = search(board, depth - 1, alpha, beta, true, aiColor, humanColor, limit, deadline, state, strict);
        }
        board[m.r][m.c] = EMPTY;

        if (state.timeout) {
            return 0;
        }
        if (v < best) {
            best = v;
        }
        if (best < beta) {
            beta = best;
        }
        if (alpha >= beta) {
            break;
        }
    }
    return best;
}

function findImmediateWin(board, color, cands) {
    for (let i = 0; i < cands.length; i++) {
        const m = cands[i];
        if (pointScore(board, m.r, m.c, color).win) {
            return m;
        }
    }
    return null;
}

function pickRandom(list) {
    return list[Math.floor(Math.random() * list.length)];
}

// 简单：随机为主，偶尔看漏杀棋和拦棋，适合新手
function easyMove(board, aiColor, humanColor) {
    const cands = rules.getCandidates(board, 1);
    if (cands.length === 0) {
        return { r: 7, c: 7 };
    }

    if (Math.random() < 0.6) {
        const winMove = findImmediateWin(board, aiColor, cands);
        if (winMove) {
            return winMove;
        }
    }
    if (Math.random() < 0.35) {
        const blockMove = findImmediateWin(board, humanColor, cands);
        if (blockMove) {
            return blockMove;
        }
    }
    return pickRandom(cands);
}

// 中等：一步贪心，攻守兼顾，不向后推演
function mediumMove(board, aiColor, humanColor) {
    const cands = rules.getCandidates(board, 2);
    if (cands.length === 0) {
        return { r: 7, c: 7 };
    }

    const winMove = findImmediateWin(board, aiColor, cands);
    if (winMove) {
        return winMove;
    }
    const blockMove = findImmediateWin(board, humanColor, cands);
    if (blockMove) {
        return blockMove;
    }

    for (let i = 0; i < cands.length; i++) {
        const m = cands[i];
        m.priority =
            pointScore(board, m.r, m.c, aiColor).score * 1.0 +
            pointScore(board, m.r, m.c, humanColor).score * 1.05;
    }
    cands.sort(function (a, b) {
        return b.priority - a.priority;
    });

    const top = cands.slice(0, Math.min(3, cands.length));
    return pickRandom(top);
}

// 迭代加深 + Alpha-Beta 剪枝，带超时保护
// options: { maxDepth, timeBudget, rootLimit, innerLimit, strict }
function deepSearch(board, aiColor, humanColor, options) {
    const deadline = Date.now() + options.timeBudget;
    const rootLimit = options.rootLimit;
    const innerLimit = options.innerLimit;
    const strict = !!options.strict;

    let bestMove = orderedCandidates(board, aiColor, rootLimit)[0];

    for (let depth = 2; depth <= options.maxDepth; depth++) {
        const state = { timeout: false };
        const rootCands = orderedCandidates(board, aiColor, rootLimit);
        let currentBest = null;
        let currentScore = -Infinity;

        for (let i = 0; i < rootCands.length; i++) {
            const m = rootCands[i];
            board[m.r][m.c] = aiColor;
            const v = search(
                board,
                depth - 1,
                -Infinity,
                Infinity,
                false,
                aiColor,
                humanColor,
                innerLimit,
                deadline,
                state,
                strict
            );
            board[m.r][m.c] = EMPTY;

            if (state.timeout) {
                break;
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
        if (currentScore >= WIN_SCORE) {
            break;
        }
    }

    return bestMove;
}

// 困难：四层搜索，1.2 秒预算
function hardMove(board, aiColor, humanColor) {
    const cands = rules.getCandidates(board, 2);
    if (cands.length === 0) {
        return { r: 7, c: 7 };
    }

    const winMove = findImmediateWin(board, aiColor, cands);
    if (winMove) {
        return winMove;
    }
    const blockMove = findImmediateWin(board, humanColor, cands);
    if (blockMove) {
        return blockMove;
    }

    return deepSearch(board, aiColor, humanColor, {
        maxDepth: 4,
        timeBudget: 1200,
        rootLimit: 10,
        innerLimit: 8,
        strict: false,
    });
}

// 地狱：先做杀棋/必堵剪枝，再做六层搜索，2.5 秒预算
function hellMove(board, aiColor, humanColor) {
    const cands = rules.getCandidates(board, 2);
    if (cands.length === 0) {
        return { r: 7, c: 7 };
    }

    const winMove = findImmediateWin(board, aiColor, cands);
    if (winMove) {
        return winMove;
    }
    const blockMove = findImmediateWin(board, humanColor, cands);
    if (blockMove) {
        return blockMove;
    }

    return deepSearch(board, aiColor, humanColor, {
        maxDepth: 6,
        timeBudget: 2000,
        rootLimit: 14,
        innerLimit: 10,
        strict: true,
    });
}

// 统一入口：level 为 'easy' | 'medium' | 'hard' | 'hell'
function chooseMove(board, aiColor, humanColor, level) {
    if (level === 'easy') {
        return easyMove(board, aiColor, humanColor);
    }
    if (level === 'hard') {
        return hardMove(board, aiColor, humanColor);
    }
    if (level === 'hell') {
        return hellMove(board, aiColor, humanColor);
    }
    return mediumMove(board, aiColor, humanColor);
}

module.exports = {
    chooseMove: chooseMove,
    pointScore: pointScore,
    evaluateBoard: evaluateBoard,
};
