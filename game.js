/**
 * 棋类合集 · 微信小游戏版
 * 入口：创建上屏 canvas、绑定触摸、尺寸变化；首页三张玩法卡片，点了进入对应玩法。
 * 玩法逻辑都在 modes/*.js，共享绘制在 core.js / ui.js。
 */

const core = require('./core.js');

const env = core.env;
const C = core.C;

const MODES = [
    require('./modes/gomoku.js'),
    require('./modes/xiangqi.js'),
    require('./modes/go.js'),
];

let canvas = null;
let ctx = null;
let dpr = 2;

// 'home' 展示玩法卡片；否则是对局界面
let scene = 'home';
let current = null;
const instances = {};

// ---------- 画布 ----------

function readWindow() {
    try {
        const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
        if (info && info.windowWidth) {
            return { w: info.windowWidth, h: info.windowHeight, dpr: info.pixelRatio || 2 };
        }
    } catch (e) {
        // 忽略，走兜底尺寸
    }
    return { w: 375, h: 667, dpr: 2 };
}

function applySize(info) {
    const size = info || readWindow();
    env.W = size.w;
    env.H = size.h;
    dpr = size.dpr || dpr;
    // 个别环境的 2D 上下文没有 setTransform，这时不放大画布，保证逻辑坐标与触摸坐标一致
    env.pixelScale = typeof ctx.setTransform === 'function' ? dpr : 1;
    canvas.width = Math.round(env.W * env.pixelScale);
    canvas.height = Math.round(env.H * env.pixelScale);
    env.s = core.clamp(Math.min(env.W, env.H) / 375, 0.75, 2);
    if (current) {
        current.resize();
    }
}

// ---------- 场景切换 ----------

const host = {
    goHome: function () {
        if (current) {
            current.leave();
        }
        current = null;
        scene = 'home';
        render();
    },
};

function enterMode(id) {
    let target = MODES[0];
    for (let i = 0; i < MODES.length; i++) {
        if (MODES[i].id === id) {
            target = MODES[i];
        }
    }
    if (!instances[id]) {
        instances[id] = target.create(host);
    }
    if (current) {
        current.leave();
    }
    current = instances[id];
    scene = id;
    current.resize();
    current.enter();
}

// ---------- 首页 ----------

// 首页图标：三种玩法三种视觉语言，一眼能分清
// 五子棋 -> 五子连珠；象棋 -> 立体棋子刻「車」；围棋 -> 星位棋盘黑白对峙
function drawIcon(x, y, size, id) {
    if (id === 'xiangqi') {
        drawXiangqiIcon(x, y, size);
    } else if (id === 'go') {
        drawGoIcon(x, y, size);
    } else {
        drawGomokuIcon(x, y, size);
    }
}

// 五子棋：横向五子连成一线，末子朱砂点睛，直指「连五即胜」
function drawGomokuIcon(x, y, size) {
    const s = env.s;
    const ctx = env.ctx;
    const pad = size * 0.15;
    const inner = size - pad * 2;
    core.fillRoundRect(x, y, size, size, 5 * s, C.board);
    core.strokeRoundRect(x, y, size, size, 5 * s, C.border, Math.max(1, s));

    const n = 5;
    const cell = inner / (n - 1);
    ctx.strokeStyle = C.line;
    ctx.lineWidth = Math.max(1, 0.85 * s);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
        const p = pad + cell * i;
        ctx.moveTo(x + pad, y + p);
        ctx.lineTo(x + pad + inner, y + p);
        ctx.moveTo(x + p, y + pad);
        ctx.lineTo(x + p, y + pad + inner);
    }
    ctx.stroke();

    const row = 2;
    const rad = cell * 0.42;
    const cy = y + pad + cell * row;
    for (let c = 0; c < n; c++) {
        const px = x + pad + cell * c;
        core.drawStone(px, cy, rad, true);
        if (c === n - 1) {
            ctx.strokeStyle = C.red;
            ctx.lineWidth = Math.max(1.5, 2 * s);
            ctx.beginPath();
            ctx.arc(px, cy, rad * 1.12, 0, Math.PI * 2);
            ctx.stroke();
        }
    }
}

