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

function drawIcon(x, y, size, id, accent) {
    const s = env.s;
    core.fillRoundRect(x, y, size, size, 10 * s, accent);

    const ctx2 = env.ctx;
    const pad = size * 0.18;
    const inner = size - pad * 2;

    ctx2.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx2.lineWidth = Math.max(1, s);
    ctx2.beginPath();

    if (id === 'xiangqi') {
        // 象棋：画几横几竖加一条河界
        for (let i = 0; i < 4; i++) {
            const py = y + pad + (inner * i) / 3;
            ctx2.moveTo(x + pad, py);
            ctx2.lineTo(x + pad + inner, py);
        }
        for (let i = 0; i < 4; i++) {
            const px = x + pad + (inner * i) / 3;
            ctx2.moveTo(px, y + pad);
            ctx2.lineTo(px, y + pad + inner * 0.42);
            ctx2.moveTo(px, y + pad + inner * 0.58);
            ctx2.lineTo(px, y + pad + inner);
        }
        ctx2.stroke();

        core.drawStone(x + pad + inner * 0.3, y + pad + inner * 0.22, size * 0.1, false);
        core.drawStone(x + pad + inner * 0.7, y + pad + inner * 0.78, size * 0.1, true);
    } else {
        // 五子棋 / 围棋：方格 + 几颗子
        const n = id === 'go' ? 4 : 4;
        for (let i = 0; i < n; i++) {
            const p = y + pad + (inner * i) / (n - 1);
            ctx2.moveTo(x + pad, p);
            ctx2.lineTo(x + pad + inner, p);
            const q = x + pad + (inner * i) / (n - 1);
            ctx2.moveTo(q, y + pad);
            ctx2.lineTo(q, y + pad + inner);
        }
        ctx2.stroke();

        const cell = inner / (n - 1);
        const stones =
            id === 'go'
                ? [
                      [1, 1, true],
                      [1, 2, true],
                      [2, 2, false],
                      [2, 1, true],
                  ]
                : [
                      [1, 1, true],
                      [1, 2, true],
                      [1, 3, true],
                      [2, 2, false],
                      [2, 3, false],
                  ];
        for (let i = 0; i < stones.length; i++) {
            core.drawStone(
                x + pad + stones[i][1] * cell,
                y + pad + stones[i][0] * cell,
                size * 0.085,
                stones[i][2]
            );
        }
    }
}

function drawHome() {
    const s = env.s;
    const W = env.W;
    const H = env.H;
    const pad = Math.round(16 * s);

    const headerH = 62 * s;
    core.drawText('对弈', pad, pad + 18 * s, 26 * s, C.text, 'left', true);
    core.drawText('选一个玩法开始，都带难度分级和图文攻略', pad, pad + 44 * s, 12 * s, C.sub, 'left', false);

    const gap = 12 * s;
    const footerH = 22 * s;
    const availH = H - pad * 2 - headerH - gap * (MODES.length - 1) - footerH;
    const cardH = Math.max(72 * s, Math.min(118 * s, Math.floor(availH / MODES.length)));
    const cardW = W - pad * 2;

    let y = pad + headerH;
    for (let i = 0; i < MODES.length; i++) {
        const mode = MODES[i];
        const isLast = i === MODES.length - 1;

        core.fillRoundRect(pad, y, cardW, cardH, 12 * s, C.card);
        core.strokeRoundRect(pad, y, cardW, cardH, 12 * s, C.border, Math.max(1, s));

        const iconSize = cardH - 24 * s;
        drawIcon(pad + 12 * s, y + 12 * s, iconSize, mode.id, mode.accent);

        const tx = pad + 12 * s + iconSize + 14 * s;
        core.drawText(mode.name, tx, y + cardH * 0.3, 20 * s, C.text, 'left', true);
        core.drawText(mode.tagline, tx, y + cardH * 0.55, 12 * s, mode.accent, 'left', false);
        core.drawText(mode.desc, tx, y + cardH * 0.76, 11 * s, C.sub, 'left', false);

        // 右侧箭头
        const ax = pad + cardW - 22 * s;
        const ay = y + cardH / 2;
        env.ctx.strokeStyle = C.hint;
        env.ctx.lineWidth = 1.8 * s;
        env.ctx.beginPath();
        env.ctx.moveTo(ax - 5 * s, ay - 6 * s);
        env.ctx.lineTo(ax + 1 * s, ay);
        env.ctx.lineTo(ax - 5 * s, ay + 6 * s);
        env.ctx.stroke();

        core.addHit(pad, y, cardW, cardH, makeEnter(mode.id));

        y += cardH + (isLast ? 0 : gap);
    }

    core.drawText(
        '每个玩法都有四档难度 · 每局可悔棋一步',
        W / 2,
        H - pad - 6 * s,
        11 * s,
        C.hint,
        'center',
        false
    );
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
            ctx.fillStyle = '#e34d59';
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
