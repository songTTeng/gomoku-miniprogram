// 五子棋规则与棋盘基础操作（纯函数，无小程序 API 依赖，便于单测）
const SIZE = 15;
const EMPTY = 0;
const BLACK = 1;
const WHITE = 2;

// 四个方向：横、竖、正斜、反斜
const DIRS = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
];

function createBoard() {
    const board = [];
    for (let r = 0; r < SIZE; r++) {
        const row = [];
        for (let c = 0; c < SIZE; c++) {
            row.push(EMPTY);
        }
        board.push(row);
    }
    return board;
}

function inBounds(r, c) {
    return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
}

// 检查 (r,c) 落子后是否连成五子，返回连珠坐标数组，未连成返回 null
function checkWin(board, r, c) {
    const color = board[r][c];
    if (color === EMPTY) {
        return null;
    }
    for (let i = 0; i < DIRS.length; i++) {
        const dr = DIRS[i][0];
        const dc = DIRS[i][1];
        const cells = [[r, c]];

        for (let k = 1; k < SIZE; k++) {
            const nr = r + dr * k;
            const nc = c + dc * k;
            if (!inBounds(nr, nc) || board[nr][nc] !== color) {
                break;
            }
            cells.push([nr, nc]);
        }
        for (let k = 1; k < SIZE; k++) {
            const nr = r - dr * k;
            const nc = c - dc * k;
            if (!inBounds(nr, nc) || board[nr][nc] !== color) {
                break;
            }
            cells.unshift([nr, nc]);
        }

        if (cells.length >= 5) {
            return cells;
        }
    }
    return null;
}

function isBoardFull(board) {
    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            if (board[r][c] === EMPTY) {
                return false;
            }
        }
    }
    return true;
}

// 候选点：已有棋子周围 radius 格内的空位；空棋盘返回天元
function getCandidates(board, radius) {
    const range = radius || 2;
    const seen = {};
    const result = [];
    let hasStone = false;

    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            if (board[r][c] === EMPTY) {
                continue;
            }
            hasStone = true;
            for (let dr = -range; dr <= range; dr++) {
                for (let dc = -range; dc <= range; dc++) {
                    const nr = r + dr;
                    const nc = c + dc;
                    if (!inBounds(nr, nc) || board[nr][nc] !== EMPTY) {
                        continue;
                    }
                    const key = nr * SIZE + nc;
                    if (seen[key]) {
                        continue;
                    }
                    seen[key] = true;
                    result.push({ r: nr, c: nc });
                }
            }
        }
    }

    if (!hasStone) {
        return [{ r: 7, c: 7 }];
    }
    return result;
}

module.exports = {
    SIZE: SIZE,
    EMPTY: EMPTY,
    BLACK: BLACK,
    WHITE: WHITE,
    DIRS: DIRS,
    createBoard: createBoard,
    inBounds: inBounds,
    checkWin: checkWin,
    isBoardFull: isBoardFull,
    getCandidates: getCandidates,
};
