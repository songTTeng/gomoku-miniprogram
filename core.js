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

// 视觉语言：棋谱纸、墨、朱砂、靛青。标题用宋体，正文用黑体，字本身就是气质的一部分。
const C = {
    page: '#F3EFE5', // 宣纸
    board: '#E6D6B2', // 檀木棋盘
    line: '#6E5D46', // 墨线
    star: '#5A4B39',
    text: '#25211B', // 墨
    sub: '#6B6355', // 淡墨
    hint: '#A39A88', // 远墨
    blue: '#31596B', // 靛青：选中 / 攻略 / 可走点
    blueSoft: '#E5EDF0',
    red: '#B44330', // 朱砂：将军 / 决胜 / 主按钮
    green: '#4C7A5A', // 松绿：围棋
    card: '#FBF9F3', // 笺纸
    cardSoft: '#F0ECE1',
    border: '#D9CFBA',
    mask: 'rgba(31, 30, 25, 0.58)',
    disabled: '#EAE5DA',
    disabledText: '#ABA393',
    fontSans: '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif',
    fontSerif: '"Songti SC","STSong","Noto Serif CJK SC","SimSun",serif',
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

function drawText(text, x, y, size, color, align, bold, serif) {
    const ctx = env.ctx;
    ctx.font = (bold ? 'bold ' : '') + size.toFixed(1) + 'px ' + (serif ? C.fontSerif : C.fontSans);
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
}

function measureText(text, size, bold, serif) {
    const ctx = env.ctx;
    ctx.font = (bold ? 'bold ' : '') + size.toFixed(1) + 'px ' + (serif ? C.fontSerif : C.fontSans);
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

// 黑白子：玄石与温玉，去掉纯黑纯白的塑料感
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
        grad.addColorStop(0, '#696560');
        grad.addColorStop(0.6, '#2A2723');
        grad.addColorStop(1, '#171512');
    } else {
        grad.addColorStop(0, '#FFFDF7');
        grad.addColorStop(0.65, '#F2EDE1');
        grad.addColorStop(1, '#D8D0BE');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
}

// 关键落点标记：靛青半透明圆圈，可带标注文字（手数、禁、堵等）
function drawMark(cx, cy, rad, label) {
    const ctx = env.ctx;
    ctx.fillStyle = 'rgba(49, 89, 107, 0.16)';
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