// 象棋：楚河汉界棋盘底 + 一枚立体朱砂棋子刻「車」，这是象棋最强的识别符号
function drawXiangqiIcon(x, y, size) {
    const s = env.s;
    const ctx = env.ctx;
    core.fillRoundRect(x, y, size, size, 5 * s, C.board);
    core.strokeRoundRect(x, y, size, size, 5 * s, C.border, Math.max(1, s));

    const pad = size * 0.1;
    const inner = size - pad * 2;
    const cols = 5;
    const cellW = inner / (cols - 1);
    ctx.strokeStyle = C.line;
    ctx.lineWidth = Math.max(1, 0.8 * s);
    ctx.beginPath();
    for (let i = 0; i < cols; i++) {
        const px = x + pad + cellW * i;
        ctx.moveTo(px, y + pad);
        ctx.lineTo(px, y + pad + inner * 0.42);
        ctx.moveTo(px, y + pad + inner * 0.58);
        ctx.lineTo(px, y + pad + inner);
    }
    ctx.moveTo(x + pad, y + pad);
    ctx.lineTo(x + pad + inner, y + pad);
    ctx.moveTo(x + pad, y + pad + inner);
    ctx.lineTo(x + pad + inner, y + pad + inner);
    ctx.stroke();

    const cx = x + size / 2;
    const cy = y + size / 2;
    const r = size * 0.3;
    const thick = size * 0.055;
    // 棋子侧面厚度
    ctx.fillStyle = '#9A6E3C';
    ctx.beginPath();
    ctx.arc(cx, cy + thick, r, 0, Math.PI * 2);
    ctx.fill();
    // 正面温木渐变
    const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.1, cx, cy, r);
    grad.addColorStop(0, '#F2DCAA');
    grad.addColorStop(1, '#D6B173');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8A6236';
    ctx.lineWidth = Math.max(1, 1.2 * s);
    ctx.stroke();
    // 内圈刻线
    ctx.strokeStyle = '#B4894E';
    ctx.lineWidth = Math.max(1, 0.9 * s);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.82, 0, Math.PI * 2);
    ctx.stroke();
    core.drawText('車', cx, cy + 0.5 * s, r * 1.3, C.red, 'center', true, true);
}

// 围棋：五路棋盘 + 星位 + 黑白子两角对峙，「星位」是围棋独有的符号
function drawGoIcon(x, y, size) {
    const s = env.s;
    const ctx = env.ctx;
    const pad = size * 0.14;
    const inner = size - pad * 2;
    core.fillRoundRect(x, y, size, size, 5 * s, C.board);
    core.strokeRoundRect(x, y, size, size, 5 * s, C.border, Math.max(1, s));

    const n = 5;
    const cell = inner / (n - 1);
    ctx.strokeStyle = C.line;
    ctx.lineWidth = Math.max(1, 0.85 * s);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
        const p = pad + cell * i;
        ctx.moveTo(x + pad, y + p);
        ctx.lineTo(x + pad + inner, y + p);
        ctx.moveTo(x + p, y + pad);
        ctx.lineTo(x + p, y + pad + inner);
    }
    ctx.stroke();

    // 星位小点：先画，避免被棋子盖住关键位置
    ctx.fillStyle = C.star;
    const starR = Math.max(1.6, 2.2 * s);
    const stars = [[1, 1], [3, 1], [1, 3], [3, 3]];
    for (let i = 0; i < stars.length; i++) {
        ctx.beginPath();
        ctx.arc(x + pad + cell * stars[i][0], y + pad + cell * stars[i][1], starR, 0, Math.PI * 2);
        ctx.fill();
    }

    // 黑白子左上角与右下角对峙，天元留空
    const rad = cell * 0.44;
    const layout = [
        [1, 1, true], [2, 1, true], [1, 2, true],
        [3, 3, false], [2, 3, false], [3, 2, false],
    ];
    for (let i = 0; i < layout.length; i++) {
        const p = layout[i];
        core.drawStone(x + pad + cell * p[0], y + pad + cell * p[1], rad, p[2]);
    }
}

