/**
 * 共享内核：画布环境、颜色、触摸热区、基础绘制工具。
 * 所有玩法模块（modes/*.js）都只依赖这里，不直接碰 wx。
 */

// 画布环境，由 game.js 写入、玩法模块只读
const env = {
    ctx: null,
    W: 375,
    H: 667,
    s: 1, // 整体缩放系数，按短边折算
    pixelScale: 1, // 实际使用的画布缩放，setTransform 不可用时退回 1
};

const C = {
    page: '#f5f7fa',
    board: '#e8c88f',
    line: '#7a5a2b',
    star: '#5c4219',
    text: '#1f2329',
    sub: '#646a73',
    hint: '#8f959e',
    blue: '#1769e0',
    blueSoft: '#eaf2ff',
    red: '#e34d59',
    green: '#2e9e5b',
    card: '#ffffff',
    cardSoft: '#f7f8fa',
    border: '#e5e8eb',
    mask: 'rgba(31, 35, 41, 0.55)',
    disabled: '#f2f3f5',
    disabledText: '#b0b5bd',
};

let hitAreas = [];
let renderHandler = null;

function setRenderHandler(fn) {
    renderHandler = fn;
}

// 玩法模块统一用它触发重绘，避免各自持有渲染入口
function requestRender() {
    if (renderHandler) {
        renderHandler();
    }
}

function resetHits() {
    hitAreas = [];
}

function getHits() {
    return hitAreas;
}

function addHit(x, y, w, h, fn) {
    hitAreas.push({ x: x, y: y, w: w, h: h, fn: fn });
}

// 命中判断：后加入的热区优先（弹窗盖在棋盘上）
function handleTap(x, y) {
    for (let i = hitAreas.length - 1; i >= 0; i--) {
        const a = hitAreas[i];
        if (x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h) {
            a.fn(x, y);
            return true;
        }
    }
    return false;
}

function pad2(n) {
    return n < 10 ? '0' + n : '' + n;
}

function formatClock(date) {
    return pad2(date.getHours()) + ':' + pad2(date.getMinutes()) + ':' + pad2(date.getSeconds());
}

function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
}

// ---------- 基础绘制 ----------

function roundRectPath(x, y, w, h, r) {
    const ctx = env.ctx;
    const radius = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
}

function fillRoundRect(x, y, w, h, r, fill) {
    roundRectPath(x, y, w, h, r);
    env.ctx.fillStyle = fill;
    env.ctx.fill();
}

function strokeRoundRect(x, y, w, h, r, stroke, lineWidth) {
    roundRectPath(x, y, w, h, r);
    env.ctx.strokeStyle = stroke;
    env.ctx.lineWidth = lineWidth;
    env.ctx.stroke();
}

function drawText(text, x, y, size, color, align, bold) {
    const ctx = env.ctx;
    ctx.font = (bold ? 'bold ' : '') + size.toFixed(1) + 'px sans-serif';
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
}

function measureText(text, size, bold) {
    const ctx = env.ctx;
    ctx.font = (bold ? 'bold ' : '') + size.toFixed(1) + 'px sans-serif';
    return ctx.measureText(text).width;
}

// 按宽度折行，'\n' 强制换行
function wrapText(text, maxWidth, size, bold) {
    const lines = [];
    let line = '';
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (ch === '\n') {
            lines.push(line);
            line = '';
            continue;
        }
        if (line && measureText(line + ch, size, bold) > maxWidth) {
            lines.push(line);
            line = ch;
        } else {
            line += ch;
        }
    }
    if (line) {
        lines.push(line);
    }
    return lines;
}

// 黑白棋子：深灰/浅灰径向渐变，五子棋与围棋共用
function drawStone(cx, cy, rad, isBlack) {
    const ctx = env.ctx;
    const grad = ctx.createRadialGradient(
        cx - rad * 0.35,
        cy - rad * 0.35,
        rad * 0.1,
        cx,
        cy,
        rad
    );
    if (isBlack) {
        grad.addColorStop(0, '#6b6b6b');
        grad.addColorStop(0.6, '#1a1a1a');
        grad.addColorStop(1, '#000000');
    } else {
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.65, '#e9e9e9');
        grad.addColorStop(1, '#cfcfcf');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
}

// 关键落点标记：蓝色半透明圆圈，可带标注文字（手数、禁、堵等）
function drawMark(cx, cy, rad, label) {
    const ctx = env.ctx;
    ctx.fillStyle = 'rgba(23, 105, 224, 0.16)';
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = C.blue;
    ctx.lineWidth = 2 * env.s;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();
    if (label) {
        drawText(label, cx, cy, rad * 1.1, C.blue, 'center', true);
    }
}

module.exports = {
    env: env,
    C: C,
    setRenderHandler: setRenderHandler,
    requestRender: requestRender,
    resetHits: resetHits,
    getHits: getHits,
    addHit: addHit,
    handleTap: handleTap,
    pad2: pad2,
    formatClock: formatClock,
    clamp: clamp,
    roundRectPath: roundRectPath,
    fillRoundRect: fillRoundRect,
    strokeRoundRect: strokeRoundRect,
    drawText: drawText,
    measureText: measureText,
    wrapText: wrapText,
    drawStone: drawStone,
    drawMark: drawMark,
};
