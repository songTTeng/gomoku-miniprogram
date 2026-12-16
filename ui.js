/**
 * 通用界面：信息栏、开局弹窗、结算弹窗、攻略页，以及棋盘/示意图绘制。
 * 全部数据驱动——各玩法模块只传 spec，不各自写一套绘制。
 */

const core = require('./core.js');

const env = core.env;
const C = core.C;

// 信息栏在缩放系数 u = 1 时所需的高度（与 drawSide 的排版一一对应）
const SIDE_NEED = 244;

// ---------- 棋盘绘制 ----------

// 网格棋盘（五子棋 15 路、围棋 9 路、攻略示意图）
// opts: { stones:[[r,c,'b'|'w']], marks:[[r,c,label]], stars:[[r,c]], winCells:[[r,c]], last:[r,c], radius }
// winCells 除了给棋子画红圈，还会把决胜连珠连成一条线（画在棋子下方）
function drawGridBoard(x, y, size, n, opts) {
    const ctx = env.ctx;
    const s = env.s;
    const o = opts || {};
    const cell = size / n;

    core.fillRoundRect(x, y, size, size, 8 * s, C.board);

    ctx.strokeStyle = C.line;
    ctx.lineWidth = Math.max(1, s);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
        const px = x + (i + 0.5) * cell;
        const py = y + (i + 0.5) * cell;
        ctx.moveTo(x + 0.5 * cell, py);
        ctx.lineTo(x + size - 0.5 * cell, py);
        ctx.moveTo(px, y + 0.5 * cell);
        ctx.lineTo(px, y + size - 0.5 * cell);
    }
    ctx.stroke();

    if (o.stars) {
        ctx.fillStyle = C.star;
        for (let i = 0; i < o.stars.length; i++) {
            ctx.beginPath();
            ctx.arc(
                x + (o.stars[i][1] + 0.5) * cell,
                y + (o.stars[i][0] + 0.5) * cell,
                3 * s,
                0,
                Math.PI * 2
            );
            ctx.fill();
        }
    }

    const winMap = {};
    if (o.winCells) {
        for (let i = 0; i < o.winCells.length; i++) {
            winMap[o.winCells[i][0] * n + o.winCells[i][1]] = true;
        }
    }

    if (o.winCells && o.winCells.length > 1) {
        const a = o.winCells[0];
        const b = o.winCells[o.winCells.length - 1];
        ctx.strokeStyle = 'rgba(180, 67, 48, 0.85)';
        ctx.lineWidth = Math.max(3, cell * 0.18);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x + (a[1] + 0.5) * cell, y + (a[0] + 0.5) * cell);
        ctx.lineTo(x + (b[1] + 0.5) * cell, y + (b[0] + 0.5) * cell);
        ctx.stroke();
    }

    const stones = o.stones || [];
    for (let i = 0; i < stones.length; i++) {
        const st = stones[i];
        const cx = x + (st[1] + 0.5) * cell;
        const cy = y + (st[0] + 0.5) * cell;
        const rad = cell * (o.radius || 0.43);
        core.drawStone(cx, cy, rad, st[2] === 'b');

        if (winMap[st[0] * n + st[1]]) {
            ctx.strokeStyle = C.red;
            ctx.lineWidth = 2 * s;
            ctx.beginPath();
            ctx.arc(cx, cy, rad, 0, Math.PI * 2);
            ctx.stroke();
        }
        if (o.last && o.last[0] === st[0] && o.last[1] === st[1]) {
            ctx.fillStyle = C.red;
            ctx.beginPath();
            ctx.arc(cx, cy, rad * 0.26, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    const marks = o.marks || [];
    for (let i = 0; i < marks.length; i++) {
        const mk = marks[i];
        core.drawMark(
            x + (mk[1] + 0.5) * cell,
            y + (mk[0] + 0.5) * cell,
            cell * 0.42,
            mk[2]
        );
    }

    return { cell: cell };
}

// 象棋棋盘：9 列 × 10 行，河界在第 4、5 行之间
// opts: { pieces:[{r,c,side:'r'|'b',char}], marks:[[r,c,label]], selected:[r,c], last:{from,to}, targets:[[r,c]], checkKing:[r,c] }
function drawXiangqiBoard(x, y, cell, opts) {
    const ctx = env.ctx;
    const s = env.s;
    const o = opts || {};
    const w = cell * 9;
    const h = cell * 10;

    core.fillRoundRect(x, y, w, h, 8 * s, C.board);

    const px = function (c) {
        return x + (c + 0.5) * cell;
    };
    const py = function (r) {
        return y + (r + 0.5) * cell;
    };

    ctx.strokeStyle = C.line;
    ctx.lineWidth = Math.max(1, s);
    ctx.beginPath();
    for (let r = 0; r < 10; r++) {
        ctx.moveTo(px(0), py(r));
        ctx.lineTo(px(8), py(r));
    }
    for (let c = 0; c < 9; c++) {
        if (c === 0 || c === 8) {
            ctx.moveTo(px(c), py(0));
            ctx.lineTo(px(c), py(9));
        } else {
            // 中间七条竖线在河界处断开
            ctx.moveTo(px(c), py(0));
            ctx.lineTo(px(c), py(4));
            ctx.moveTo(px(c), py(5));
            ctx.lineTo(px(c), py(9));
        }
    }
    // 九宫斜线
    ctx.moveTo(px(3), py(0));
    ctx.lineTo(px(5), py(2));
    ctx.moveTo(px(5), py(0));
    ctx.lineTo(px(3), py(2));
    ctx.moveTo(px(3), py(7));
    ctx.lineTo(px(5), py(9));
    ctx.moveTo(px(5), py(7));
    ctx.lineTo(px(3), py(9));
    ctx.stroke();

    const labelSize = Math.max(9, cell * 0.36);
    core.drawText('楚河', px(1.5), py(4.5), labelSize, C.line, 'center', false);
    core.drawText('汉界', px(6.5), py(4.5), labelSize, C.line, 'center', false);

    // 可走位置提示
    const targets = o.targets || [];
    for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        ctx.fillStyle = 'rgba(49, 89, 107, 0.32)';
        ctx.beginPath();
        ctx.arc(px(t[1]), py(t[0]), cell * 0.16, 0, Math.PI * 2);
        ctx.fill();
    }

    // 上一步标记
    if (o.last) {
        ctx.strokeStyle = C.blue;
        ctx.lineWidth = 2 * s;
        const a = o.last.from;
        const b = o.last.to;
        if (a) {
            ctx.beginPath();
            ctx.arc(px(a[1]), py(a[0]), cell * 0.46, 0, Math.PI * 2);
            ctx.stroke();
        }
        if (b) {
            ctx.beginPath();
            ctx.arc(px(b[1]), py(b[0]), cell * 0.46, 0, Math.PI * 2);
            ctx.stroke();
        }
    }

    const pieces = o.pieces || [];
    for (let i = 0; i < pieces.length; i++) {
        const p = pieces[i];
        const cx = px(p.c);
        const cy = py(p.r);
        const rad = cell * 0.42;
        const isRed = p.side === 'r';

        ctx.fillStyle = C.card;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = isRed ? C.red : C.text;
        ctx.lineWidth = Math.max(1.2, 1.6 * s);
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.stroke();

        if (o.selected && o.selected[0] === p.r && o.selected[1] === p.c) {
            ctx.strokeStyle = C.blue;
            ctx.lineWidth = 2.5 * s;
            ctx.beginPath();
            ctx.arc(cx, cy, rad + 2 * s, 0, Math.PI * 2);
            ctx.stroke();
        }

        core.drawText(p.char, cx, cy, rad * 1.05, isRed ? C.red : C.text, 'center', true, true);
    }

    // 被将军的将/帅套红圈，和棋盘上的可走点区分开
    if (o.checkKing) {
        const cx = px(o.checkKing[1]);
        const cy = py(o.checkKing[0]);
        ctx.strokeStyle = C.red;
        ctx.lineWidth = 3 * s;
        ctx.beginPath();
        ctx.arc(cx, cy, cell * 0.5, 0, Math.PI * 2);
        ctx.stroke();
        core.drawText('将', cx, cy - cell * 0.66, Math.max(10, cell * 0.38), C.red, 'center', true);
    }

    const marks = o.marks || [];
    for (let i = 0; i < marks.length; i++) {
        const mk = marks[i];
        core.drawMark(px(mk[1]), py(mk[0]), cell * 0.42, mk[2]);
    }

    return { cell: cell, w: w, h: h };
}

// ---------- 布局 ----------

// 一律竖屏：信息栏在上、棋盘在下，窗口再怎么变也保持上下堆叠
// ratio = 棋盘高宽比（方格棋盘 1，象棋 10/9）
function computeLayout(ratio) {
    const s = env.s;
    const pad = Math.round(16 * s);
    const availW = env.W - pad * 2;
    const availH = env.H - pad * 3;

    // 棋盘尽量大；高度不够时先压缩信息栏
    let u = s;
    let sideH = SIDE_NEED * u;
    if (availH - sideH < Math.min(availW, 280) * ratio) {
        const minBoard = Math.max(160, Math.round(availH * 0.62));
        const maxSide = Math.max(110, availH - minBoard);
        u = Math.max(0.55, Math.min(s, maxSide / SIDE_NEED));
        sideH = SIDE_NEED * u;
    }

    // 棋盘宽度同时受可用宽和可用高约束
    const boardW = Math.max(150, Math.round(Math.min(availW, (availH - sideH) / ratio)));
    const boardH = Math.round(boardW * ratio);
    sideH = Math.round(sideH);

    const totalH = sideH + pad + boardH;
    const y0 = Math.max(pad, Math.round((env.H - totalH) / 2));

    return {
        side: { x: pad, y: y0, w: availW, h: sideH },
        board: {
            x: Math.round((env.W - boardW) / 2),
            y: y0 + sideH + pad,
            w: boardW,
            h: boardH,
        },
    };
}

// ---------- 信息栏 ----------

// p: {x,y,w,h}；spec 见各玩法模块
function drawSide(p, spec) {
    // 复盘详情多一行，按可用高度重新收紧字号，避免挤压按钮
    const detailLines = spec.details ? spec.details.length : 0;
    const need = SIDE_NEED + Math.max(0, detailLines - 1) * 16;
    const u = Math.min(env.s, p.h / need);
    let y = p.y;

    core.drawText(spec.title, p.x, y + 13 * u, 22 * u, C.text, 'left', true, true);

    // 标题行右侧：攻略胶囊 + 首页胶囊，不占额外高度
    const guideW = 52 * u;
    const guideH = 22 * u;
    const guideX = p.x + p.w - guideW;
    core.fillRoundRect(guideX, y + 2 * u, guideW, guideH, 11 * u, C.blueSoft);
    core.drawText('攻略', guideX + guideW / 2, y + 2 * u + guideH / 2, 11 * u, C.blue, 'center', false);
    core.addHit(guideX, y + 2 * u, guideW, guideH, spec.onGuide);

    if (spec.onHome) {
        const homeW = 52 * u;
        const homeX = guideX - homeW - 6 * u;
        core.fillRoundRect(homeX, y + 2 * u, homeW, guideH, 11 * u, C.cardSoft);
        core.strokeRoundRect(homeX, y + 2 * u, homeW, guideH, 11 * u, C.border, Math.max(1, env.s));
        core.drawText('首页', homeX + homeW / 2, y + 2 * u + guideH / 2, 11 * u, C.sub, 'center', false);
        core.addHit(homeX, y + 2 * u, homeW, guideH, spec.onHome);
    }

    y += 26 * u + 2 * u;

    core.drawText(spec.sub, p.x, y + 7 * u, 11 * u, C.sub, 'left', false);
    y += 14 * u + 8 * u;

    // 统计格
    const stats = spec.stats || [];
    const statsH = 50 * u;
    core.fillRoundRect(p.x, y, p.w, statsH, 10 * u, C.card);
    core.strokeRoundRect(p.x, y, p.w, statsH, 10 * u, C.border, Math.max(1, env.s));
    const colW = p.w / stats.length;
    for (let i = 0; i < stats.length; i++) {
        const cx = p.x + colW * i + colW / 2;
        core.drawText(stats[i].label, cx, y + 16 * u, 11 * u, C.hint, 'center', false);
        core.drawText('' + stats[i].value, cx, y + 35 * u, 20 * u, C.blue, 'center', true, true);
    }
    y += statsH + 8 * u;

    // 用时
    const timeH = 44 * u;
    core.fillRoundRect(p.x, y, p.w, timeH, 10 * u, C.card);
    core.strokeRoundRect(p.x, y, p.w, timeH, 10 * u, C.border, Math.max(1, env.s));
    core.drawText(spec.timeLabel, p.x + 12 * u, y + 15 * u, 12 * u, C.hint, 'left', false);
    core.drawText(spec.timeText, p.x + p.w - 12 * u, y + 15 * u, 17 * u, C.text, 'right', true);
    core.drawText(spec.costText || '落子后显示时间', p.x + 12 * u, y + 33 * u, 11 * u, C.sub, 'left', false);
    y += timeH + 10 * u;

    // 状态：将军用红条，复盘用多行说明，其余保持原样
    if (spec.check) {
        core.fillRoundRect(p.x, y, p.w, 28 * u, 7 * u, C.red);
        core.drawText(spec.check, p.x + p.w / 2, y + 14 * u, 15 * u, '#ffffff', 'center', true);
        y += 32 * u;
    } else if (detailLines > 0) {
        for (let i = 0; i < detailLines; i++) {
            core.drawText(spec.details[i], p.x + p.w / 2, y + 10 * u + i * 16 * u, 12 * u, C.text, 'center', false);
        }
        y += (10 + detailLines * 16) * u + 4 * u;
    } else {
        const statusW = core.measureText(spec.statusText, 13 * u, false);
        let statusSize = 13 * u;
        if (statusW > p.w) {
            statusSize = Math.max(9 * u, (13 * u * p.w) / statusW);
        }
        core.drawText(spec.statusText, p.x + p.w / 2, y + 10 * u, statusSize, C.text, 'center', false);
        if (spec.thinking) {
            core.drawText('思考中…', p.x + p.w / 2, y + 24 * u, 10 * u, C.blue, 'center', false);
        }
        y += 30 * u;
    }

    // 按钮：单按钮铺满一行，多按钮均分
    const buttons = spec.buttons || [];
    const btnH = 34 * u;
    const gap = 8 * u;
    const btnW = buttons.length > 1 ? (p.w - gap * (buttons.length - 1)) / buttons.length : p.w;

    for (let i = 0; i < buttons.length; i++) {
        const b = buttons[i];
        const bx = p.x + i * (btnW + gap);
        const fill = b.primary ? C.red : b.disabled ? C.disabled : C.card;
        const color = b.primary ? '#ffffff' : b.disabled ? C.disabledText : b.accent || C.text;
        core.fillRoundRect(bx, y, btnW, btnH, 6 * u, fill);
        if (!b.primary) {
            core.strokeRoundRect(bx, y, btnW, btnH, 6 * u, C.border, Math.max(1, env.s));
        }
        core.drawText(b.label, bx + btnW / 2, y + btnH / 2, 13 * u, color, 'center', b.primary);
        core.addHit(bx, y, btnW, btnH, b.onTap);
    }
    y += btnH + 6 * u;

    if (spec.hint) {
        core.drawText(spec.hint, p.x + p.w / 2, y + 6 * u, 10 * u, C.hint, 'center', false);
    }
}

// ---------- 开局弹窗 ----------

function drawSetup(spec) {
    const ctx = env.ctx;
    const s = env.s;
    const W = env.W;
    const H = env.H;

    ctx.fillStyle = C.mask;
    ctx.fillRect(0, 0, W, H);
    core.resetHits();

    const dw = Math.min(W - 32 * s, 320 * s);
    const dh = Math.min(H - 24 * s, 340 * s);
    const dx = Math.round((W - dw) / 2);
    const dy = Math.round((H - dh) / 2);
    const padX = 18 * s;
    const innerW = dw - padX * 2;

    core.fillRoundRect(dx, dy, dw, dh, 10 * s, C.card);
    core.strokeRoundRect(dx, dy, dw, dh, 10 * s, C.border, Math.max(1, s));

    // 右上角关闭按钮：画一个叉，不依赖字体里的特殊字符
    const closeSize = 28 * s;
    const closeX = dx + dw - closeSize - 8 * s;
    const closeY = dy + 8 * s;
    ctx.strokeStyle = C.hint;
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.moveTo(closeX + closeSize * 0.3, closeY + closeSize * 0.3);
    ctx.lineTo(closeX + closeSize * 0.7, closeY + closeSize * 0.7);
    ctx.moveTo(closeX + closeSize * 0.7, closeY + closeSize * 0.3);
    ctx.lineTo(closeX + closeSize * 0.3, closeY + closeSize * 0.7);
    ctx.stroke();
    core.addHit(closeX, closeY, closeSize, closeSize, spec.onClose);

    let y = dy + 16 * s;
    core.drawText(spec.title, dx + dw / 2, y + 10 * s, 18 * s, C.text, 'center', true, true);
    y += 24 * s;
    core.drawText(spec.desc, dx + dw / 2, y + 7 * s, 11 * s, C.sub, 'center', false);
    y += 20 * s;

    core.drawText('难度', dx + padX, y + 7 * s, 12 * s, C.text, 'left', true);
    y += 16 * s;

    const levels = spec.levels;
    const optGap = 6 * s;
    const optW = (innerW - optGap * (levels.length - 1)) / levels.length;
    const optH = 34 * s;
    for (let i = 0; i < levels.length; i++) {
        const ox = dx + padX + i * (optW + optGap);
        const active = spec.level === levels[i].key;
        core.fillRoundRect(ox, y, optW, optH, 8 * s, active ? C.blueSoft : C.cardSoft);
        core.strokeRoundRect(ox, y, optW, optH, 8 * s, active ? C.blue : C.border, Math.max(1, s));
        core.drawText(
            levels[i].name,
            ox + optW / 2,
            y + optH / 2,
            13 * s,
            active ? C.blue : C.text,
            'center',
            true
        );
        core.addHit(ox, y, optW, optH, makeLevelPicker(levels[i].key, spec.onLevel));
    }
    y += optH + 8 * s;

    let current = null;
    for (let i = 0; i < levels.length; i++) {
        if (levels[i].key === spec.level) {
            current = levels[i];
        }
    }
    core.drawText(current ? current.desc : '', dx + padX, y + 7 * s, 11 * s, C.sub, 'left', false);
    y += 18 * s;

    core.drawText(spec.orderLabel || '先后手', dx + padX, y + 7 * s, 12 * s, C.text, 'left', true);
    y += 16 * s;

    const orders = spec.orders;
    const orderW = (innerW - optGap) / orders.length;
    const orderH = 42 * s;
    for (let i = 0; i < orders.length; i++) {
        const ox = dx + padX + i * (orderW + optGap);
        const active = spec.order === orders[i].key;
        core.fillRoundRect(ox, y, orderW, orderH, 8 * s, active ? C.blueSoft : C.cardSoft);
        core.strokeRoundRect(ox, y, orderW, orderH, 8 * s, active ? C.blue : C.border, Math.max(1, s));
        core.drawText(
            orders[i].name,
            ox + orderW / 2,
            y + 15 * s,
            13 * s,
            active ? C.blue : C.text,
            'center',
            true
        );
        core.drawText(orders[i].sub, ox + orderW / 2, y + 31 * s, 10 * s, C.hint, 'center', false);
        core.addHit(ox, y, orderW, orderH, makeLevelPicker(orders[i].key, spec.onOrder));
    }
    y += orderH + 16 * s;

    const btnH = 38 * s;
    core.fillRoundRect(dx + padX, y, innerW, btnH, 6 * s, C.red);
    core.drawText('开始', dx + dw / 2, y + btnH / 2, 15 * s, '#ffffff', 'center', true);
    core.addHit(dx + padX, y, innerW, btnH, spec.onStart);
    y += btnH + 8 * s;

    const guideBtnH = 34 * s;
    core.fillRoundRect(dx + padX, y, innerW, guideBtnH, 6 * s, C.card);
    core.strokeRoundRect(dx + padX, y, innerW, guideBtnH, 6 * s, C.blue, Math.max(1, s));
    core.drawText('查看攻略（技巧图解）', dx + dw / 2, y + guideBtnH / 2, 13 * s, C.blue, 'center', false);
    core.addHit(dx + padX, y, innerW, guideBtnH, spec.onGuide);
}

function makeLevelPicker(key, handler) {
    return function () {
        handler(key);
    };
}

// ---------- 结算弹窗 ----------

function drawResult(spec) {
    const ctx = env.ctx;
    const s = env.s;
    const W = env.W;
    const H = env.H;

    ctx.fillStyle = C.mask;
    ctx.fillRect(0, 0, W, H);
    core.resetHits();

    const dw = Math.min(W - 40 * s, 300 * s);
    const padX = 18 * s;
    const innerW = dw - padX * 2;
    const btnH = 38 * s;
    const hasSecondary = typeof spec.onSecondary === 'function';
    const lines = core.wrapText(spec.content, innerW, 12 * s, false);

    // 高度按内容行数与按钮数自适应，避免两个按钮时挤在一起
    let dh = 22 * s + 30 * s + lines.length * 18 * s + 8 * s + btnH + 16 * s;
    if (hasSecondary) {
        dh += 9 * s + btnH;
    }
    dh = Math.max(dh, 172 * s);
    const dx = Math.round((W - dw) / 2);
    const dy = Math.round((H - dh) / 2);

    core.fillRoundRect(dx, dy, dw, dh, 10 * s, C.card);
    core.strokeRoundRect(dx, dy, dw, dh, 10 * s, C.border, Math.max(1, s));
    // 笺纸左侧朱砂竖条：结算是这一局唯一需要用力的地方
    core.fillRoundRect(dx + 8 * s, dy + 18 * s, 3 * s, 44 * s, 1.5 * s, C.red);

    let y = dy + 22 * s;
    core.drawText(spec.title, dx + dw / 2, y + 10 * s, 20 * s, C.text, 'center', true, true);
    y += 30 * s;

    // 说明可能多行，逐行居中
    for (let i = 0; i < lines.length; i++) {
        core.drawText(lines[i], dx + dw / 2, y + 8 * s, 12 * s, C.sub, 'center', false);
        y += 18 * s;
    }
    y += 8 * s;

    // 主按钮：朱砂实心
    core.fillRoundRect(dx + padX, y, innerW, btnH, 6 * s, C.red);
    core.drawText(spec.buttonText || '确定', dx + dw / 2, y + btnH / 2, 15 * s, '#ffffff', 'center', true);
    core.addHit(dx + padX, y, innerW, btnH, spec.onConfirm);

    // 次要按钮：笺纸底 + 描边，层级低于主按钮
    if (hasSecondary) {
        y += btnH + 9 * s;
        core.fillRoundRect(dx + padX, y, innerW, btnH, 6 * s, C.cardSoft);
        core.strokeRoundRect(dx + padX, y, innerW, btnH, 6 * s, C.border, Math.max(1, s));
        core.drawText(
            spec.secondaryText || '重新开始',
            dx + dw / 2,
            y + btnH / 2,
            14 * s,
            C.text,
            'center',
            true
        );
        core.addHit(dx + padX, y, innerW, btnH, spec.onSecondary);
    }
}

// ---------- 攻略页 ----------

// lesson: { section, title, tag, points[], scene, diagram }
// diagram: { type:'grid', n, stones, marks } 或 { type:'xiangqi', pieces, marks }
// 返回排版结果，测试用它判断是否溢出
function drawGuide(lesson, index, total, handlers) {
    const s = env.s;
    const W = env.W;
    const H = env.H;
    const pad = Math.round(16 * s);
    const u = s;
    const innerW = W - pad * 2;
    const isFirst = index === 0;
    const isLast = index === total - 1;

    // 顶栏：返回 / 标题 / 页码
    const headerH = 40 * u;
    const backW = 64 * u;
    core.fillRoundRect(pad, pad, backW, headerH, 6 * u, C.card);
    core.strokeRoundRect(pad, pad, backW, headerH, 6 * u, C.border, Math.max(1, s));
    core.drawText('返回', pad + backW / 2, pad + headerH / 2, 13 * u, C.text, 'center', false);
    core.addHit(pad, pad, backW, headerH, handlers.onBack);

    core.drawText('攻略图解', W / 2, pad + headerH / 2, 17 * u, C.text, 'center', true);
    core.drawText(index + 1 + ' / ' + total, W - pad, pad + headerH / 2, 12 * u, C.hint, 'right', false);

    let y = pad + headerH + 14 * u;

    core.drawText(lesson.section, pad, y + 7 * u, 11 * u, C.blue, 'left', true);
    y += 18 * u;

    let titleSize = 18 * u;
    const titleW = core.measureText(lesson.title, titleSize, true, true);
    if (titleW > innerW) {
        titleSize = Math.max(13 * u, (titleSize * innerW) / titleW);
    }
    core.drawText(lesson.title, pad, y + 11 * u, titleSize, C.text, 'left', true, true);
    y += 26 * u;

    const tagW = core.measureText(lesson.tag, 11 * u, false) + 16 * u;
    core.fillRoundRect(pad, y, tagW, 20 * u, 10 * u, C.blueSoft);
    core.drawText(lesson.tag, pad + tagW / 2, y + 10 * u, 11 * u, C.blue, 'center', false);
    y += 20 * u + 12 * u;

    // 底部翻页按钮先定位，正文和示意图用剩余空间
    const navH = 40 * u;
    const navY = H - pad - navH;
    const legendH = 18 * u;
    const avail = navY - y - legendH - 12 * u;

    const isXiangqi = lesson.diagram.type === 'xiangqi';
    // 示意图宽高比：网格 1:1，象棋 9:10
    const ratio = isXiangqi ? 10 / 9 : 1;
    const minDiagW = Math.min(innerW, Math.round(150 * u));
    const bulletW = 13 * u;
    const scenePad = 10 * u;
    const pointGap = 6 * u;
    const sceneLabelH = 14 * u;

    // 按给定字号排好「要点列表 + 场景说明」，返回占用高度
    function measureBlock(size) {
        const lh = size * 1.55;
        const rows = [];
        let h = 0;
        for (let i = 0; i < lesson.points.length; i++) {
            const ls = core.wrapText(lesson.points[i], innerW - bulletW, size, false);
            rows.push(ls);
            h += ls.length * lh;
            if (i < lesson.points.length - 1) {
                h += pointGap;
            }
        }
        const sceneLines = lesson.scene
            ? core.wrapText(lesson.scene, innerW - scenePad * 2, size, false)
            : [];
        const sceneH = lesson.scene ? sceneLabelH + sceneLines.length * lh + scenePad * 2 + 8 * u : 0;
        return {
            rows: rows,
            lh: lh,
            sceneLines: sceneLines,
            sceneH: sceneH,
            total: h + sceneH,
        };
    }

    let textSize = 13 * u;
    let block = measureBlock(textSize);
    let diagW = Math.min(innerW, (avail - block.total) / ratio);
    while (diagW < minDiagW && textSize > 9 * u) {
        textSize -= 0.5 * u;
        block = measureBlock(textSize);
        diagW = Math.min(innerW, (avail - block.total) / ratio);
    }
    if (diagW < minDiagW) {
        diagW = minDiagW;
    }
    diagW = Math.round(diagW);
    const diagH = Math.round(diagW * ratio);

    const diagX = Math.round((W - diagW) / 2);
    const diagY = y;
    if (isXiangqi) {
        drawXiangqiBoard(diagX, diagY, diagW / 9, {
            pieces: lesson.diagram.pieces,
            marks: lesson.diagram.marks,
        });
    } else {
        drawGridBoard(diagX, diagY, diagW, lesson.diagram.n, {
            stones: lesson.diagram.stones,
            marks: lesson.diagram.marks,
        });
    }
    y += diagH + 8 * u;

    core.drawText('靛青圈 = 关键位置，数字为手数', W / 2, y + 8 * u, 11 * u, C.hint, 'center', false);
    y += legendH;

    // 要点列表：圆点 + 文字
    let lineCount = 0;
    for (let i = 0; i < block.rows.length; i++) {
        const ls = block.rows[i];
        env.ctx.fillStyle = C.blue;
        env.ctx.beginPath();
        env.ctx.arc(pad + 4 * u, y + block.lh / 2, 2.2 * u, 0, Math.PI * 2);
        env.ctx.fill();
        for (let k = 0; k < ls.length; k++) {
            core.drawText(ls[k], pad + bulletW, y + block.lh / 2, textSize, C.text, 'left', false);
            y += block.lh;
            lineCount++;
        }
        if (i < block.rows.length - 1) {
            y += pointGap;
        }
    }

    // 场景说明：浅底卡片
    if (lesson.scene) {
        y += 8 * u;
        const boxH = block.sceneH - 8 * u;
        core.fillRoundRect(pad, y, innerW, boxH, 8 * u, C.cardSoft);
        core.fillRoundRect(pad, y, 3 * u, boxH, 1.5 * u, C.blue);
        core.drawText('场景', pad + scenePad, y + scenePad + sceneLabelH / 2, 11 * u, C.blue, 'left', true);
        let sy = y + scenePad + sceneLabelH;
        for (let k = 0; k < block.sceneLines.length; k++) {
            core.drawText(block.sceneLines[k], pad + scenePad, sy + block.lh / 2, textSize, C.sub, 'left', false);
            sy += block.lh;
            lineCount++;
        }
        y += boxH;
    }

    const gap = 10 * u;
    const btnW = (innerW - gap) / 2;
    core.fillRoundRect(pad, navY, btnW, navH, 6 * u, isFirst ? C.disabled : C.card);
    core.strokeRoundRect(pad, navY, btnW, navH, 6 * u, C.border, Math.max(1, s));
    core.drawText('上一页', pad + btnW / 2, navY + navH / 2, 13 * u, isFirst ? C.disabledText : C.text, 'center', false);
    core.addHit(pad, navY, btnW, navH, handlers.onPrev);

    const nx = pad + btnW + gap;
    core.fillRoundRect(nx, navY, btnW, navH, 6 * u, C.red);
    core.drawText(isLast ? '完成' : '下一页', nx + btnW / 2, navY + navH / 2, 13 * u, '#ffffff', 'center', true);
    core.addHit(nx, navY, btnW, navH, handlers.onNext);

    return {
        diagram: { x: diagX, y: diagY, w: diagW, h: diagH },
        textBottom: y,
        textSize: textSize,
        lines: lineCount,
        navY: navY,
    };
}

module.exports = {
    SIDE_NEED: SIDE_NEED,
    computeLayout: computeLayout,
    drawGridBoard: drawGridBoard,
    drawXiangqiBoard: drawXiangqiBoard,
    drawSide: drawSide,
    drawSetup: drawSetup,
    drawResult: drawResult,
    drawGuide: drawGuide,
};