// 合规信息：游戏名已在标题大字，这里补「适龄提示 + 健康游戏忠告」，
// 让首页截图可直接用于提审（名称、适龄、忠告三项齐全）
function drawCompliance(x, y, w) {
    const s = env.s;
    env.ctx.fillStyle = C.border;
    env.ctx.fillRect(x, y, w, Math.max(1, s));

    const badgeW = 24 * s;
    const badgeH = 16 * s;
    const rowY = y + 10 * s;
    core.fillRoundRect(x, rowY, badgeW, badgeH, 3 * s, C.blue);
    core.drawText('8+', x + badgeW / 2, rowY + badgeH / 2, 11 * s, '#FFF9EF', 'center', true);
    core.drawText('适龄提示 · 8周岁及以上', x + badgeW + 8 * s, rowY + badgeH / 2, 10.5 * s, C.sub, 'left', false);

    // 文化部标准健康游戏忠告文案
    const health =
        '健康游戏忠告：抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。';
    const lines = core.wrapText(health, w, 9 * s, false);
    let ty = rowY + badgeH + 10 * s;
    for (let i = 0; i < Math.min(3, lines.length); i++) {
        core.drawText(lines[i], x, ty, 9.5 * s, C.sub, 'left', false);
        ty += 12.5 * s;
    }
}

function drawHome() {
    const s = env.s;
    const W = env.W;
    const H = env.H;
    const pad = Math.round(16 * s);

    const headerH = 68 * s;
    core.drawText('五子棋棋趣馆', pad, pad + 19 * s, 26 * s, C.text, 'left', true, true);

    // 朱砂小印：首页唯一的重音
    const seal = 26 * s;
    core.fillRoundRect(W - pad - seal, pad + 4 * s, seal, seal, 4 * s, C.red);
    core.drawText('棋', W - pad - seal / 2, pad + 4 * s + seal / 2, 15 * s, '#FFF9EF', 'center', true, true);

    core.drawText('选一个玩法开始，都带难度分级和图文攻略', pad, pad + 47 * s, 12 * s, C.sub, 'left', false);
    env.ctx.fillStyle = C.border;
    env.ctx.fillRect(pad, pad + headerH - 6 * s, W - pad * 2, Math.max(1, s));

    const gap = 10 * s;
    const footerH = 82 * s; // 底部让位给合规区（适龄提示 + 健康游戏忠告）
    const availH = H - pad * 2 - headerH - gap * (MODES.length - 1) - footerH;
    const cardH = Math.max(90 * s, Math.min(165 * s, Math.floor(availH / MODES.length)));
    const cardW = W - pad * 2;

    let y = pad + headerH;
    for (let i = 0; i < MODES.length; i++) {
        const mode = MODES[i];
        const isLast = i === MODES.length - 1;

        core.fillRoundRect(pad, y, cardW, cardH, 6 * s, C.card);
        core.strokeRoundRect(pad, y, cardW, cardH, 6 * s, C.border, Math.max(1, s));
        core.fillRoundRect(pad, y + 10 * s, 3 * s, cardH - 20 * s, 1.5 * s, mode.accent);

        const iconSize = cardH - 26 * s;
        drawIcon(pad + 14 * s, y + 13 * s, iconSize, mode.id);

        const tx = pad + 14 * s + iconSize + 14 * s;
        const textW = cardW - (tx - pad) - 30 * s;
        core.drawText(mode.name, tx, y + cardH * 0.3, 20 * s, C.text, 'left', true, true);
        core.drawText(mode.tagline, tx, y + cardH * 0.55, 12 * s, mode.accent, 'left', false);
        const descLines = core.wrapText(mode.desc, textW, 10.5 * s, false);
        for (let k = 0; k < Math.min(2, descLines.length); k++) {
            core.drawText(descLines[k], tx, y + cardH * 0.76 + k * 14 * s, 10.5 * s, C.sub, 'left', false);
        }

        const ax = pad + cardW - 22 * s;
        const ay = y + cardH / 2;
        env.ctx.strokeStyle = C.blue;
        env.ctx.lineWidth = 1.8 * s;
        env.ctx.beginPath();
        env.ctx.moveTo(ax - 5 * s, ay - 6 * s);
        env.ctx.lineTo(ax + 1 * s, ay);
        env.ctx.lineTo(ax - 5 * s, ay + 6 * s);
        env.ctx.stroke();

        core.addHit(pad, y, cardW, cardH, makeEnter(mode.id));

        y += cardH + (isLast ? 0 : gap);
    }

    drawCompliance(pad, H - pad - 70 * s, W - pad * 2);
}

