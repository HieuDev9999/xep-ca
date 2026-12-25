/* poster.js: 34 dấu hình học để nhận ra từng người không cần màu, và bản vẽ ảnh PNG của cả tuần. MIT. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./core.js')); else root.XepCaPoster = make(root.XepCaCore);
})(typeof self !== 'undefined' ? self : this, function (Core) {
  'use strict';
  // Mỗi hình nằm trong ô 24 x 24, tô theo luật evenodd.
  const SHAPES = [
    'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20z', // tròn
    'M12 3L22.5 21H1.5z', // tam giác
    'M2 3h20v4H2zM2 10h20v4H2zM2 17h20v4H2z', // sọc ngang
    'M12 2a10 10 0 0 0 0 20z', // nửa tròn trái
    'M12 1L23 12L12 23L1 12z', // thoi
    'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20zM12 7.5a4.5 4.5 0 1 1 0 9a4.5 4.5 0 1 1 0-9z', // vòng
    'M2 2v20h20z', // nửa vuông chéo
    'M9 2h6v7h7v6h-7v7H9v-7H2V9h7z', // cộng
    'M2 2h20a10 10 0 0 1-20 0zM2 12h20a10 10 0 0 1-20 0z', // hai bát
    'M3 2h18L12 12zM12 12l9 10H3z', // đồng hồ cát
    'M3 2h4v20H3zM10 2h4v20h-4zM17 2h4v20h-4z', // sọc dọc
    'M2 22a20 20 0 0 1 20-20v20z', // phần tư
    'M7 2.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 1 0 0-9zM17 12.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 1 0 0-9zM17 2.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 1 0 0-9zM7 12.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 1 0 0-9z', // bốn chấm
    'M2 22V12a10 10 0 0 1 20 0v10h-6V12a4 4 0 0 0-8 0v10z', // cổng vòm
    'M2 9L12 1l10 8v6L12 7L2 15zM2 17l10-8l10 8v6l-10-8L2 23z', // hai mũi
    'M2 2h10v10H2zM12 12h10v10H12z', // bàn cờ
    'M12 12a10 10 0 0 1-10-10h20a10 10 0 0 1-10 10zM2 15h20v3H2zM2 20h20v3H2z' // nửa tròn trên sọc
  ];
  const TILE = 'M0 0h24v24H0z';
  const N = SHAPES.length * 2;
  /** Dấu thứ n: {d, inv}. Nửa sau là hình trắng trên ô đặc. */
  function mark(n) { const i = ((n % N) + N) % N, k = i % SHAPES.length; return { d: SHAPES[k], inv: i >= SHAPES.length }; }

  const PAPER = '#f1f4f7', INK = '#121024';
  const TONE = { sang: { bg: '#ffc629', on: INK }, chieu: { bg: '#ff7452', on: INK }, toi: { bg: '#3a3ea4', on: '#ffffff' }, dem: { bg: '#2a2648', on: '#ffffff' } };
  const FONT = '"Bricolage Grotesque", "Segoe UI", Arial, sans-serif';

  function layout(st) {
    const rows = st.shifts.map((s) => { const most = Math.max(1, ...Core.DAYS.map((_, d) => st.roles.reduce((a, r) => a + s.need[r.id][d], 0))); return { s, h: Math.max(112, 20 + most * 46) }; });
    return { rows, w: 1200, pad: 32, rail: 126, top: 186, h: 186 + rows.reduce((a, r) => a + r.h + 4, 0) + 100 };
  }
  /** Vẽ cả tuần lên ctx. Ảnh gửi nhóm nên không bao giờ có tiền công. */
  function draw(ctx, st, Path) {
    const L = layout(st), W = Core.weekOf(st), names = Core.shortNames(st.staff), codes = Core.roleCodes(st.roles), who = new Map(st.staff.map((p, i) => [p.id, { name: names[i], m: mark(p.mark) }]));
    const col = (L.w - L.pad * 2 - L.rail - 4 * 9) / 7, x0 = L.pad + 4, font = (w, s) => { ctx.font = `${w} ${s}px ${FONT}`; }, box = (c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
    const fit = (t, max) => { if (ctx.measureText(t).width <= max) return t; let s = t; while (s.length > 1 && ctx.measureText(s + '…').width > max) s = s.slice(0, -1); return s + '…'; };
    ctx.textBaseline = 'alphabetic'; box(PAPER, 0, 0, L.w, L.h);
    ctx.fillStyle = INK; ctx.textAlign = 'left'; font(800, 46); ctx.fillText('Lịch tuần ' + Core.weekLabel(st.week), L.pad, 66);
    if (st.shop) { font(600, 24); ctx.textAlign = 'right'; ctx.fillText(fit(st.shop, 380), L.w - L.pad, 62); ctx.textAlign = 'left'; }
    const hy = 92, hh = 94, total = L.rows.reduce((a, r) => a + r.h + 4, 0); box(INK, L.pad, hy, L.w - L.pad * 2, hh + total + 4);
    box(PAPER, x0, hy + 4, L.rail, hh - 4);
    for (let d = 0; d < 7; d++) { const x = x0 + L.rail + 4 + d * (col + 4), wk = d >= 5; if (!wk) box(PAPER, x, hy + 4, col, hh - 4); ctx.fillStyle = wk ? '#ffffff' : INK; font(800, 54); ctx.fillText(Core.DAYS[d], x + 9, hy + 58); font(600, 19); ctx.fillText(Core.dm(Core.addDays(st.week, d)), x + 11, hy + 82); }
    let y = hy + hh + 4;
    L.rows.forEach(({ s, h }) => {
      const t = TONE[Core.partOf(s)]; box(t.bg, x0, y, L.rail, h); ctx.fillStyle = t.on; font(800, 30); ctx.fillText(fit(Core.bareShift(s), L.rail - 18), x0 + 10, y + 38); font(600, 20); ctx.fillText(Core.hhmm(s.start), x0 + 10, y + 68); ctx.fillText(Core.hhmm(s.end), x0 + 10, y + 92);
      for (let d = 0; d < 7; d++) { const x = x0 + L.rail + 4 + d * (col + 4); box(t.bg, x, y, col, h); let cy = y + 10;
        st.roles.forEach((r) => { for (let k = 0; k < s.need[r.id][d]; k++) { const c = W.cells[Core.slotKey(d, s.id, r.id, k)], p = c && who.get(c.s), w = col - 14, code = codes[r.id];
          if (p) { box('#ffffff', x + 7, cy, w, 40); ctx.save(); ctx.translate(x + 12, cy + 8); ctx.fillStyle = INK; if (p.m.inv) { ctx.fillRect(0, 0, 24, 24); ctx.fillStyle = '#ffffff'; ctx.translate(3, 3); ctx.scale(0.75, 0.75); } ctx.fill(new Path(p.m.d), 'evenodd'); ctx.restore();
            ctx.fillStyle = INK; font(600, 13); const cw = ctx.measureText(code).width; ctx.textAlign = 'right'; ctx.fillText(code, x + 7 + w - 6, cy + 26); ctx.textAlign = 'left'; font(700, 21); ctx.fillText(fit(p.name, w - 42 - cw - 8), x + 41, cy + 27); }
          else { ctx.strokeStyle = t.on; ctx.lineWidth = 2.5; ctx.setLineDash([7, 5]); ctx.strokeRect(x + 8.5, cy + 1.5, w - 3, 37); ctx.setLineDash([]); ctx.fillStyle = t.on; font(700, 18); ctx.fillText('Thiếu ' + code, x + 16, cy + 26); }
          cy += 46; } }); }
      y += h + 4; });
    ctx.fillStyle = INK; font(600, 20); ctx.fillText(fit(st.roles.map((r) => codes[r.id] + ' ' + r.name.toLowerCase()).join('     '), L.w - L.pad * 2), L.pad, y + 42); return L;
  }
  return { mark, count: N, SHAPES, TILE, TONE, PAPER, INK, FONT, layout, draw };
});
