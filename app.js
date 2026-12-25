/* app.js: giao diện của Xếp Ca. Mọi chữ người dùng nhập đều đi qua textContent. MIT. */
(function () {
  'use strict';
  const C = window.XepCaCore, P = window.XepCaPoster, M = window.Motion, X = window.XlsxLite;
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const KEY = 'xep-ca:v1', NS = 'http://www.w3.org/2000/svg';
  const phone = window.matchMedia ? window.matchMedia('(max-width: 1023px)') : { matches: false };

  // ---------- Dựng phần tử ----------
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const k in props || {}) { const v = props[k]; if (v == null || v === false) continue;
      if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') for (const p in v) e.style.setProperty(p, v[p]); else if (k in e && ['value', 'checked', 'disabled', 'open', 'selected'].includes(k)) e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
    kids.flat(9).forEach((c) => { if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c))); }); return e;
  }
  function svg(tag, attrs, ...kids) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); kids.forEach((c) => c && e.append(c)); return e; }
  const ICON = {
    left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', pin: 'M9 3h6l-1 7 4 4H6l4-4zM12 14v7', warn: 'M12 4v10M12 18.5v.5', close: 'M6 6l12 12M18 6L6 18', check: 'M5 12.5l4.5 4.5L19 7',
    week: 'M4 5h16v15H4zM4 10h16M9.5 10v10M15 10v10', avail: 'M4 5h16v11H9l-5 4z', staff: 'M8 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20c0-4 2.5-6 6-6s6 2 6 6M17 5.5a3 3 0 0 1 0 5.500M17.500 14.200c2.700.5 4.500 2.500 4.500 5.800', shifts: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.500 2', skip: 'M6 12h12', plus: 'M12 5v14M5 12h14', drag: 'M7 8h10M7 12h10M7 16h10'
  };
  const icon = (n, s) => svg('svg', { viewBox: '0 0 24 24', width: s || 20, height: s || 20, class: 'ico', 'aria-hidden': 'true' }, svg('path', { d: ICON[n] }));
  function markSvg(n, size) {
    const m = P.mark(n), s = svg('svg', { viewBox: '-1 -1 26 26', width: size || 24, height: size || 24, class: 'mark', 'aria-hidden': 'true' });
    if (m.inv) { s.append(svg('path', { d: P.TILE, class: 'tile' }), svg('path', { d: m.d, class: 'hole', transform: 'translate(3 3) scale(.75)', 'fill-rule': 'evenodd' })); } else s.append(svg('path', { d: m.d, class: 'tile', 'fill-rule': 'evenodd' })); return s;
  }

  // ---------- Trạng thái ----------
  const pad = (n) => String(n).padStart(2, '0'), today = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const nextMonday = () => C.addDays(C.mondayOf(today()), 7);
  let state, saveOk = true;
  const ui = { view: 'week', day: 0, pin: null, hover: null, picks: {}, force: {}, sheet: null, holes: [], bad: {}, tot: null };
  const undo = [];
  function load() { try { const t = localStorage.getItem(KEY); if (t) { const r = C.normalize(JSON.parse(t)); if (r.ok) return r.state; } } catch (e) { /* bộ nhớ bị chặn hoặc hỏng: dùng mẫu */ } return C.sample(nextMonday()); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); saveOk = true; } catch (e) { if (saveOk) { saveOk = false; toast('Trình duyệt không cho lưu. Bạn vẫn dùng được, nhớ bấm Dữ liệu rồi Sao lưu trước khi đóng trang.'); } } }
  /** Mọi thay đổi đi qua đây: chụp bản cũ để hoàn tác, làm sạch, lưu, vẽ lại. */
  function commit(change, o) {
    const opt = o || {}, old = JSON.stringify(state), next = JSON.parse(old); change(next); if (!next.weeks[next.week]) next.weeks[next.week] = { avail: {}, cells: {} };
    const r = C.normalize(next); if (!r.ok) { toast(r.error); return false; } state = r.state; undo.push(old); if (undo.length > 40) undo.shift(); save();
    if (opt.render !== false) render(opt); if (opt.toast) toast(opt.toast, { label: 'Hoàn tác', run: () => back(old) }, opt.more); return true;
  }
  function back(old) { const before = chips(); state = C.normalize(JSON.parse(old)).state; const i = undo.lastIndexOf(old); if (i >= 0) undo.length = i; save(); render({ before }); }
  const wk = (s) => s.weeks[s.week] || (s.weeks[s.week] = { avail: {}, cells: {} });
  const newId = (p) => p + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);

  // ---------- Thông báo ----------
  const toastBox = $('#toasts');
  function toast(text, ...acts) {
    const box = toastBox, t = h('div', { class: 'toast' }, h('p', { text })); let timer; const close = () => { clearTimeout(timer); t.remove(); };
    acts.filter(Boolean).forEach((a) => t.append(h('button', { type: 'button', class: 'btn small', text: a.label, onclick: () => { close(); a.run(); } })));
    t.append(h('button', { type: 'button', class: 'x', 'aria-label': 'Đóng thông báo', onclick: close }, icon('close', 18)));
    while (box.children.length > 1) box.firstChild.remove(); (sheet.open ? sheet : document.body).append(box); box.append(t); M.run(t, [{ transform: 'translateY(24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260 }); timer = setTimeout(close, acts.length ? 9000 : 5000);
  }
  async function copyText(text, done) {
    try { await navigator.clipboard.writeText(text); toast(done || 'Đã chép. Mở nhóm chat rồi dán vào.'); } catch (e) {
      const ta = h('textarea', { rows: 10, readonly: true, 'aria-label': 'Nội dung để chép' }); ta.value = text; openSheet('Chép bằng tay', [h('p', { text: 'Trình duyệt không cho chép tự động. Chữ bên dưới đã được chọn sẵn, bạn giữ hoặc bấm Ctrl C để chép.' }), ta]); ta.focus(); ta.select(); }
  }
  function download(name, data, type) { const url = URL.createObjectURL(new Blob([data], { type })), a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); }
  const fileName = (s) => C.fold(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lich';

  // ---------- Khung chung ----------
  const VIEWS = [['week', 'Lịch tuần'], ['avail', 'Lịch rảnh'], ['staff', 'Nhân viên'], ['shifts', 'Ca làm']];
  $('#tabs').append(...VIEWS.map(([id, name]) => h('button', { type: 'button', 'data-view': id, onclick: () => go(id) }, icon(id, 22), h('span', { text: name }))));
  $('#prev-week').append(icon('left', 26)); $('#next-week').append(icon('right', 26));
  function go(view) { if (view === ui.view) return; const dir = VIEWS.findIndex((v) => v[0] === view) > VIEWS.findIndex((v) => v[0] === ui.view) ? 1 : -1; ui.view = view; setPin(null); render(); window.scrollTo(0, 0); M.run($('#v-' + view), phone.matches ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: `translateX(${dir * 28}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300 }); }
  function render(o) {
    const opt = o || {}, act = document.activeElement, fid = act && act !== document.body ? act.getAttribute('data-f') || (act.id ? '#' + act.id : null) : null;
    VIEWS.forEach(([id]) => { $('#v-' + id).hidden = id !== ui.view; }); $$('#tabs button').forEach((b) => { if (b.dataset.view === ui.view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    document.body.dataset.view = ui.view; $('#samplebar').hidden = !state.sample; if (document.activeElement !== $('#shop')) $('#shop').value = state.shop;
    ({ week: renderWeek, avail: renderAvail, staff: renderStaff, shifts: renderShifts })[ui.view](opt);
    if (fid && !document.contains(act)) { const t = fid[0] === '#' ? $(fid) : $$('[data-f]').find((e) => e.getAttribute('data-f') === fid); if (t) t.focus({ preventScroll: true }); }
  }

  // ---------- Lịch tuần ----------
  const who = () => { const n = C.shortNames(state.staff), i = C.initials(state.staff); return new Map(state.staff.map((p, k) => [p.id, { p, name: n[k], ini: i[k] }])); };
  const chips = () => { const m = new Map(); $$('#chart .chip').forEach((e) => { const r = e.getBoundingClientRect(); if (r.width) m.set(e.dataset.key, { s: e.dataset.s, r }); }); return m; };
  const bars = () => new Map($$('#tray .person').map((e) => [e.dataset.s, +e.dataset.fill || 0]));
  const hoursText = (min) => C.hours(min);

  function renderWeek(o) {
    const opt = o || {}, W = C.weekOf(state), people = who(), codes = C.roleCodes(state.roles), wasBars = opt.bars || bars();
    ui.holes = C.explain(state); ui.bad = C.violations(state); ui.tot = C.totals(state); const T = ui.tot, open = T.slots - T.filled, badKeys = Object.keys(ui.bad);
    $('#week-title').textContent = 'Tuần ' + C.weekLabel(state.week);
    const st = $('#status'); st.textContent = !state.staff.length ? 'Chưa có nhân viên nào. Thêm người trước, rồi dán lịch rảnh.' : !T.slots ? 'Chưa ca nào cần người. Vào mục Ca làm để đặt số người.' : (open ? `${T.filled} trên ${T.slots} chỗ đã có người, còn ${open} chỗ trống.` : `Đủ người cả ${T.slots} chỗ.`) + (badKeys.length ? ` ${badKeys.length} chỗ cần xem lại.` : '');
    $('#fill').disabled = !open || !T.filled || !state.staff.length; $('#unplace').disabled = !T.filled; $('#copy-next').disabled = !T.filled; $('#open-send').disabled = !T.filled; $('#solve').disabled = !state.staff.length || !T.slots;

    // Khay người
    const most = Math.max(1, ...T.rows.map((r) => Math.max(r.maxMin, r.min)));
    $('#tray').replaceChildren(...(T.rows.length ? T.rows.map((r) => { const w = people.get(r.id), full = Math.max(r.maxMin, r.min, 1), over = r.min > r.maxMin, low = r.min < r.minMin;
      return h('button', { type: 'button', class: 'person' + (over ? ' over' : ''), 'data-s': r.id, 'data-f': 'person-' + r.id, 'data-fill': r.min / full, 'aria-pressed': String(ui.pin === r.id), 'aria-label': `${r.full}, ${hoursText(r.min)} trên ${hoursText(r.maxMin)} giờ, xem cả tuần` },
        markSvg(w.p.mark, 30), h('span', { class: 'pn', text: w.name }), h('span', { class: 'ph' }, h('b', { text: hoursText(r.min) }), '/' + hoursText(r.maxMin) + ' giờ'),
        h('span', { class: 'bar', style: { width: Math.max(12, full / most * 100) + '%' } }, h('i', { style: { transform: `scaleX(${r.min / full})` } }), r.minMin > 0 && h('em', { class: low ? 'low' : '', style: { left: r.minMin / full * 100 + '%' } }))); })
      : [h('div', { class: 'empty' }, h('p', { text: 'Khay này chưa có ai.' }), h('button', { type: 'button', class: 'btn', text: 'Thêm nhân viên', onclick: () => go('staff') }))]));

    // Bảng lớn
    const now = C.mondayOf(today()) === state.week ? (new Date().getDay() + 6) % 7 : -1, holeAt = new Map(); ui.holes.forEach((x) => x.keys.forEach((k, i) => holeAt.set(k, { x, first: i === 0 }))); const talk = ui.holes.length <= 4;
    const on = (d) => (d === ui.day ? ' on' : ''), chart = $('#chart'), rows = [];
    rows.push(h('div', { class: 'tr', role: 'row' }, h('div', { class: 'corner', role: 'columnheader' }, h('span', { class: 'sr', text: 'Ca' })), C.DAYS.map((n, d) => { const miss = ui.holes.filter((x) => x.d === d).reduce((a, x) => a + x.count, 0); return h('div', { class: 'hd' + (d >= 5 ? ' wk' : '') + on(d), role: 'columnheader', 'data-d': d }, h('span', { class: 'big', text: n }), h('span', { class: 'dt' }, h('span', { class: 'long', text: C.DAYS_LONG[d] + ', ' }), C.dm(C.addDays(state.week, d)), d === now && h('b', { text: 'hôm nay' })), miss > 0 && h('span', { class: 'miss', text: 'thiếu ' + miss })); })));
    state.shifts.forEach((s) => { const part = C.partOf(s), a = s.start / 1440, len = (C.shiftEnd(s) - s.start) / 1440;
      rows.push(h('div', { class: 'tr', role: 'row' }, h('div', { class: 'rail ' + part, role: 'rowheader' }, h('i', { class: 'bg' }), h('span', { class: 'sn', text: C.bareShift(s) }), h('span', { class: 'tm' }, h('span', { text: C.hhmm(s.start) }), h('span', { class: 'to', text: 'đến' }), h('span', { text: C.hhmm(s.end) })), h('span', { class: 'clock', 'aria-hidden': 'true' }, h('i', { style: { left: a * 100 + '%', width: Math.min(len, 1 - a) * 100 + '%' } }), a + len > 1 && h('i', { style: { left: 0, width: (a + len - 1) * 100 + '%' } }))),
        C.DAYS.map((_, d) => { const slots = []; state.roles.forEach((r) => { for (let k = 0; k < s.need[r.id][d]; k++) { const key = C.slotKey(d, s.id, r.id, k), c = W.cells[key], w = c && people.get(c.s), place = `${C.shiftDay(s, d)}, ${r.name.toLowerCase()}`;
          if (w) { const v = ui.bad[key]; slots.push(h('button', { type: 'button', class: 'slot chip' + (v ? ' warn' : '') + (c.lock ? ' lock' : ''), 'data-key': key, 'data-s': c.s, 'data-d': d, 'data-f': 'slot-' + key, title: v ? v.join('\n') : null, 'aria-label': `${place}: ${w.name}${c.lock ? ', đã ghim' : ''}${v ? ', cần xem lại: ' + v.join('; ') : ''}` }, markSvg(w.p.mark, 24), h('span', { class: 'nm', text: w.name }), h('span', { class: 'ini', text: w.ini }), h('span', { class: 'meta' }, (v || c.lock) && h('span', { class: 'marksrow' }, c.lock && h('span', { class: 'pin' }, icon('pin', 15)), v && h('span', { class: 'flag' }, icon('warn', 13))), h('span', { class: 'rc', text: codes[r.id] })))); }
          else { const g = holeAt.get(key), brief = g && g.first && talk && state.staff.length ? g.x.brief : ''; slots.push(h('button', { type: 'button', class: 'slot hole', 'data-key': key, 'data-d': d, 'data-f': 'slot-' + key, 'aria-label': `${place}: còn trống. ${g ? g.x.text : ''} Bấm để chọn người` }, h('b', null, 'Thiếu ', h('span', { class: 'rl', text: r.name.toLowerCase() }), h('span', { class: 'rc', text: codes[r.id] })), brief && h('span', { class: 'why', text: brief.length > 110 ? brief.slice(0, brief.lastIndexOf(' ', 104)) + '…' : brief }))); } } });
          return h('div', { class: 'cell ' + part + on(d), role: 'cell', 'data-d': d }, h('i', { class: 'bg' }), slots); }))); });
    if (!state.shifts.length) rows.push(h('div', { class: 'tr', role: 'row' }, h('div', { class: 'noshift' }, h('p', { text: 'Chưa có ca nào.' }), h('button', { type: 'button', class: 'btn', text: 'Thêm ca làm', onclick: () => go('shifts') }))));
    stopFlight(); chart.replaceChildren(...rows, svg('svg', { class: 'thread', id: 'thread', 'aria-hidden': 'true' }));

    // Điện thoại: thanh ngày và bản thu nhỏ
    $('#days').replaceChildren(...C.DAYS.map((n, d) => { const miss = ui.holes.filter((x) => x.d === d).reduce((a, x) => a + x.count, 0); return h('button', { type: 'button', 'data-f': 'day-' + d, 'aria-pressed': String(d === ui.day), 'aria-label': `${C.DAYS_LONG[d]}${miss ? ', thiếu ' + miss + ' người' : ''}`, onclick: () => setDay(d) }, h('b', { text: n }), h('span', { text: C.dm(C.addDays(state.week, d)) }), miss > 0 && h('i', { text: miss })); }));
    $('#overview').replaceChildren(...C.DAYS.map((n, d) => h('span', { class: 'oh' + (d === ui.day ? ' on' : ''), text: n })), ...state.shifts.flatMap((s) => C.DAYS.map((n, d) => { const list = []; state.roles.forEach((r) => { for (let k = 0; k < s.need[r.id][d]; k++) list.push(W.cells[C.slotKey(d, s.id, r.id, k)]); }); const miss = list.filter((c) => !c).length;
      return h('button', { type: 'button', class: 'oc ' + C.partOf(s) + (d === ui.day ? ' on' : ''), 'data-d': d, 'aria-label': `${C.shiftDay(s, d)}: ${list.length - miss} người${miss ? ', thiếu ' + miss : ''}`, onclick: () => { setDay(d); $('#days').scrollIntoView({ block: 'start', behavior: M.reduced ? 'auto' : 'smooth' }); } }, list.map((c) => c && people.get(c.s) ? h('span', { class: 'om', 'data-s': c.s }, markSvg(people.get(c.s).p.mark, 16)) : h('span', { class: 'om no' }))); })), svg('svg', { class: 'thread', id: 'thread2', 'aria-hidden': 'true' }));

    $('#legend').replaceChildren(...state.roles.map((r) => h('span', null, h('b', { text: codes[r.id] }), r.name.toLowerCase())));
    renderUnder(people); drawFocus(false); renderPersonBar();
    // Chuyển động
    if (opt.deal) deal(wasBars, opt.load); else if (opt.before) settle(opt.before, wasBars, opt.from);
  }

  function renderUnder(people) {
    const T = ui.tot, badKeys = Object.keys(ui.bad), slotName = (key) => { const [d, s, r] = key.split('|'); return C.shiftDay(state.shifts.find((x) => x.id === s), +d) + ', ' + state.roles.find((x) => x.id === r).name.toLowerCase(); };
    if (!state.staff.length) { $('#under').replaceChildren(); return; }
    const list = (li) => li.length <= 7 ? h('ul', { class: 'reasons' }, li) : [h('ul', { class: 'reasons' }, li.slice(0, 5)), h('details', null, h('summary', { text: `Xem ${li.length - 5} chỗ nữa` }), h('ul', { class: 'reasons' }, li.slice(5)))];
    const left = h('section', { class: 'block', 'aria-labelledby': 'hole-h' }, h('h2', { class: 'h2', id: 'hole-h', text: ui.holes.length ? 'Chỗ trống và lý do' : 'Chỗ trống' }),
      ui.holes.length > 0 && T.needMin > T.canMin && h('p', { class: 'cap', text: `Cả tuần cần ${hoursText(T.needMin)} giờ công, mà mọi người cộng lại chỉ làm được nhiều nhất ${hoursText(T.canMin)} giờ. Cần thêm người, thêm giờ hoặc bớt chỗ.` }),
      ui.holes.length ? list(ui.holes.map((x) => { const s = state.shifts.find((y) => y.id === x.shift); return h('li', { class: C.partOf(s) }, h('button', { type: 'button', class: 'reason', 'data-hole': x.key, onclick: () => openSlot(x.key) }, h('b', { text: `${x.where} thiếu ${x.count} ${x.roleName}` }), h('span', { text: x.why.charAt(0).toUpperCase() + x.why.slice(1) + '.' }), x.fix && h('em', { text: x.fix }))); }))
        : h('p', { class: 'fine' }, icon('check', 22), 'Không còn chỗ nào trống.'),
      badKeys.length > 0 && [h('h2', { class: 'h2', text: 'Cần xem lại' }), list(badKeys.map((k) => h('li', { class: 'warn' }, h('button', { type: 'button', class: 'reason', onclick: () => openSlot(k) }, h('b', { text: slotName(k) }), h('span', { text: ui.bad[k].join('. ') + '.' })))))]);
    const right = h('section', { class: 'block', 'aria-labelledby': 'pay-h' }, h('h2', { class: 'h2', id: 'pay-h', text: 'Giờ làm và tiền công' }), h('p', { class: 'hint', text: 'Tiền công là ước tính, không phải bảng lương. Chưa tính phụ cấp đêm, lễ, tăng ca.' }),
      h('table', { class: 'pay' }, h('thead', null, h('tr', null, ['Người', 'Ca', 'Giờ', 'Tối, cuối tuần', 'Ước tính'].map((t, i) => h('th', { scope: 'col', class: i ? 'n' : '', text: t })))), h('tbody', null, T.rows.map((r) => h('tr', null, h('th', { scope: 'row' }, markSvg(people.get(r.id).p.mark, 18), h('span', { text: r.name })), h('td', { class: 'n', text: r.shifts }), h('td', { class: 'n', text: hoursText(r.min) }), h('td', { class: 'n', text: r.hard }), h('td', { class: 'n', text: r.wage ? C.money(r.pay) : 'chưa có lương giờ' })))),
        h('tfoot', null, h('tr', null, h('th', { scope: 'row', text: 'Cả quán' }), h('td', { class: 'n', text: T.rows.reduce((a, r) => a + r.shifts, 0) }), h('td', { class: 'n', text: hoursText(T.min) }), h('td'), h('td', { class: 'n', text: C.money(T.pay) })))));
    $('#under').replaceChildren(left, right);
  }

  function setDay(d) { if (d === ui.day || d < 0 || d > 6) return; const dir = d > ui.day ? 1 : -1; ui.day = d; $$('#chart [data-d]').forEach((e) => { if (e.classList.contains('cell') || e.classList.contains('hd')) e.classList.toggle('on', +e.dataset.d === d); }); $$('#days button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === d))); $$('#overview .oh').forEach((e, i) => e.classList.toggle('on', i === d)); $$('#overview .oc').forEach((e) => e.classList.toggle('on', +e.dataset.d === d));
    if (phone.matches) { M.stagger($$('#chart .on > .slot, #chart .hd.on > *'), [{ transform: `translateX(${dir * 44}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, each: 18 }); drawFocus(false); } }

  // ---------- Chuyển động của thẻ ----------
  let flights = [];
  const stopFlight = () => { flights.forEach((a) => a.cancel()); flights = []; };
  const seen = (r) => r.width && r.bottom > -200 && r.top < (window.innerHeight || 900) + 200;
  function growBars(was, ms) { $$('#tray .person').forEach((e) => { const from = was.get(e.dataset.s) || 0, to = +e.dataset.fill; if (Math.abs(from - to) > 0.001) flights.push(M.run($('.bar i', e), [{ transform: `scaleX(${from})` }, { transform: `scaleX(${to})` }], { duration: ms || 700, easing: M.ease.out })); }); }
  const homeOf = (id) => { const p = $$('#tray .person').find((e) => e.dataset.s === id), m = p && $('.mark', p), r = m && m.getBoundingClientRect(); if (r && r.width && seen(r)) return r; const b = $('#solve').getBoundingClientRect(); return b.width ? { left: b.left + b.width / 2 - 15, top: b.top + b.height / 2 - 15, width: 30, height: 30 } : null; };
  function fly(e, from, o) { const b = e.getBoundingClientRect(); if (!from || !seen(b)) return; const dx = from.left - b.left, dy = from.top - b.top, lift = Math.min(60, Math.hypot(dx, dy) * 0.12);
    flights.push(M.run(e, [{ transform: `translate(${dx}px,${dy}px) scale(.8)`, offset: 0 }, { transform: `translate(${dx * 0.42}px,${dy * 0.42 - lift}px) scale(1.04)`, offset: 0.5 }, { transform: 'none', offset: 1 }], Object.assign({ duration: 440, easing: M.ease.spring }, o))); }
  /** Khoảnh khắc chính: thẻ bay từ khay vào bảng theo từng ngày. Tổng dưới 900 ms dù có 80 thẻ. */
  function deal(wasBars, loading) {
    if (M.reduced) return; const nth = {}, all = $$('#chart .chip');
    if (loading) { $$('#chart .bg').forEach((e) => { const cell = e.parentElement; flights.push(M.run(e, [{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 360, delay: (cell.dataset.d ? +cell.dataset.d + 1 : 0) * 30 })); }); flights.push(...M.stagger($$('#chart .big'), [{ transform: 'translateY(38%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, each: 35 })); }
    const homes = new Map(); all.forEach((e) => { if (!homes.has(e.dataset.s)) homes.set(e.dataset.s, homeOf(e.dataset.s)); });
    all.forEach((e) => { if (!loading && e.classList.contains('lock')) return; const d = +e.dataset.d, i = nth[d] = (nth[d] || 0) + 1; fly(e, homes.get(e.dataset.s), { delay: (loading ? 60 : 0) + (phone.matches ? 0 : d * 52) + Math.min(i, 9) * 9 }); });
    if (!loading) $$('#tray .person .mark').forEach((e, i) => flights.push(M.run(e, [{ transform: 'scale(1)' }, { transform: 'scale(.72)', offset: 0.3 }, { transform: 'scale(1)' }], { duration: 420, delay: Math.min(i, 20) * 12 })));
    growBars(loading ? new Map() : wasBars, 800);
    if (phone.matches) $$('#overview .om').forEach((e) => flights.push(M.run(e, [{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: 300, easing: M.ease.spring, delay: 120 + +e.parentElement.dataset.d * 70 })));
    $$('#chart .hole').forEach((e) => { flights.push(M.run(e, [{ transform: 'scale(1)' }, { transform: 'scale(1.07)' }, { transform: 'scale(1)' }], { duration: 420, delay: 860, easing: 'ease-in-out', fill: 'none' })); const w = $('.why', e); if (w) flights.push(M.run(w, [{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: 900 })); });
  }
  /** Sửa tay: thẻ đi từ chỗ cũ tới chỗ mới, thẻ mới đi từ khay, thẻ bị gỡ bay về khay. */
  function settle(before, wasBars, from) {
    if (M.reduced) return; const now = $$('#chart .chip'), left = new Map(before); now.forEach((e) => { const b = left.get(e.dataset.key); if (b && b.s === e.dataset.s) left.delete(e.dataset.key); });
    now.forEach((e) => { const b = before.get(e.dataset.key); if (b && b.s === e.dataset.s) { const r = e.getBoundingClientRect(); if (r.width && Math.abs(r.left - b.r.left) + Math.abs(r.top - b.r.top) > 1 && Math.abs(r.top - b.r.top) < 400) flights.push(M.run(e, [{ transform: `translate(${b.r.left - r.left}px,${b.r.top - r.top}px)` }, { transform: 'none' }], { duration: 320, easing: M.ease.soft })); return; }
      let src = from && from.s === e.dataset.s ? from.r : null; if (!src) for (const [k, v] of left) if (v.s === e.dataset.s) { src = v.r; left.delete(k); break; } fly(e, src || homeOf(e.dataset.s), { delay: 0 }); });
    if (left.size <= 90) for (const [, v] of left) { if (from && from.s === v.s) continue; const home = homeOf(v.s), p = state.staff.find((x) => x.id === v.s); if (!home || !p || !seen(v.r)) continue; const g = h('div', { class: 'ghost', style: { left: v.r.left + 'px', top: v.r.top + 'px' } }, markSvg(p.mark, 24)); $('#fly').append(g); const a = M.run(g, [{ transform: 'none', opacity: 1 }, { transform: `translate(${home.left - v.r.left}px,${home.top - v.r.top}px) scale(.8)`, opacity: 0.2 }], { duration: 420, easing: M.ease.inOut, fill: 'both' }); a.finished.then(() => g.remove(), () => g.remove()); }
    growBars(wasBars, 420);
  }

  // ---------- Một người, cả tuần ----------
  function setPin(id) { ui.pin = id; ui.hover = null; $$('#tray .person').forEach((e) => e.setAttribute('aria-pressed', String(e.dataset.s === id))); drawFocus(true); renderPersonBar(true); }
  function drawFocus(animate) {
    const id = ui.hover || ui.pin, root = $('#board'); root.classList.toggle('focus', !!id);
    $$('#board [data-s]').forEach((e) => e.classList.toggle('lift', !!id && e.dataset.s === id));
    [['#thread', '#chart', '#chart .chip.lift'], ['#thread2', '#overview', '#overview .om.lift']].forEach(([t, box, sel]) => { const s = $(t); if (!s) return; s.replaceChildren(); if (!id) return; const b = $(box).getBoundingClientRect(); if (!b.width) return; s.setAttribute('viewBox', `0 0 ${b.width} ${b.height}`);
      const pts = $$(sel).map((e) => { const r = e.getBoundingClientRect(), host = e.closest('[data-d]'); return { d: host ? +host.dataset.d : 0, y: r.top, x: r.left + r.width / 2 - b.left, yy: r.top + r.height / 2 - b.top, w: r.width }; }).filter((p) => p.w).sort((a, z) => a.d - z.d || a.y - z.y); if (pts.length < 2) return;
      const d = pts.map((p, i) => (i ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.yy.toFixed(1)).join(''); ['under', 'line'].forEach((c) => { const p = svg('path', { d, class: c, pathLength: 1 }); s.append(p); if (animate) M.run(p, [{ strokeDasharray: '1 1', strokeDashoffset: 1 }, { strokeDasharray: '1 1', strokeDashoffset: 0 }], { duration: 520, easing: M.ease.inOut, fill: 'none' }); }); });
    if (animate && id) $$('#chart .chip.lift').forEach((e) => M.run(e, [{ transform: 'none' }, { transform: 'translateY(-3px) scale(1.04)' }], { duration: 220 }));
  }
  function renderPersonBar(animate) {
    const bar = $('#personbar'), p = ui.pin && ui.view === 'week' && state.staff.find((x) => x.id === ui.pin); bar.hidden = !p; document.body.classList.toggle('has-pbar', !!p); if (!p) { bar.replaceChildren(); return; }
    const list = C.personShifts(state, p.id), r = ui.tot.rows.find((x) => x.id === p.id), w = who().get(p.id);
    bar.replaceChildren(markSvg(p.mark, 40), h('div', { class: 'pb' }, h('strong', { text: p.name }), h('p', { text: list.length ? `${list.length} ca, ${hoursText(r.min)} giờ: ` + list.map((x) => C.bareShift(x.shift).toLowerCase() + ' ' + C.DAYS[x.d]).join(', ') : 'Tuần này chưa có ca nào.' })),
      h('div', { class: 'pbacts' }, h('button', { type: 'button', class: 'btn small', id: 'pb-copy', text: 'Chép tin nhắn', onclick: () => copyText(C.personText(state, p.id), `Đã chép lịch của ${w.name}.`) }), h('button', { type: 'button', class: 'btn small', id: 'pb-ics', disabled: !list.length, text: 'Tải lịch .ics', onclick: () => saveIcs(p) }), h('button', { type: 'button', class: 'btn small', text: 'Sửa', onclick: () => openPerson(p.id) })), h('button', { type: 'button', class: 'x', 'aria-label': 'Thôi xem người này', onclick: () => setPin(null) }, icon('close', 22)));
    if (animate && phone.matches) $('#overwrap').scrollIntoView({ block: 'center', behavior: M.reduced ? 'auto' : 'smooth' });
    if (animate) M.run(bar, [{ transform: 'translateY(30px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260 });
  }
  const saveIcs = (p) => { download(`lich-${fileName(p.name)}-${state.week}.ics`, C.ics(state, p.id), 'text/calendar;charset=utf-8'); toast(`Đã tải lịch của ${p.name}. Gửi file này cho bạn ấy, mở trên điện thoại là thêm được vào lịch.`); };

  // ---------- Bảng trượt ----------
  const sheet = $('#sheet');
  function openSheet(title, body, o) {
    const opt = o || {}, was = sheet.open; ui.sheet = opt.kind || null; sheet.className = 'sheet' + (opt.wide ? ' wide' : '');
    document.body.append(toastBox); // hộp thông báo có thể đang nằm trong bảng trượt, đừng để nó bị xóa theo
    sheet.replaceChildren(h('header', null, h('h2', { id: 'sheet-title', tabindex: -1, text: title }), h('button', { type: 'button', class: 'x', 'aria-label': 'Đóng', onclick: closeSheet }, icon('close', 24))), h('div', { class: 'sheetbody' }, body));
    if (!was) { if (sheet.showModal) sheet.showModal(); else sheet.setAttribute('open', ''); M.run(sheet, phone.matches ? [{ transform: 'translateY(100%)' }, { transform: 'none' }] : [{ transform: 'translateX(60px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340 }); $('#sheet-title').focus({ preventScroll: true }); }
    if (toastBox.children.length) sheet.append(toastBox);
  }
  function closeSheet() { document.body.append(toastBox); if (sheet.open) { if (sheet.close) sheet.close(); else sheet.removeAttribute('open'); } ui.sheet = null; }
  sheet.addEventListener('close', () => { document.body.append(toastBox); ui.sheet = null; });
  sheet.addEventListener('click', (e) => { if (e.target === sheet) { const r = sheet.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeSheet(); } });

  function parts(key) { const [d, s, r, k] = key.split('|'); return { d: +d, s: state.shifts.find((x) => x.id === s), r: state.roles.find((x) => x.id === r), k: +k }; }
  /** Đặt một người vào một chỗ. Đặt tay thì ghim luôn để lần xếp sau không đổi. */
  function place(key, id, o) {
    const opt = o || {}, t = parts(key), w = who().get(id); if (!t.s || !w) return; const why = C.tryPut(state, key, id, opt.fromKey), before = opt.before || chips(), swap = opt.fromKey && C.weekOf(state).cells[key];
    commit((s) => { const c = wk(s).cells; if (opt.fromKey) { if (swap) c[opt.fromKey] = { s: swap.s, lock: true }; else delete c[opt.fromKey]; } c[key] = { s: id, lock: true }; }, { before, from: opt.from, toast: `Đã xếp ${w.name} vào ${C.lowShift(t.s)} ${C.DAYS[t.d]} và ghim lại.` + (why.length ? ` Lưu ý: ${why.join('; ')}.` : '') });
  }
  function openSlot(key) {
    const t = parts(key); if (!t.s || !t.r) return; const c = C.weekOf(state).cells[key], people = who(), w = c && people.get(c.s), R = C.replacements(state, key), ok = R.list.filter((x) => x.ok), no = R.list.filter((x) => !x.ok), hole = ui.holes.find((x) => x.keys.includes(key)) || C.explain(state).find((x) => x.keys.includes(key)), v = C.violations(state)[key];
    const place1 = (id) => { closeSheet(); place(key, id); }, row = (x) => h('li', null, h('button', { type: 'button', class: 'cand' + (x.ok ? '' : ' no'), 'data-cand': x.id, onclick: () => place1(x.id) }, markSvg(people.get(x.id).p.mark, 30), h('span', null, h('b', { text: x.name }), h('small', { text: x.ok ? `đang ${hoursText(x.before)} giờ, nhận thêm thành ${hoursText(x.after)} giờ${x.low ? ', chưa đủ giờ tối thiểu' : ''}` : x.why.slice(0, 2).join(', ') })), h('i', { text: x.ok ? 'Xếp vào' : 'Vẫn xếp' })));
    const body = [h('p', { class: 'when ' + C.partOf(t.s), text: `${C.DAYS_LONG[t.d]} ${C.dm(C.addDays(state.week, t.d))}, ${C.span(t.s)}` })];
    if (w) {
      body.push(h('div', { class: 'cur' }, markSvg(w.p.mark, 48), h('div', null, h('strong', { text: w.p.name }), h('p', { text: `${hoursText(C.totals(state).rows.find((x) => x.id === c.s).min)} giờ trong tuần${c.lock ? ', đã ghim ở đây' : ''}` }))));
      if (v) body.push(h('div', { class: 'warnbox', role: 'note' }, icon('warn', 22), h('p', { text: v.join('. ') + '.' })));
      body.push(h('div', { class: 'row wrap' }, h('button', { type: 'button', class: 'btn', id: 's-lock', text: c.lock ? 'Bỏ ghim' : 'Ghim lại', onclick: () => { commit((s) => { wk(s).cells[key].lock = !c.lock; }); openSlot(key); } }), h('button', { type: 'button', class: 'btn', id: 's-out', text: 'Gỡ khỏi ca', onclick: () => { const before = chips(); closeSheet(); commit((s) => { delete wk(s).cells[key]; }, { before, toast: `Đã gỡ ${w.name} khỏi ${C.lowShift(t.s)} ${C.DAYS[t.d]}.` }); } }),
        h('button', { type: 'button', class: 'btn', id: 's-sick', text: `${w.name} xin nghỉ ca này`, onclick: () => { const before = chips(); commit((s) => { const W = wk(s), a = W.avail[c.s] || (W.avail[c.s] = { days: C.DAYS.map(() => s.shifts.map((x) => x.id)), said: '' }); a.days[t.d] = a.days[t.d].filter((x) => x !== t.s.id); delete W.cells[key]; }, { before, toast: `Đã ghi ${w.name} nghỉ ${C.lowShift(t.s)} ${C.DAYS[t.d]}.` }); openSlot(key); } })));
      body.push(h('h3', { text: 'Ai thay được?' }));
    } else { if (hole) body.push(h('p', { class: 'lead', text: hole.why.charAt(0).toUpperCase() + hole.why.slice(1) + '.' }), hole.fix && h('p', { class: 'fixline', text: hole.fix })); body.push(h('h3', { text: 'Ai nhận được?' })); }
    body.push(ok.length ? h('ul', { class: 'cands' }, ok.map(row)) : h('p', { class: 'hint', text: state.staff.length ? 'Không ai nhận được mà không vướng gì.' : 'Chưa có nhân viên nào.' }));
    if (R.swaps.length) body.push(h('h3', { text: 'Đổi vòng' }), h('ul', { class: 'cands' }, R.swaps.map((x) => h('li', null, h('button', { type: 'button', class: 'cand', 'data-swap': x.p, onclick: () => { const before = chips(); closeSheet(); commit((s) => { const cs = wk(s).cells; cs[key] = { s: x.p, lock: true }; cs[x.key] = { s: x.q, lock: true }; }, { before, toast: 'Đã đổi vòng: ' + x.text + '.' }); } }, markSvg(people.get(x.p).p.mark, 30), h('span', null, h('b', { text: x.text })), h('i', { text: 'Đổi' }))))));
    if (no.length) body.push(h('details', { open: !ok.length && !R.swaps.length }, h('summary', { text: `${no.length} người đang vướng` }), h('ul', { class: 'cands' }, no.map(row))));
    if (!w && state.staff.length) body.push(h('button', { type: 'button', class: 'btn', id: 's-ask', text: 'Chép tin hỏi nhóm', onclick: () => copyText(`${C.shiftDay(t.s, t.d)} ${C.dm(C.addDays(state.week, t.d))} (${C.span(t.s)}) đang thiếu ${t.r.name.toLowerCase()}. Bạn nào nhận được thì nhắn lại nhé.`) }));
    openSheet(`${C.shiftDay(t.s, t.d)}, ${t.r.name.toLowerCase()}`, body, { kind: 'slot' });
  }

  // ---------- Kéo thả bằng chuột, bấm để chọn trên điện thoại ----------
  let drag = null, noClick = false;
  $('#board').addEventListener('pointerdown', (e) => { if (e.button || e.pointerType === 'touch' || !e.target.closest) return; const el = e.target.closest('.chip, .person'); if (!el) return; drag = { el, s: el.dataset.s, key: el.dataset.key || null, x: e.clientX, y: e.clientY, live: false }; });
  window.addEventListener('pointermove', (e) => { if (!drag) return; if (!drag.live) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return; startDrag(); if (!drag) return; } if (e.preventDefault) e.preventDefault(); drag.ghost.style.transform = `translate(${e.clientX + 8}px,${e.clientY + 8}px)`; drag.px = e.clientX; drag.py = e.clientY;
    const under = document.elementFromPoint ? document.elementFromPoint(e.clientX, e.clientY) : null, slot = under && under.closest ? under.closest('.slot') : null, key = slot && slot.dataset.key !== drag.key ? slot.dataset.key : null; if (key !== drag.over) { $$('.slot.target').forEach((x) => x.classList.remove('target')); drag.over = key; if (key) slot.classList.add('target'); const why = key ? drag.fit[key] : null; drag.note.textContent = !key ? '' : why.length ? why[0] : 'Xếp vào đây được'; drag.note.className = 'dragnote' + (!key ? '' : why.length ? ' bad' : ' good'); } });
  function startDrag() { const p = state.staff.find((x) => x.id === drag.s); if (!p) { drag = null; return; } drag.live = true; drag.over = null; drag.before = chips(); drag.fit = C.fitMap(state, drag.s, drag.key); drag.note = h('span', { class: 'dragnote' }); drag.ghost = h('div', { class: 'dragghost' }, h('span', { class: 'dragchip' }, markSvg(p.mark, 26), who().get(p.id).name), drag.note); $('#fly').append(drag.ghost); document.body.classList.add('dragging'); drag.el.classList.add('from'); ui.hover = null; drawFocus(false); $$('#chart .slot').forEach((s) => s.classList.add(drag.fit[s.dataset.key] && !drag.fit[s.dataset.key].length ? 'can' : 'cannot')); }
  function endDrag(drop) { if (!drag) return; const d = drag; drag = null; if (!d.live) return; noClick = true; setTimeout(() => { noClick = false; }, 0); document.body.classList.remove('dragging'); d.ghost.remove(); d.el.classList.remove('from'); $$('#chart .slot').forEach((s) => s.classList.remove('can', 'cannot', 'target')); if (drop && d.over) { if (d.key) d.before.delete(d.key); place(d.over, d.s, { fromKey: d.key, before: d.before, from: { s: d.s, r: { left: d.px + 8, top: d.py + 8 } } }); } else drawFocus(false); }
  window.addEventListener('pointerup', () => endDrag(true)); window.addEventListener('pointercancel', () => endDrag(false)); window.addEventListener('blur', () => endDrag(false));
  $('#board').addEventListener('dragstart', (e) => e.preventDefault());
  $('#board').addEventListener('click', (e) => { if (noClick) return; const slot = e.target.closest('.slot'), p = e.target.closest('.person'); if (slot) openSlot(slot.dataset.key); else if (p) setPin(ui.pin === p.dataset.s ? null : p.dataset.s); });
  let hoverT = 0; const hover = (id) => { clearTimeout(hoverT); hoverT = setTimeout(() => { if (drag || ui.hover === id) return; ui.hover = id; drawFocus(!!id); }, id ? 110 : 60); };
  $('#board').addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse') return; const el = e.target.closest('[data-s]'); hover(el ? el.dataset.s : null); }); $('#board').addEventListener('pointerleave', () => hover(null));
  // Vuốt ngang để đổi ngày
  let touch = null; $('#wall').addEventListener('touchstart', (e) => { touch = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
  $('#wall').addEventListener('touchend', (e) => { if (!touch || !phone.matches) return; const t = e.changedTouches[0], dx = t.clientX - touch.x, dy = t.clientY - touch.y; touch = null; if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.6) setDay(ui.day + (dx < 0 ? 1 : -1)); }, { passive: true });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (drag) endDrag(false); else if (!sheet.open && ui.pin) setPin(null); } if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName) && undo.length) { e.preventDefault(); back(undo[undo.length - 1]); toast('Đã hoàn tác.'); } });
  let rs; window.addEventListener('resize', () => { clearTimeout(rs); rs = setTimeout(() => drawFocus(false), 120); });

  // ---------- Nút của lịch tuần ----------
  function solve(keep) {
    setPin(null); const wasBars = bars(), before = chips(), r = C.solve(state, { keep }), had = Object.keys(C.weekOf(state).cells).length, old = JSON.stringify(state);
    commit((s) => { wk(s).cells = r.cells; }, keep === 'all' ? { before, bars: wasBars } : { deal: true, bars: wasBars });
    const got = Object.keys(r.cells).length; if (keep === 'all') { const add = got - had; toast(add ? `Đã lấp thêm ${add} chỗ, những người đã xếp giữ nguyên.` : 'Không lấp thêm được chỗ nào nếu giữ nguyên lịch hiện tại. Bấm Xếp ca để xếp lại cả tuần.', add && { label: 'Hoàn tác', run: () => back(old) }); }
    else { const all = Object.keys(r.cells).length, miss = ui.holes.slice(0, 2).map((x) => `${x.where.charAt(0).toLowerCase() + x.where.slice(1)} thiếu ${x.count} ${x.roleName}`).join(', '); toast(`Đã xếp ${all} trên ${all + r.holes} chỗ.` + (r.holes ? ` Còn ${miss}${ui.holes.length > 2 ? ' và vài chỗ khác' : ''}.` + (r.proven ? ' Đã thử hết cách, với lịch rảnh này không thể kín hơn.' : '') : ''), { label: 'Hoàn tác', run: () => back(old) }); }
    if (r.holes && phone.matches && !ui.holes.some((x) => x.d === ui.day)) setDay(ui.holes[0].d);
  }
  $('#solve').addEventListener('click', () => solve('locked')); $('#fill').addEventListener('click', () => solve('all'));
  $('#unplace').addEventListener('click', () => { const before = chips(), n = Object.values(C.weekOf(state).cells).filter((c) => c.lock).length, all = n === Object.keys(C.weekOf(state).cells).length; commit((s) => { const c = wk(s).cells; for (const k in c) if (all || !c[k].lock) delete c[k]; }, { before, toast: all || !n ? 'Đã gỡ hết người khỏi tuần này.' : `Đã gỡ người khỏi tuần này, giữ lại ${n} chỗ đã ghim.` }); });
  function slide(dir) { M.run($('#wall'), [{ transform: `translateX(${dir * 70}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380 }); }
  const moveWeek = (n) => { setPin(null); state.week = C.addDays(state.week, n * 7); save(); render(); slide(n); };
  $('#prev-week').addEventListener('click', () => moveWeek(-1)); $('#next-week').addEventListener('click', () => moveWeek(1));
  $('#copy-next').addEventListener('click', () => { const old = JSON.stringify(state); setPin(null); commit((s) => { Object.assign(s, C.copyNext(s)); }, { toast: `Đã chép sang tuần ${C.weekLabel(C.addDays(state.week, 7))}. Lịch rảnh tuần mới chưa có, nhớ hỏi lại.` }); if (old) slide(1); });
  $('#shop').addEventListener('change', (e) => { const v = e.target.value; commit((s) => { s.shop = v; }, { render: false }); });
  $('#start-real').addEventListener('click', () => { closeSheet(); setPin(null); commit((s) => { const e = C.emptyState(nextMonday()); Object.keys(s).forEach((k) => delete s[k]); Object.assign(s, e); }, { render: false }); const old = undo[undo.length - 1]; ui.view = 'staff'; ui.picks = {}; ui.force = {}; $('#chat').value = ''; render(); toast('Đã xóa dữ liệu mẫu. Bắt đầu bằng tên nhân viên nhé.', { label: 'Hoàn tác', run: () => { ui.view = 'week'; back(old); } }); $('#quick-in').focus(); });

  // ---------- Gửi lịch ----------
  function openSend() {
    const people = who(), T = C.totals(state), open = T.slots - T.filled, W = C.weekOf(state); const cv = h('canvas', { class: 'pic', role: 'img', 'aria-label': 'Ảnh lịch tuần ' + C.weekLabel(state.week) }), err = h('p', { class: 'err', role: 'alert' }), pay = h('input', { type: 'checkbox', id: 'with-pay' });
    const blob = () => new Promise((ok) => { if (!cv.toBlob || !cv.dataset.ok) ok(null); else cv.toBlob(ok, 'image/png'); });
    const noPic = 'Trình duyệt này không vẽ được ảnh. Dùng nút "Chép dạng chữ" bên dưới, hoặc mở bằng Chrome, Safari bản mới.';
    openSheet('Gửi lịch', [
      h('section', { class: 'sendpic' }, cv, h('div', { class: 'row wrap' }, h('button', { type: 'button', class: 'btn solid', id: 'png', text: 'Tải ảnh cho nhóm', onclick: async () => { const b = await blob(); if (!b) { err.textContent = noPic; return; } download(`lich-tuan-${state.week}.png`, b, 'image/png'); } }),
        navigator.canShare && h('button', { type: 'button', class: 'btn', text: 'Chia sẻ ảnh', onclick: async () => { const b = await blob(), f = b && new File([b], `lich-tuan-${state.week}.png`, { type: 'image/png' }); if (!f || !navigator.canShare({ files: [f] })) { err.textContent = 'Máy này chưa chia sẻ ảnh thẳng được. Bấm Tải ảnh rồi gửi vào nhóm.'; return; } try { await navigator.share({ files: [f] }); } catch (e) { /* người dùng đóng bảng chia sẻ */ } } }),
        h('button', { type: 'button', class: 'btn', id: 'week-text', text: 'Chép dạng chữ', onclick: () => copyText(C.weekText(state)) }), h('button', { type: 'button', class: 'btn', id: 'xlsx', text: 'Tải Excel', onclick: () => download(`lich-tuan-${state.week}.xlsx`, X.writeXlsx(C.sheetRows(state), 'Tuần ' + C.weekLabel(state.week).replace(/\//g, '.')), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') })), err,
        h('p', { class: 'hint', text: (open ? `Còn ${open} chỗ trống, trong ảnh sẽ ghi rõ là thiếu. ` : '') + 'Ảnh không có tiền công. File Excel thì có.' })),
      h('h3', { text: 'Nhắn riêng từng người' }), h('label', { class: 'check' }, pay, h('span', { text: 'Kèm tiền công ước tính trong tin nhắn' })),
      h('ul', { class: 'sendlist' }, state.staff.map((p) => { const r = T.rows.find((x) => x.id === p.id); return h('li', null, markSvg(p.mark, 28), h('span', null, h('b', { text: people.get(p.id).name }), h('small', { text: r.shifts ? `${r.shifts} ca, ${hoursText(r.min)} giờ` : 'không có ca' })), h('button', { type: 'button', class: 'btn small', 'data-copy': p.id, text: 'Chép tin', onclick: () => copyText(C.personText(state, p.id, { pay: pay.checked }), `Đã chép tin cho ${people.get(p.id).name}.`) }), h('button', { type: 'button', class: 'btn small', 'data-ics': p.id, disabled: !r.shifts, text: '.ics', 'aria-label': 'Tải lịch .ics của ' + p.name, onclick: () => saveIcs(p) })); }))
    ], { wide: true, kind: 'send' });
    const paint = () => { let ctx = null; try { ctx = cv.getContext && cv.getContext('2d'); } catch (e) { ctx = null; } if (!ctx || !window.Path2D) { cv.hidden = true; err.textContent = noPic; return; } const L = P.layout(state); cv.width = L.w * 2; cv.height = L.h * 2; ctx.setTransform(2, 0, 0, 2, 0, 0); P.draw(ctx, state, window.Path2D); cv.dataset.ok = '1'; };
    paint(); if (document.fonts && document.fonts.load && cv.dataset.ok) Promise.all(['800 40px', '700 20px', '600 20px'].map((f) => document.fonts.load(f + ' "Bricolage Grotesque"', 'Lịch tuần đến ơưăâêô'))).then(() => { if (sheet.contains(cv)) paint(); }, () => {});
    return W;
  }
  $('#open-send').addEventListener('click', openSend);

  // ---------- Sao lưu ----------
  function openData(msg) {
    openSheet('Dữ liệu', [h('p', { text: 'Mọi thứ nằm trong trình duyệt của máy này, không gửi đi đâu. Xóa dữ liệu trình duyệt là mất, nên thỉnh thoảng hãy sao lưu.' }), msg && h('p', { class: 'err', role: 'alert', id: 'restore-err', text: msg }),
      h('div', { class: 'stack' }, h('button', { type: 'button', class: 'btn solid', id: 'backup', text: 'Sao lưu ra file', onclick: () => { download(`xep-ca-sao-luu-${today()}.json`, JSON.stringify(state, null, 1), 'application/json'); toast('Đã tải file sao lưu. Cất ở nơi bạn tìm lại được.'); } }), h('button', { type: 'button', class: 'btn', id: 'do-restore', text: 'Khôi phục từ file', onclick: () => $('#restore').click() }), h('button', { type: 'button', class: 'btn', id: 'wipe', text: 'Xóa hết, làm lại từ đầu', onclick: () => $('#start-real').click() }), h('button', { type: 'button', class: 'btn', id: 'to-sample', text: 'Xem lại dữ liệu mẫu', onclick: () => { closeSheet(); setPin(null); ui.view = 'week'; commit((s) => { const e = C.sample(nextMonday()); Object.keys(s).forEach((k) => delete s[k]); Object.assign(s, e); }, { deal: true, toast: 'Đã mở dữ liệu mẫu, dữ liệu trước đó đã được thay.' }); } }))], { kind: 'data' });
  }
  $('#open-data').addEventListener('click', () => openData());
  $('#restore').addEventListener('change', async (e) => { const f = e.target.files && e.target.files[0]; if (!f) return; let raw = null; try { if (f.size > 8e6) { openData('File quá lớn (trên 8 MB), không phải bản sao lưu của Xếp Ca.'); return; } raw = JSON.parse(await f.text()); } catch (x) { openData('Không đọc được file này. Hãy chọn đúng file .json đã tải bằng nút Sao lưu.'); return; } finally { try { e.target.value = ''; } catch (x) { /* bỏ qua */ } } restore(raw); });
  function restore(raw) { const r = C.normalize(raw); if (!r.ok) { openData(r.error); return; } closeSheet(); setPin(null); ui.view = 'week'; commit((s) => { Object.keys(s).forEach((k) => delete s[k]); Object.assign(s, r.state); }, { deal: true, toast: `Đã khôi phục: ${r.state.staff.length} nhân viên, ${r.state.shifts.length} ca.` }); }

  // ---------- Lịch rảnh ----------
  function readChat() { const text = $('#chat').value, pick = {}, force = {}; text.normalize('NFC').split(/\r?\n/).forEach((l, i) => { const k = l.trim(); if (ui.picks[k]) pick[i] = ui.picks[k]; if (ui.force[k]) force[i] = true; }); return C.parseChat(text, state, { pick, force }); }
  const mini = (days) => h('span', { class: 'mini', 'aria-hidden': 'true', style: { 'grid-template-columns': 'repeat(7, 1fr)' } }, state.shifts.flatMap((s) => C.DAYS.map((_, d) => h('i', { class: days[d].includes(s.id) ? C.partOf(s) : '' }))));
  const LV = { ok: ['check', 'Hiểu rõ'], check: ['warn', 'Xem lại'], bad: ['close', 'Chưa dùng được'], skip: ['skip', 'Bỏ qua'] };
  function renderRead() {
    const box = $('#read'); if (!$('#chat').value.trim()) { box.replaceChildren(h('div', { class: 'readempty' }, h('p', { class: 'lead', text: 'Tin nhắn được đọc ra sao sẽ hiện ở đây, từng dòng một.' }), h('ul', { class: 'say' }, ['Lan: T2 sáng, T4 tối, CN cả ngày', 'Minh bận thứ 3', 'Hà rảnh t2-t6 chiều', 'Tú: từ 17h các ngày thường, cuối tuần off'].map((t) => h('li', { text: t }))), h('p', { class: 'hint', text: 'Viết tắt, không dấu, kèm giờ gửi của Zalo đều đọc được.' }))); return; }
    if (!state.staff.length) { box.replaceChildren(h('p', { class: 'lead', text: 'Chưa có nhân viên nào nên chưa biết ai với ai.' }), h('button', { type: 'button', class: 'btn', text: 'Thêm nhân viên trước', onclick: () => go('staff') })); return; }
    const r = readChat(), people = who(), n = r.people.length, c = r.count;
    box.replaceChildren(h('div', { class: 'readhead' }, h('p', { class: 'lead', text: n ? `Đọc được lịch của ${n} người.` + (c.bad ? ` ${c.bad} dòng chưa dùng được.` : '') + (c.check ? ` ${c.check} dòng nên xem lại.` : '') : 'Chưa đọc được lịch của ai.' }), h('button', { type: 'button', class: 'btn solid', id: 'use-chat', disabled: !n, text: n ? `Dùng lịch của ${n} người` : 'Chưa có gì để dùng', onclick: useChat })),
      h('ol', { class: 'lines' }, r.lines.map((l) => { const [ic, tag] = LV[l.level], person = l.staffId && r.people.find((p) => p.staffId === l.staffId), last = person && person.lines[person.lines.length - 1] === l.no, key = l.raw;
        return h('li', { class: 'line ' + l.level, 'data-level': l.level }, h('span', { class: 'lv' }, icon(ic, 18), h('span', { text: tag })), h('div', { class: 'lt' }, h('q', { text: l.raw }), l.level !== 'skip' && (l.who || l.text) && h('p', { class: 'means' }, l.staffId && people.get(l.staffId) && markSvg(people.get(l.staffId).p.mark, 20), h('b', { text: l.who || 'Chưa rõ ai' }), l.text ? ': ' + l.text.charAt(0).toLowerCase() + l.text.slice(1) : ''), person && last && person.lines.length > 1 && h('p', { class: 'merge', text: `Gộp ${person.lines.length} dòng: ${person.text.charAt(0).toLowerCase() + person.text.slice(1)}` }), l.notes.length > 0 && h('p', { class: 'note', text: l.notes.map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join('. ') + '.' }),
          l.level === 'bad' && h('div', { class: 'row wrap' }, !l.staffId && h('label', { class: 'pick' }, h('span', { text: 'Đây là' }), h('select', { 'data-pick': l.no, onchange: (e) => { if (e.target.value) { ui.picks[key] = e.target.value; renderRead(); } } }, h('option', { value: '', text: 'chọn người' }), (l.choices.length ? state.staff.filter((p) => l.choices.includes(p.id)) : state.staff).map((p) => h('option', { value: p.id, text: p.name })))), l.unknown && h('button', { type: 'button', class: 'btn small', 'data-add': l.no, text: `Thêm "${l.unknown}" vào nhân viên`, onclick: () => { addPeople([l.unknown]); renderRead(); } }), l.canForce && h('button', { type: 'button', class: 'btn small', text: 'Vẫn dùng cách hiểu này', onclick: () => { ui.force[key] = true; renderRead(); } })), (l.level === 'check' && (ui.picks[key] || ui.force[key])) && null), person && last && mini(person.days)); })));
  }
  function useChat() { const r = readChat(); if (!r.people.length) return; $('#chat').value = ''; ui.picks = {}; ui.force = {}; commit((s) => { const a = wk(s).avail; r.people.forEach((p) => { a[p.staffId] = { days: p.days, said: p.said }; }); }, { toast: `Đã ghi lịch rảnh của ${r.people.length} người.`, more: { label: 'Xếp ca luôn', run: () => { go('week'); solve('locked'); } } }); const ids = new Set(r.people.map((p) => p.staffId)); M.stagger($$('#matrix .avrow').filter((e) => ids.has(e.dataset.p)), [{ transform: 'translateX(-18px)', opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 320, each: 30 }); $('#matrix').scrollIntoView({ block: 'start', behavior: M.reduced ? 'auto' : 'smooth' }); }
  function renderAvail() {
    const W = C.weekOf(state), people = who(), sent = state.staff.filter((p) => W.avail[p.id]).length; $('#avail-sub').textContent = `Tuần ${C.weekLabel(state.week)}. ${state.staff.length ? `${sent} trên ${state.staff.length} người đã gửi.` : 'Chưa có nhân viên nào.'}`;
    renderRead();
    $('#matrix').replaceChildren(...(state.staff.length ? [h('div', { class: 'avhead', 'aria-hidden': 'true' }, h('span'), C.DAYS.map((d, i) => h('b', { class: i >= 5 ? 'wk' : '', text: d }))), ...state.staff.map((p) => { const a = W.avail[p.id];
      return h('div', { class: 'avrow', 'data-p': p.id }, h('div', { class: 'avwho' }, markSvg(p.mark, 28), h('div', null, h('b', { text: people.get(p.id).name }), h('small', { text: a ? C.describe(a.days, state.shifts) : state.rules.silent === 'skip' ? 'Chưa gửi, không xếp' : 'Chưa gửi, coi như rảnh' })), a && h('button', { type: 'button', class: 'x', 'aria-label': `Xóa lịch rảnh của ${p.name}`, title: 'Xóa, coi như chưa gửi', onclick: () => commit((s) => { delete wk(s).avail[p.id]; }, { toast: `Đã xóa lịch rảnh của ${people.get(p.id).name}.` }) }, icon('close', 18))),
        C.DAYS.map((n, d) => h('div', { class: 'avday' + (p.off.includes(d) ? ' off' : '') }, h('span', { class: 'avd', 'aria-hidden': 'true', text: n }), state.shifts.map((s) => { const free = p.off.includes(d) ? false : a ? a.days[d].includes(s.id) : state.rules.silent !== 'skip'; return h('button', { type: 'button', class: 'av ' + C.partOf(s) + (a ? '' : ' guess'), 'data-f': `av-${p.id}-${d}-${s.id}`, disabled: p.off.includes(d), 'aria-pressed': String(free), 'aria-label': `${p.name}, ${C.shiftDay(s, d)}: ${p.off.includes(d) ? 'nghỉ cố định' : free ? 'rảnh' : 'bận'}`, title: C.shiftDay(s, d), onclick: () => toggleAv(p.id, d, s.id) }, [...C.bareShift(s).toUpperCase()][0]); })))); })] : [h('div', { class: 'empty' }, h('p', { text: 'Thêm nhân viên trước rồi quay lại đây.' }), h('button', { type: 'button', class: 'btn', text: 'Thêm nhân viên', onclick: () => go('staff') }))]));
  }
  function toggleAv(id, d, sid) { const y = window.scrollY; commit((s) => { const A = wk(s).avail, all = s.shifts.map((x) => x.id), a = A[id] || (A[id] = { days: C.DAYS.map(() => (s.rules.silent === 'skip' ? [] : all.slice())), said: '' }), l = a.days[d]; a.days[d] = l.includes(sid) ? l.filter((x) => x !== sid) : all.filter((x) => x === sid || l.includes(x)); }); if (y) window.scrollTo(0, y); }
  let chatT; $('#chat').addEventListener('input', () => { clearTimeout(chatT); const big = $('#chat').value.length > 4000; if (big) chatT = setTimeout(renderRead, 200); else renderRead(); });
  $('#chat-sample').addEventListener('click', () => { const n = C.shortNames(state.staff); $('#chat').value = state.sample ? C.SAMPLE_CHAT + '\nHà: chắc CN em nghỉ được không chị?\nQuỳnh bận thứ 3' : (n.length ? n : ['Lan', 'Minh', 'Hà']).slice(0, 5).map((x, i) => x + [': T2 sáng, T4 tối, CN cả ngày', ' bận thứ 3', ' rảnh t2-t6 chiều', ' off cuối tuần', ': cả tuần trừ tối T5'][i]).join('\n'); renderRead(); M.stagger($$('#read .line'), [{ transform: 'translateY(14px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, each: 28 }); });
  $('#chat-clear').addEventListener('click', () => { const old = $('#chat').value; if (!old) return; $('#chat').value = ''; renderRead(); toast('Đã xóa ô tin nhắn.', { label: 'Hoàn tác', run: () => { $('#chat').value = old; renderRead(); } }); });

  // ---------- Nhân viên ----------
  function addPeople(names) { const room = C.LIMIT.staff - state.staff.length, list = names.map((n) => C.clean(n)).filter(Boolean).slice(0, room); if (!list.length) return 0; commit((s) => { const used = new Set(s.staff.map((p) => p.mark % P.count)); list.forEach((name) => { let m = 0; while (used.has(m) && m < P.count - 1) m++; used.add(m); s.staff.push({ id: newId('p'), name, roles: s.roles.map((r) => r.id), wage: 25000, minH: 0, maxH: 30, off: [], minor: false, mark: m }); }); }, { toast: `Đã thêm ${list.length} người. Bấm vào từng người để chỉnh việc biết làm và số giờ.` }); return list.length; }
  $('#quick').addEventListener('submit', (e) => { e.preventDefault(); const f = $('#quick-in'), names = f.value.split(/[,;\n\t]+/).map((x) => C.clean(x)).filter(Boolean), err = $('#quick-err'); err.textContent = ''; if (!names.length) { err.textContent = 'Gõ ít nhất một tên, ví dụ: Lan, Minh, Hà.'; f.focus(); return; } if (state.staff.length + names.length > C.LIMIT.staff) { err.textContent = `Danh sách tối đa ${C.LIMIT.staff} người, bạn đang có ${state.staff.length}.`; return; } f.value = ''; const n = addPeople(names); M.stagger($$('#people .prow').slice(-n), [{ transform: 'translateY(16px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300 }); f.focus(); });
  $('#quick-in').addEventListener('paste', (e) => { const t = e.clipboardData && e.clipboardData.getData('text'); if (t && /\n/.test(t.trim())) { e.preventDefault(); e.target.value = t.trim().split(/\r?\n/).join(', '); } });
  function renderStaff() {
    const n = state.staff.length; $('#staff-sub').textContent = n ? `${n} người. Bấm vào một người để sửa.` : 'Chưa có ai. Gõ tên cách nhau bằng dấu phẩy.';
    $('#people').replaceChildren(...(n ? [h('div', { class: 'phead', 'aria-hidden': 'true' }, ['Người', 'Việc biết làm', 'Lương giờ', 'Giờ mỗi tuần', 'Nghỉ cố định'].map((t) => h('span', { text: t })))] : [h('div', { class: 'blank' }, h('div', { class: 'blankmarks', 'aria-hidden': 'true' }, [0, 1, 2, 3, 4, 5, 6, 7].map((m) => markSvg(m, 64))), h('p', { class: 'lead', text: 'Mỗi người có một dấu riêng để nhận ra ngay trên bảng.' }), h('p', { class: 'hint', text: 'Thêm tên xong, chỉnh số người mỗi ca trong mục Ca làm, dán lịch rảnh từ nhóm chat, rồi bấm Xếp ca.' }))]), ...state.staff.map((p) => h('button', { type: 'button', class: 'prow', 'data-p': p.id, 'data-f': 'prow-' + p.id, onclick: () => openPerson(p.id) }, h('span', { class: 'c1' }, markSvg(p.mark, 34), h('b', { text: p.name }), p.minor && h('small', { text: 'dưới 18' })), h('span', { class: 'c2', text: p.roles.map((r) => state.roles.find((x) => x.id === r).name).join(', ') || 'Chưa chọn việc nào' }), h('span', { class: 'c3', text: p.wage ? C.money(p.wage) : 'chưa có' }), h('span', { class: 'c4', text: `${p.minH} đến ${p.maxH} giờ` }), h('span', { class: 'c5', text: p.off.length ? p.off.map((d) => C.DAYS[d]).join(', ') : 'Không' }))), n && !state.sample ? h('div', { class: 'row wrap next' }, h('button', { type: 'button', class: 'btn', text: 'Chỉnh ca làm', onclick: () => go('shifts') }), h('button', { type: 'button', class: 'btn solid', id: 'to-avail', text: 'Dán lịch rảnh', onclick: () => { go('avail'); $('#chat').focus(); } })) : '');
  }
  const digits = (v) => String(v).replace(/[^\d]/g, '').slice(0, 8);
  function openPerson(id) {
    const p = state.staff.find((x) => x.id === id); if (!p) return; const set = (fn) => { commit((s) => fn(s.staff.find((x) => x.id === id), s)); openPerson(id); }, same = state.staff.some((x) => x !== p && C.fold(x.name) === C.fold(p.name));
    const num = (label, key, val, hint) => h('label', { class: 'field' }, h('span', { text: label }), h('input', { 'data-f': 'pf-' + key, inputmode: 'numeric', value: val, onchange: (e) => { const v = +digits(e.target.value) || 0; set((x) => { x[key] = v; if (key === 'minH' && x.maxH < v) x.maxH = v; if (key === 'maxH' && x.minH > v) x.minH = v; }); } }), hint && h('small', { text: hint }));
    const act = document.activeElement, keep = act && act.getAttribute('data-f'), top = $('.sheetbody') && ui.sheet === 'person-' + id ? $('.sheetbody').scrollTop : 0;
    openSheet(p.name, [
      h('label', { class: 'field' }, h('span', { text: 'Tên gọi' }), h('input', { 'data-f': 'pf-name', maxlength: 60, value: p.name, onchange: (e) => { const v = C.clean(e.target.value); if (v) set((x) => { x.name = v; }); else { e.target.value = p.name; toast('Tên không được để trống, đã giữ tên cũ.'); } } }), same && h('small', { class: 'err', text: 'Trùng tên với người khác. Thêm họ hoặc biệt danh để khỏi nhầm.' })),
      h('fieldset', null, h('legend', { text: 'Việc biết làm' }), h('div', { class: 'toggles' }, state.roles.map((r) => h('button', { type: 'button', class: 'tg', 'data-f': 'pr-' + r.id, 'aria-pressed': String(p.roles.includes(r.id)), text: r.name, onclick: () => set((x) => { x.roles = x.roles.includes(r.id) ? x.roles.filter((y) => y !== r.id) : x.roles.concat(r.id); }) }))), !p.roles.length && h('small', { class: 'err', text: 'Chưa chọn việc nào thì sẽ không được xếp ca.' })),
      h('div', { class: 'two' }, num('Ít nhất mỗi tuần (giờ)', 'minH', p.minH), num('Nhiều nhất mỗi tuần (giờ)', 'maxH', p.maxH)), num('Lương một giờ (đồng)', 'wage', p.wage.toLocaleString('vi-VN'), 'Chỉ dùng để ước tính, không hiện trong ảnh gửi nhóm.'),
      h('fieldset', null, h('legend', { text: 'Nghỉ cố định' }), h('div', { class: 'toggles seven' }, C.DAYS.map((n, d) => h('button', { type: 'button', class: 'tg', 'data-f': 'po-' + d, 'aria-pressed': String(p.off.includes(d)), text: n, onclick: () => set((x) => { x.off = x.off.includes(d) ? x.off.filter((y) => y !== d) : x.off.concat(d); }) })))),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', 'data-f': 'pf-minor', checked: p.minor, onchange: (e) => { const v = e.target.checked; set((x) => { x.minor = v; }); } }), h('span', null, 'Dưới 18 tuổi', h('small', { text: 'Không xếp ca chạm vào giờ đêm, từ 22 giờ đến 6 giờ.' }))),
      h('fieldset', null, h('legend', { text: 'Dấu riêng trên bảng' }), h('div', { class: 'marks' }, Array.from({ length: P.count }, (_, m) => { const other = state.staff.find((x) => x !== p && x.mark % P.count === m); return h('button', { type: 'button', class: 'mk', 'data-f': 'pm-' + m, 'aria-pressed': String(p.mark % P.count === m), 'aria-label': `Dấu số ${m + 1}${other ? ', đang là của ' + other.name : ''}`, disabled: !!other, onclick: () => set((x) => { x.mark = m; }) }, markSvg(m, 28)); }))),
      h('div', { class: 'row wrap end' }, h('button', { type: 'button', class: 'btn', id: 'del-person', text: 'Xóa người này', onclick: () => { closeSheet(); setPin(null); commit((s) => { s.staff = s.staff.filter((x) => x.id !== id); }, { toast: `Đã xóa ${p.name} và các ca của người này.` }); } }), h('button', { type: 'button', class: 'btn solid', text: 'Xong', onclick: closeSheet }))
    ], { kind: 'person-' + id }); $('.sheetbody').scrollTop = top; if (keep) { const t = $$('#sheet [data-f]').find((e) => e.getAttribute('data-f') === keep); if (t) t.focus({ preventScroll: true }); }
  }

  // ---------- Ca làm ----------
  function renderShifts() {
    const sum = (s) => C.DAYS.map((_, d) => state.roles.reduce((a, r) => a + s.need[r.id][d], 0));
    $('#shifts').replaceChildren(...state.shifts.map((s) => { const set = (fn, o) => commit((x) => fn(x.shifts.find((y) => y.id === s.id), x), o), tot = sum(s), total = tot.reduce((a, b) => a + b, 0), time = (k, label) => h('label', { class: 'field' }, h('span', { text: label }), h('input', { type: 'time', 'data-f': `st-${s.id}-${k}`, value: C.hhmm(s[k]), onchange: (e) => { const v = C.parseTime(e.target.value); if (v == null) { e.target.value = C.hhmm(s[k]); toast('Giờ chưa đúng, đã giữ giờ cũ.'); return; } set((x) => { x[k] = v; }); } }));
      return h('section', { class: 'shift', 'aria-label': 'Ca ' + C.bareShift(s) }, h('div', { class: 'shead ' + C.partOf(s) }, h('label', { class: 'field sname' }, h('span', { text: 'Tên ca' }), h('input', { 'data-f': 'sn-' + s.id, maxlength: 60, value: s.name, onchange: (e) => { const v = C.clean(e.target.value); if (v) set((x) => { x.name = v; }); else e.target.value = s.name; } })), h('div', { class: 'two' }, time('start', 'Bắt đầu'), time('end', 'Kết thúc')), h('p', { class: 'dur', text: `Dài ${C.hours(C.shiftEnd(s) - s.start)} giờ${s.end <= s.start ? ', qua nửa đêm' : ''}. Cần ${total} lượt người mỗi tuần.` })),
        h('div', { class: 'need' }, h('div', { class: 'nrow nhead', 'aria-hidden': 'true' }, h('span'), C.DAYS.map((d, i) => h('b', { class: i >= 5 ? 'wk' : '', text: d }))), state.roles.map((r) => h('div', { class: 'nrow' }, h('span', { class: 'nname', text: r.name }), C.DAYS.map((d, i) => h('input', { inputmode: 'numeric', 'data-f': `n-${s.id}-${r.id}-${i}`, class: s.need[r.id][i] ? '' : 'zero', maxlength: 1, 'aria-label': `${C.bareShift(s)} ${d}, số ${r.name.toLowerCase()}`, value: s.need[r.id][i], onfocus: (e) => e.target.select(), onchange: (e) => { const v = Math.min(C.LIMIT.need, +digits(e.target.value) || 0); set((x) => { x.need[r.id][i] = v; }); } }))))),
        h('div', { class: 'row wrap sfoot' }, h('button', { type: 'button', class: 'btn small', text: 'Lấy số của T2 cho cả tuần', onclick: () => set((x) => { state.roles.forEach((r) => { x.need[r.id] = C.DAYS.map(() => x.need[r.id][0]); }); }, { toast: 'Đã lấy số người của T2 cho cả 7 ngày.' }) }), h('button', { type: 'button', class: 'btn small', 'data-del-shift': s.id, text: 'Xóa ca này', onclick: () => commit((x) => { x.shifts = x.shifts.filter((y) => y.id !== s.id); }, { toast: `Đã xóa ca ${C.bareShift(s)}.` }) }))); }),
      state.shifts.length < C.LIMIT.shifts && h('button', { type: 'button', class: 'btn addshift', id: 'add-shift', onclick: () => commit((s) => { const last = s.shifts[s.shifts.length - 1], a = last ? last.end : 420; s.shifts.push({ id: newId('s'), name: 'Ca ' + (s.shifts.length + 1), start: a, end: (a + 300) % 1440, need: Object.fromEntries(s.roles.map((r, i) => [r.id, C.DAYS.map(() => (i ? 0 : 1))])) }); }, { toast: 'Đã thêm một ca. Đặt tên, giờ và số người cho ca này.' }) }, icon('plus', 22), 'Thêm ca'));
    $('#roles').replaceChildren(h('ul', { class: 'rolelist' }, state.roles.map((r, i) => h('li', null, h('input', { 'data-f': 'rn-' + r.id, maxlength: 60, 'aria-label': 'Tên việc ' + (i + 1), value: r.name, onchange: (e) => { const v = C.clean(e.target.value); if (v) commit((s) => { s.roles[i].name = v; }); else e.target.value = r.name; } }), h('span', { class: 'code', text: C.roleCodes(state.roles)[r.id] }), h('button', { type: 'button', class: 'x', 'aria-label': 'Xóa việc ' + r.name, disabled: state.roles.length < 2, onclick: () => commit((s) => { s.roles.splice(i, 1); }, { toast: `Đã xóa việc ${r.name.toLowerCase()}.` }) }, icon('close', 20))))), state.roles.length < C.LIMIT.roles && h('button', { type: 'button', class: 'btn', id: 'add-role', text: 'Thêm việc', onclick: () => { const id = newId('r'); commit((s) => { s.roles.push({ id, name: 'Việc mới' }); s.shifts.forEach((x) => { x.need[id] = [0, 0, 0, 0, 0, 0, 0]; }); }); const f = $$('[data-f]').find((e) => e.getAttribute('data-f') === 'rn-' + id); if (f) { f.focus(); f.select(); } } }));
    const pick = (key, label, opts, hint) => h('label', { class: 'field' }, h('span', { text: label }), h('select', { 'data-f': 'rule-' + key, onchange: (e) => { const v = e.target.value; commit((s) => { s.rules[key] = /^\d+$/.test(v) ? +v : v; }); } }, opts.map(([v, t]) => h('option', { value: v, text: t, selected: String(state.rules[key]) === String(v) }))), hint && h('small', { text: hint }));
    $('#rules').replaceChildren(h('div', { class: 'rules' }, pick('rest', 'Nghỉ giữa ca hôm trước và ca hôm sau', [0, 6, 8, 9, 10, 11, 12, 14].concat([0, 6, 8, 9, 10, 11, 12, 14].includes(state.rules.rest) ? [] : [state.rules.rest]).map((v) => [v, v ? 'Ít nhất ' + v + ' giờ' : 'Không cần']), 'Tránh đóng cửa tối nay rồi mở cửa sáng mai.'), pick('perDay', 'Mỗi người mỗi ngày', [[1, 'Nhiều nhất 1 ca'], [2, 'Nhiều nhất 2 ca'], [3, 'Nhiều nhất 3 ca']]), pick('consec', 'Làm liền nhiều nhất', [1, 2, 3, 4, 5, 6, 7].map((v) => [v, v + ' ngày']), 'Có tính cả cuối tuần trước nếu tuần đó đã xếp ở đây.'), pick('silent', 'Người chưa gửi lịch rảnh', [['free', 'Coi như rảnh cả tuần'], ['skip', 'Chưa xếp ca nào']])));
  }

  // ---------- Bắt đầu ----------
  state = load(); { const e = C.explain(state); ui.day = C.mondayOf(today()) === state.week ? (new Date().getDay() + 6) % 7 : e.length ? e[0].d : 0; }
  render({ deal: true, load: true });
  window.XepCaApp = { get state() { return JSON.parse(JSON.stringify(state)); }, restore, go, openSlot, place, setDay, setPin };
})();