function makeEnter(id) {
    return function () {
        enterMode(id);
    };
}

// ---------- 渲染 ----------

function render() {
    try {
        core.resetHits();
        if (typeof ctx.setTransform === 'function') {
            ctx.setTransform(env.pixelScale, 0, 0, env.pixelScale, 0, 0);
        }
        ctx.clearRect(0, 0, env.W, env.H);
        ctx.fillStyle = C.page;
        ctx.fillRect(0, 0, env.W, env.H);

        if (scene === 'home' || !current) {
            drawHome();
        } else {
            current.draw();
        }
    } catch (e) {
        core.resetHits();
        console.error('[game] 渲染失败', e && e.message, e && e.stack);
        try {
            ctx.fillStyle = C.red;
            ctx.font = '13px sans-serif';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.fillText('渲染出错：' + (e && e.message ? e.message : e), 12, 12);
        } catch (_) {
            // 连兜底绘制都失败就放弃
        }
    }
}

// ---------- 触摸 ----------

// 兼容不同基础库：老版本用 x/y，新版本用 clientX/clientY
function readTouchPoint(event) {
    if (!event) {
        return null;
    }
    const list =
        (event.touches && event.touches.length && event.touches) ||
        (event.changedTouches && event.changedTouches.length && event.changedTouches) ||
        [];
    const t = list[0];
    if (!t) {
        return null;
    }

    let x = t.clientX;
    let y = t.clientY;
    if (typeof x !== 'number' || typeof y !== 'number') {
        x = t.pageX;
        y = t.pageY;
    }
    if (typeof x !== 'number' || typeof y !== 'number') {
        x = t.x;
        y = t.y;
    }
    if (typeof x !== 'number' || typeof y !== 'number') {
        return null;
    }

    // 若拿到的是物理像素坐标，换算回逻辑坐标
    if ((x > env.W || y > env.H) && env.pixelScale > 1) {
        x = x / env.pixelScale;
        y = y / env.pixelScale;
    }
    return { x: x, y: y };
}

// ---------- 启动 ----------

function init() {
    canvas = wx.createCanvas();
    ctx = canvas.getContext('2d');
    env.ctx = ctx;
    core.setRenderHandler(render);

    try {
        applySize();
    } catch (e) {
        console.error('[game] 初始化尺寸失败', e && e.message);
    }

    wx.onTouchStart(function (event) {
        const point = readTouchPoint(event);
        if (!point) {
            const raw = event && event.touches && event.touches[0];
            console.warn('[game] 触摸事件无法解析坐标', raw);
            return;
        }
        const hit = core.handleTap(point.x, point.y);
        console.log('[game] 触摸', point.x.toFixed(1), point.y.toFixed(1), '命中', hit);
    });

    if (wx.onWindowResize) {
        wx.onWindowResize(function (res) {
            if (res && res.size && res.size.windowWidth) {
                applySize({
                    w: res.size.windowWidth,
                    h: res.size.windowHeight,
                    dpr: res.size.pixelRatio || dpr,
                });
            } else {
                applySize();
            }
            render();
        });
    }

    console.log('[game] 启动完成', env.W + 'x' + env.H, 'dpr', dpr, 'scale', env.pixelScale);
    render();
}

init();

// 暴露给调试用
if (typeof GameGlobal !== 'undefined') {
    GameGlobal.__game = {
        env: env,
        scene: function () {
            return scene;
        },
        current: function () {
            return current;
        },
        instances: instances,
        enterMode: enterMode,
        goHome: host.goHome,
        render: render,
    };
}
