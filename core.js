/* core.js: toàn bộ phần tính toán của Xếp Ca, không đụng tới giao diện. MIT.
   Chạy được trong trình duyệt (window.XepCaCore) và Node (require). */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(); else root.XepCaCore = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DAY = 1440, NIGHT_FROM = 22 * 60, NIGHT_TO = 6 * 60;
  const DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  const DAYS_LONG = ['Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy', 'Chủ nhật'];
  const PARTS = { sang: 'sáng', chieu: 'chiều', toi: 'tối', dem: 'đêm' };
  const LIMIT = { staff: 60, shifts: 8, roles: 8, need: 9, name: 60, weeks: 60, text: 60000, lines: 400 };

  // ---------- Chữ, số, ngày ----------
  const fold = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').normalize('NFC');
  const clean = (s, n) => String(s == null ? '' : s).normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n || LIMIT.name);
  const pad = (n) => String(n).padStart(2, '0');
  const money = (n) => Math.round(n).toLocaleString('vi-VN') + ' đ';
  const hhmm = (m) => { const x = ((m % DAY) + DAY) % DAY; return pad(Math.floor(x / 60)) + ':' + pad(x % 60); };
  const hours = (min) => (Math.round(min / 6) / 10).toLocaleString('vi-VN');
  function parseTime(s) {
    const m = /^\s*(\d{1,2})\s*(?:[:hg.]\s*(\d{1,2})?)?\s*$/i.exec(String(s));
    if (!m) return null; const h = +m[1], p = +(m[2] || 0);
    return h > 24 || p > 59 || (h === 24 && p) ? null : (h * 60 + p) % DAY;
  }
  const toUTC = (iso) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(iso || ''); if (!m) return null; const t = Date.UTC(+m[1], +m[2] - 1, +m[3]), d = new Date(t); return d.getUTCMonth() === +m[2] - 1 ? t : null; };
  const toISO = (t) => new Date(t).toISOString().slice(0, 10);
  const addDays = (iso, n) => toISO(toUTC(iso) + n * 864e5);
  /** Thứ hai của tuần chứa ngày iso. */
  const mondayOf = (iso) => { const t = toUTC(iso), d = (new Date(t).getUTCDay() + 6) % 7; return toISO(t - d * 864e5); };
  const dm = (iso) => { const p = iso.split('-'); return +p[2] + '/' + +p[1]; };
  const weekLabel = (week) => dm(week) + ' đến ' + dm(addDays(week, 6));
  const listVi = (a) => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' và ' + a[a.length - 1];

  // ---------- Ca và người ----------
  const shiftEnd = (s) => s.end > s.start ? s.end : s.end + DAY;
  const partOf = (s) => { const h = s.start / 60; return h >= 4 && h < 11 ? 'sang' : h >= 11 && h < 17 ? 'chieu' : h >= 17 && h < 21 ? 'toi' : 'dem'; };
  /** Có chạm giờ đêm 22h đến 6h không. */
  function touchesNight(s) { const a = s.start, b = shiftEnd(s); return a < NIGHT_TO || b > NIGHT_FROM; }
  const bareShift = (s) => clean(s.name).replace(/^ca\s+/i, '') || 'ca';
  /** "Tối T7" */
  const shiftDay = (s, d) => { const n = bareShift(s); return n.charAt(0).toUpperCase() + n.slice(1) + ' ' + DAYS[d]; };
  const lowShift = (s) => 'ca ' + bareShift(s).toLowerCase();

  /** Tên gọi ngắn, không trùng nhau. */
  function shortNames(staff) {
    const words = staff.map((p) => p.name.split(' ')), out = [];
    const pick = (w, k) => w.slice(-k).join(' ');
    staff.forEach((p, i) => {
      const w = words[i]; let k = w.length <= 2 ? w.length : 1;
      while (k < w.length && words.some((v, j) => j !== i && fold(pick(v, v.length <= 2 ? v.length : k)) === fold(pick(w, k)))) k++;
      out.push(pick(w, k));
    });
    return out;
  }
  /** Hai chữ viết tắt, cố gắng không trùng. */
  function initials(staff) {
    const used = new Set(), names = shortNames(staff);
    return names.map((n) => {
      const w = n.toUpperCase().split(' ').filter(Boolean), one = [...(w[0] || '?')], tries = [];
      if (w.length > 1) tries.push([...w[0]][0] + [...w[w.length - 1]][0]);
      tries.push(one.slice(0, 2).join('')); for (let i = 2; i < one.length; i++) tries.push(one[0] + one[i]);
      for (let i = 2; i < 10; i++) tries.push(one[0] + i);
      const r = tries.find((t) => !used.has(t)) || tries[0]; used.add(r); return r;
    });
  }
  /** Mã vai trò: "Pha chế" thành PC. */
  function roleCodes(roles) {
    const used = new Set(), out = {};
    roles.forEach((r) => {
      const w = r.name.toUpperCase().split(' ').filter(Boolean), t = [w.length > 1 ? w.map((x) => [...x][0]).join('').slice(0, 3) : [...(w[0] || '?')].slice(0, 2).join('')];
      for (let i = 2; i < 12; i++) t.push([...(w[0] || '?')][0] + i);
      const c = t.find((x) => !used.has(x)); used.add(c); out[r.id] = c;
    });
    return out;
  }

  // ---------- Dữ liệu lưu ----------
  const okId = (s) => typeof s === 'string' && /^[a-z0-9_-]{1,24}$/i.test(s) && !/^(__proto__|constructor|prototype)$/.test(s);
  const int = (v, lo, hi, def) => { const n = Math.round(Number(v)); return v == null || v === '' || !Number.isFinite(n) ? def : Math.min(hi, Math.max(lo, n)); };
  const slotKey = (d, shift, role, k) => d + '|' + shift + '|' + role + '|' + k;
  const RULES = { rest: 10, perDay: 1, consec: 6, silent: 'free' };

  function emptyState(week) {
    return { app: 'xep-ca', v: 1, sample: false, shop: '', week, roles: [{ id: 'pc', name: 'Pha chế' }, { id: 'pv', name: 'Phục vụ' }, { id: 'tn', name: 'Thu ngân' }],
      shifts: [
        { id: 's1', name: 'Sáng', start: 390, end: 720, need: { pc: [1, 1, 1, 1, 1, 1, 1], pv: [1, 1, 1, 1, 1, 2, 2], tn: [1, 1, 1, 1, 1, 1, 1] } },
        { id: 's2', name: 'Chiều', start: 720, end: 1050, need: { pc: [1, 1, 1, 1, 1, 1, 1], pv: [1, 1, 1, 1, 1, 2, 2], tn: [1, 1, 1, 1, 1, 1, 1] } },
        { id: 's3', name: 'Tối', start: 1050, end: 1350, need: { pc: [1, 1, 1, 1, 1, 1, 1], pv: [1, 1, 1, 1, 2, 2, 2], tn: [1, 1, 1, 1, 1, 1, 1] } }],
      staff: [], rules: Object.assign({}, RULES), weeks: {} };
  }

  /** Kiểm tra và làm sạch dữ liệu đọc từ file hay bộ nhớ. Trả {ok, state} hoặc {ok:false, error}. */
  function normalize(raw) {
    const bad = (error) => ({ ok: false, error });
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return bad('File này không phải bản sao lưu của Xếp Ca.');
    if (raw.app !== 'xep-ca' || !Array.isArray(raw.shifts) || !Array.isArray(raw.staff) || !Array.isArray(raw.roles)) return bad('File này không phải bản sao lưu của Xếp Ca. Hãy chọn file .json đã tải bằng nút Sao lưu.');
    if (raw.v !== 1) return bad('Bản sao lưu này từ phiên bản khác, chưa đọc được. Hãy tải Xếp Ca bản mới hơn.');
    const seen = new Set(), uniq = (x) => x && typeof x === 'object' && okId(x.id) && !seen.has(x.id) && seen.add(x.id);
    const st = { app: 'xep-ca', v: 1, sample: raw.sample === true, shop: clean(raw.shop), week: '', roles: [], shifts: [], staff: [], rules: {}, weeks: {} };
    st.roles = raw.roles.filter(uniq).slice(0, LIMIT.roles).map((r) => ({ id: r.id, name: clean(r.name) || 'Việc khác' }));
    if (!st.roles.length) return bad('Bản sao lưu không có vai trò nào nên không dùng được.');
    const roleIds = new Set(st.roles.map((r) => r.id));
    st.shifts = raw.shifts.filter(uniq).slice(0, LIMIT.shifts).map((s) => {
      const need = {}; st.roles.forEach((r) => { const a = s.need && Array.isArray(s.need[r.id]) ? s.need[r.id] : []; need[r.id] = DAYS.map((_, d) => int(a[d], 0, LIMIT.need, 0)); });
      return { id: s.id, name: clean(s.name) || 'Ca', start: int(s.start, 0, DAY - 1, 480), end: int(s.end, 0, DAY - 1, 720), need };
    });
    st.staff = raw.staff.filter(uniq).slice(0, LIMIT.staff).map((p, i) => {
      const maxH = int(p.maxH, 0, 84, 48);
      return { id: p.id, name: clean(p.name) || 'Người ' + (i + 1), roles: (Array.isArray(p.roles) ? p.roles : []).filter((r, j, a) => roleIds.has(r) && a.indexOf(r) === j), wage: int(p.wage, 0, 10000000, 0),
        minH: Math.min(maxH, int(p.minH, 0, 84, 0)), maxH, off: (Array.isArray(p.off) ? p.off : []).filter((d, j, a) => Number.isInteger(d) && d >= 0 && d < 7 && a.indexOf(d) === j).sort(), minor: p.minor === true, mark: int(p.mark, 0, 999, i) };
    });
    const r = raw.rules && typeof raw.rules === 'object' ? raw.rules : {};
    st.rules = { rest: int(r.rest, 0, 24, RULES.rest), perDay: int(r.perDay, 1, 3, RULES.perDay), consec: int(r.consec, 1, 7, RULES.consec), silent: r.silent === 'skip' ? 'skip' : 'free' };
    const wk = raw.weeks && typeof raw.weeks === 'object' ? Object.keys(raw.weeks).filter((w) => toUTC(w) != null && mondayOf(w) === w).sort().slice(-LIMIT.weeks) : [];
    wk.forEach((w) => { st.weeks[w] = cleanWeek(st, raw.weeks[w]); });
    st.week = toUTC(raw.week) != null ? mondayOf(raw.week) : wk[wk.length - 1] || mondayOf('2026-01-05');
    return { ok: true, state: st };
  }
  /** Bỏ những gì trỏ tới người, ca hoặc vai trò không còn nữa. */
  function cleanWeek(st, w) {
    const out = { avail: {}, cells: {} }; if (!w || typeof w !== 'object') return out;
    const P = new Set(st.staff.map((p) => p.id)), S = new Map(st.shifts.map((s) => [s.id, s]));
    if (w.avail && typeof w.avail === 'object') for (const id of Object.keys(w.avail)) {
      const a = w.avail[id]; if (!P.has(id) || !a || !Array.isArray(a.days)) continue;
      out.avail[id] = { days: DAYS.map((_, d) => (Array.isArray(a.days[d]) ? a.days[d] : []).filter((s, i, x) => S.has(s) && x.indexOf(s) === i)), said: clean(a.said, 300) };
    }
    if (w.cells && typeof w.cells === 'object') {
      const group = {};
      Object.keys(w.cells).sort().forEach((key) => { const [d, s, r, k] = key.split('|'), c = w.cells[key], sh = S.get(s);
        if (!c || !P.has(c.s) || !sh || !Object.prototype.hasOwnProperty.call(sh.need, r) || !(+d >= 0 && +d < 7) || !/^\d$/.test(k || '')) return;
        const n = sh.need[r][+d]; const g = d + '|' + s + '|' + r; (group[g] = group[g] || []).push({ k: +k, n, c: { s: c.s, lock: c.lock === true } }); });
      // Khi giảm số người cần, dồn những ô còn lại vào chỗ còn trống để không mất ai vô cớ.
      for (const g of Object.keys(group)) { const used = new Set(), late = []; group[g].forEach((x) => { if (x.k < x.n) { out.cells[g + '|' + x.k] = x.c; used.add(x.k); } else late.push(x); });
        late.forEach((x) => { for (let k = 0; k < x.n; k++) if (!used.has(k)) { used.add(k); out.cells[g + '|' + k] = x.c; break; } }); }
    }
    return out;
  }
  const weekOf = (st, w) => st.weeks[w || st.week] || { avail: {}, cells: {} };

  // ---------- Mô hình ràng buộc ----------
  function slotsOf(st) {
    const out = [];
    for (let d = 0; d < 7; d++) st.shifts.forEach((s, si) => st.roles.forEach((r) => { for (let k = 0; k < (s.need[r.id] || [])[d]; k++) out.push({ key: slotKey(d, s.id, r.id, k), d, si, shift: s.id, role: r.id, k }); }));
    return out;
  }
  function model(st, week) {
    const wk = weekOf(st, week), w = week || st.week, rules = st.rules;
    const S = st.shifts.map((s) => { const e = shiftEnd(s), part = partOf(s); return { id: s.id, st: s.start, en: e, dur: e - s.start, night: touchesNight(s), late: part === 'toi' || part === 'dem', src: s }; });
    const slots = slotsOf(st).map((x) => { const s = S[x.si]; return Object.assign(x, { a: x.d * DAY + s.st, b: x.d * DAY + s.en, dur: s.dur, hard: x.d >= 5 || s.late }); });
    const names = shortNames(st.staff), prev = st.weeks[addDays(w, -7)];
    const P = st.staff.map((p, i) => {
      const av = wk.avail[p.id]; let last = -1e9, worked = 0;
      if (prev) for (const key in prev.cells) if (prev.cells[key].s === p.id) { const [d, sid] = key.split('|'), s = S.find((x) => x.id === sid); if (!s) continue; worked |= 1 << +d; last = Math.max(last, +d * DAY + s.en - 7 * DAY); }
      let tail = 0; while (tail < 7 && worked & (1 << (6 - tail))) tail++;
      return { id: p.id, i, name: names[i], roles: new Set(p.roles), off: new Set(p.off), minor: p.minor, max: p.maxH * 60, min: p.minH * 60, wage: p.wage, last, tail, av: av ? av.days.map((x) => new Set(x)) : null };
    });
    return { st, week: w, rules, S, P, slots, cells: wk.cells, rest: rules.rest * 60 };
  }
  /** Lý do cố định khiến người p không nhận được chỗ s, hoặc null. */
  function fixedReason(M, p, s) {
    if (!p.roles.has(s.role)) return 'role';
    if (p.off.has(s.d)) return 'off';
    if (p.minor && M.S[s.si].night) return 'minor';
    if (!p.av) return M.rules.silent === 'skip' ? 'silent' : null;
    return p.av[s.d].has(s.shift) ? null : 'busy';
  }
  /** Lý do phụ thuộc vào các ca đã xếp. mine: danh sách slot p đang làm (không gồm s). */
  function movingReasons(M, p, s, mine) {
    const out = []; let min = 0, days = 0, same = 0, sameSlot = null;
    for (const t of mine) {
      min += t.dur; days |= 1 << t.d;
      if (t.d === s.d && t.si === s.si) out.push({ code: 'same', t });
      else if (t.a < s.b && s.a < t.b) out.push({ code: 'overlap', t });
      else if (t.d === s.d) { same++; sameSlot = t; }
      else if ((t.a >= s.b ? t.a - s.b : s.a - t.b) < M.rest) out.push({ code: 'rest', t, gap: t.a >= s.b ? t.a - s.b : s.a - t.b });
    }
    if (same >= M.rules.perDay) out.push({ code: 'day', t: sameSlot });
    if (s.a - p.last < M.rest) out.push({ code: 'rest', t: null, gap: s.a - p.last });
    if (min + s.dur > p.max) out.push({ code: 'hours', min });
    days |= 1 << s.d; let run = 1, d = s.d - 1; while (d >= 0 && days & (1 << d)) { run++; d--; } if (d < 0) run += p.tail; d = s.d + 1; while (d < 7 && days & (1 << d)) { run++; d++; }
    if (run > M.rules.consec) out.push({ code: 'consec', run });
    return out;
  }
  function reasons(M, p, s, mine) { const f = fixedReason(M, p, s); return (f ? [{ code: f }] : []).concat(movingReasons(M, p, s, mine)); }

  const roleName = (st, id) => { const r = st.roles.find((x) => x.id === id); return r ? r.name.toLowerCase() : 'việc này'; };
  /** Một lý do thành chữ, viết để đứng sau tên người. */
  function say(M, p, s, r, now) {
    const st = M.st, sh = M.S[s.si].src, other = r.t ? lowShift(M.S[r.t.si].src) + ' ' + DAYS[r.t.d] : 'ca cuối tuần trước';
    switch (r.code) {
      case 'role': return 'không biết ' + roleName(st, s.role);
      case 'off': return 'nghỉ cố định ' + DAYS[s.d];
      case 'busy': return p.av && p.av[s.d].size === 0 ? 'xin nghỉ ' + DAYS[s.d] : 'không rảnh ' + bareShift(sh).toLowerCase() + ' ' + DAYS[s.d];
      case 'silent': return 'chưa gửi lịch rảnh';
      case 'minor': return 'dưới 18 tuổi nên không xếp ca đêm';
      case 'same': return 'đang làm việc khác trong ca này';
      case 'overlap': return 'trùng giờ với ' + other;
      case 'day': return 'đã có ' + other;
      case 'rest': return `chỉ cách ${other} ${hours(Math.max(0, r.gap))} giờ (cần nghỉ ${M.rules.rest} giờ)`;
      case 'hours': if (now) return `đang xếp ${hours(r.min + s.dur)} giờ, quá mức ${hours(p.max)} giờ`; return r.min >= p.max ? `đã đủ ${hours(r.min)} giờ` : `đã xếp ${hours(r.min)} giờ nên thêm ca này sẽ quá mức ${hours(p.max)} giờ`;
      case 'consec': return `sẽ làm ${r.run} ngày liền (tối đa ${M.rules.consec})`;
    }
    return 'không nhận được';
  }

  // ---------- Xếp lịch ----------
  /** Xếp cả tuần. opts.keep: 'locked' (mặc định, giữ ô đã ghim) hoặc 'all' (chỉ lấp chỗ trống).
      Cùng dữ liệu thì luôn ra cùng kết quả. Trả {cells, holes, proven}. proven: đã duyệt hết, không thể kín hơn. */
  function solve(st, opts) {
    const o = opts || {}, M = model(st, o.week), n = M.slots.length, m = M.P.length, slots = M.slots, P = M.P;
    const A = new Int16Array(n).fill(-1), fixed = new Uint8Array(n), by = P.map(() => []), mins = P.map(() => 0), hard = P.map(() => 0), idx = new Map(P.map((p, i) => [p.id, i]));
    const okay = P.map((p) => slots.map((s) => fixedReason(M, p, s) === null)); let budget = 0;
    const put = (p, s) => { A[s] = p; by[p].push(s); mins[p] += slots[s].dur; if (slots[s].hard) hard[p]++; };
    const pull = (s) => { const p = A[s]; A[s] = -1; by[p].splice(by[p].indexOf(s), 1); mins[p] -= slots[s].dur; if (slots[s].hard) hard[p]--; return p; };
    const rest = M.rest, perDay = M.rules.perDay, consec = M.rules.consec;
    function fits(p, s) {
      budget--; if (!okay[p][s]) return false;
      const x = slots[s], q = P[p]; if (mins[p] + x.dur > q.max || x.a - q.last < rest) return false;
      let days = 1 << x.d, same = 0;
      for (const t of by[p]) { const y = slots[t]; days |= 1 << y.d; if (y.a < x.b && x.a < y.b) return false; if (y.d === x.d) { if (y.si === x.si || ++same >= perDay) return false; } else if ((y.a >= x.b ? y.a - x.b : x.a - y.b) < rest) return false; }
      if (consec < 7 || q.tail) { let run = 1, d = x.d - 1; while (d >= 0 && days & (1 << d)) { run++; d--; } if (d < 0) run += q.tail; d = x.d + 1; while (d < 7 && days & (1 << d)) { run++; d++; } if (run > consec) return false; }
      return true;
    }
    // Chi phí của một người: thiếu giờ tối thiểu nặng nhất, rồi đều giờ, rồi đều ca tối và cuối tuần.
    const costOf = (p, min, h) => { const H = min / 60; return Math.max(0, P[p].min - min) / 60 * 200 + H * H + 6 * h * h; };
    const cost = (p) => costOf(p, mins[p], hard[p]);
    const addCost = (p, s) => costOf(p, mins[p] + slots[s].dur, hard[p] + (slots[s].hard ? 1 : 0)) - cost(p);

    slots.forEach((s, i) => { const c = M.cells[s.key]; if (c && (c.lock || o.keep === 'all') && idx.has(c.s)) { put(idx.get(c.s), i); fixed[i] = 1; } });
    const open = []; for (let i = 0; i < n; i++) if (A[i] < 0) open.push(i);
    const flex = okay.map((row) => row.reduce((a, b) => a + (b ? 1 : 0), 0));

    // 1. Tham lam: chỗ nào ít người nhận được nhất thì xếp trước.
    function greedy() {
      const left = open.filter((s) => A[s] < 0);
      while (left.length) {
        let bi = -1, bc = 1e9, bl = null;
        for (let i = 0; i < left.length; i++) { const l = []; for (let p = 0; p < m; p++) if (fits(p, left[i])) l.push(p); if (l.length < bc) { bc = l.length; bi = i; bl = l; if (!bc) break; } }
        const s = left.splice(bi, 1)[0]; if (!bc) continue;
        let best = bl[0], bv = Infinity; for (const p of bl) { const v = addCost(p, s) + flex[p] * 0.8; if (v < bv - 1e-9) { bv = v; best = p; } }
        put(best, s);
      }
    }
    // 2. Chuỗi đổi chỗ: để lấp một chỗ trống, dời một vài ca của người khác sang người còn nhận được.
    function chain(s, depth, busy) {
      for (let p = 0; p < m; p++) if (!busy.has(p) && fits(p, s)) { put(p, s); return true; }
      if (!depth || budget < 0) return false;
      for (let p = 0; p < m; p++) {
        if (busy.has(p) || !okay[p][s] || slots[s].a - P[p].last < rest) continue;
        const mine = by[p].filter((t) => !fixed[t]); busy.add(p);
        for (let i = 0; i < mine.length; i++) { const r1 = mine[i]; pull(r1);
          if (fits(p, s)) { put(p, s); if (chain(r1, depth - 1, busy)) { busy.delete(p); return true; } pull(s); }
          else if (depth > 1) for (let j = i + 1; j < mine.length && budget > 0; j++) { const r2 = mine[j]; pull(r2);
            if (fits(p, s)) { put(p, s); const snap = A.slice(); if (chain(r1, depth - 1, busy) && chain(r2, depth - 1, busy)) { busy.delete(p); return true; } reset(snap); pull(s); }
            put(p, r2); }
          put(p, r1); if (budget < 0) break; }
        busy.delete(p);
      }
      return false;
    }
    function reset(snap) { for (let i = 0; i < n; i++) if (A[i] !== snap[i]) { if (A[i] >= 0) pull(i); } for (let i = 0; i < n; i++) if (A[i] !== snap[i]) put(snap[i], i); }
    function repair() { let changed = true, round = 0; while (changed && round++ < 4) { changed = false; for (const s of open) if (A[s] < 0) for (let d = 1; d <= 3; d++) { budget = d === 3 ? 30000 : 8000; const snap = A.slice(); if (chain(s, d, new Set())) { changed = true; break; } reset(snap); } } }
    // 3. Tìm cục bộ: đổi người, hoán đổi hai người cho đều.
    function improve() {
      budget = 1.2e6;
      for (let round = 0; round < 60 && budget > 0; round++) { let moved = false;
        for (const s of open) { const p = A[s]; if (p < 0) continue; const c0 = cost(p); pull(s); const back = c0 - cost(p); let best = -1, bv = back - 1e-6;
          for (let q = 0; q < m; q++) if (q !== p && okay[q][s]) { const v = addCost(q, s); if (v < bv && fits(q, s)) { bv = v; best = q; } }
          put(best < 0 ? p : best, s); if (best >= 0) moved = true; }
        for (let i = 0; i < open.length; i++) for (let j = i + 1; j < open.length; j++) { const s = open[i], t = open[j], p = A[s], q = A[t]; if (p < 0 || q < 0 || p === q || !okay[p][t] || !okay[q][s]) continue; const x = slots[s], y = slots[t]; if (x.dur === y.dur && x.hard === y.hard) continue;
          const dm = y.dur - x.dur, dh = (y.hard ? 1 : 0) - (x.hard ? 1 : 0); if (costOf(p, mins[p] + dm, hard[p] + dh) + costOf(q, mins[q] - dm, hard[q] - dh) >= cost(p) + cost(q) - 1e-6) continue;
          pull(s); pull(t); if (fits(p, t) && fits(q, s)) { put(p, t); put(q, s); moved = true; } else { put(p, s); put(q, t); } }
        if (!moved) break; }
    }
    const holes = () => open.reduce((a, s) => a + (A[s] < 0 ? 1 : 0), 0);
    // 4. Còn trống thì thử duyệt hết trong giới hạn, để chắc chắn không bỏ sót cách nào.
    function exact() {
      const dead = open.filter((s) => A[s] < 0 && !P.some((_, p) => okay[p][s])).length; let best = holes(); if (best === dead) return true;
      const snap = A.slice(); let bestA = null; for (const s of open) if (A[s] >= 0) pull(s);
      const order = open.filter((s) => P.some((_, p) => okay[p][s])); budget = open.length > 30 ? 350000 : 900000;
      const go = (left, miss) => {
        if (miss + dead >= best) return; if (!left.length) { best = miss + dead; bestA = A.slice(); return; } if (budget < 0) return;
        let bi = 0, bl = null, bc = 1e9, zero = 0;
        for (let i = 0; i < left.length; i++) { const l = []; for (let p = 0; p < m; p++) if (fits(p, left[i])) l.push(p); if (!l.length) zero++; if (l.length && l.length < bc) { bc = l.length; bl = l; bi = i; } }
        if (miss + zero + dead >= best) return; if (!bl) { best = miss + zero + dead; bestA = A.slice(); return; }
        const s = left[bi], next = left.filter((_, i) => i !== bi); bl.sort((a, b) => flex[a] - flex[b] || a - b);
        for (const p of bl) { put(p, s); go(next, miss); pull(s); if (budget < 0 || best <= dead) return; } go(next, miss + 1);
      };
      go(order, 0); const proven = budget >= 0 || best === dead; for (const s of open) if (A[s] >= 0) pull(s); reset(bestA || snap); return proven;
    }
    greedy(); if (holes()) repair(); improve(); if (holes()) repair();
    let proven = true; if (holes()) { const before = holes(); proven = exact(); if (holes() < before) improve(); }
    const cells = {}; slots.forEach((s, i) => { if (A[i] >= 0) cells[s.key] = { s: P[A[i]].id, lock: !!(M.cells[s.key] && M.cells[s.key].lock && fixed[i]) }; });
    return { cells, holes: holes(), proven };
  }

  // ---------- Đọc kết quả ----------
  function current(st, week) {
    const M = model(st, week), idx = new Map(M.P.map((p) => [p.id, p])), mine = new Map(M.P.map((p) => [p.id, []]));
    M.slots.forEach((s) => { const c = M.cells[s.key]; if (c && idx.has(c.s)) mine.get(c.s).push(s); });
    return { M, idx, mine, slot: (key) => M.slots.find((s) => s.key === key) };
  }
  /** Các ô đang vi phạm: {key: ["Lan không rảnh tối T7", ...]} */
  function violations(st, week) {
    const C = current(st, week), out = {};
    // Quá giờ thì chỉ báo ở những ca làm vượt mức, tính ca đặt tay sau cùng, để không tô đỏ cả tuần của một người.
    const over = new Set(); C.M.P.forEach((p) => { let sum = 0; C.mine.get(p.id).slice().sort((a, b) => C.M.cells[a.key].lock - C.M.cells[b.key].lock || a.a - b.a).forEach((s) => { sum += s.dur; if (sum > p.max) over.add(s.key); }); });
    for (const s of C.M.slots) { const c = C.M.cells[s.key]; if (!c) continue; const p = C.idx.get(c.s); const rs = reasons(C.M, p, s, C.mine.get(c.s).filter((t) => t !== s)).filter((r) => r.code !== 'hours' || over.has(s.key)); if (rs.length) out[s.key] = rs.map((r) => p.name + ' ' + say(C.M, p, s, r, true)); }
    return out;
  }
  /** Vì sao đặt người này vào chỗ này là không ổn. from: ô người đó vừa rời đi (khi kéo). */
  function tryPut(st, key, staffId, from) {
    const C = current(st), s = C.slot(key), p = C.idx.get(staffId); if (!s || !p) return [];
    return reasons(C.M, p, s, C.mine.get(staffId).filter((t) => t !== s && t.key !== from)).map((r) => p.name + ' ' + say(C.M, p, s, r));
  }
  /** Với một người, chỗ nào vướng gì: {key: [lý do]}. Dùng khi đang kéo. */
  function fitMap(st, staffId, from) {
    const C = current(st), p = C.idx.get(staffId), out = {}; if (!p) return out; const mine = C.mine.get(staffId).filter((t) => t.key !== from);
    C.M.slots.forEach((s) => { out[s.key] = reasons(C.M, p, s, mine.filter((t) => t !== s)).map((r) => p.name + ' ' + say(C.M, p, s, r)); }); return out;
  }
  /** Giải thích từng chỗ trống bằng lời. */
  function explain(st, week) {
    const C = current(st, week), M = C.M, out = [], seen = new Map();
    for (const s of M.slots) {
      if (M.cells[s.key]) continue;
      const g = s.d + '|' + s.shift + '|' + s.role; if (seen.has(g)) { seen.get(g).keys.push(s.key); continue; }
      const know = [], free = []; let no = 0; const order = [], groups = new Map(), fixes = [];
      M.P.forEach((p) => {
        if (!p.roles.has(s.role)) { no++; return; } know.push(p);
        const rs = reasons(M, p, s, C.mine.get(p.id)); if (!rs.length) { free.push(p); return; }
        const r = rs[0], t = r.code === 'busy' && p.av[s.d].size === 0 ? 'rest-day' : r.code; if (!groups.has(t)) { groups.set(t, []); order.push(t); } groups.get(t).push([p.name, say(M, p, s, r)]);
        if (rs.length === 1) {
          if (r.code === 'hours') fixes.push([1, `Nâng mức tối đa của ${p.name} lên ${hours(r.min + s.dur)} giờ là đủ người.`, p.id]);
          else if (r.code === 'busy') fixes.push([2, `Hỏi ${p.name} xem nhận được không: chỉ vướng lịch rảnh.`, p.id]);
          else if (r.code === 'day') fixes.push([3, `Cho làm 2 ca một ngày thì ${p.name} nhận được.`, p.id]);
          else if (r.code === 'silent') fixes.push([0, `${p.name} chưa gửi lịch rảnh, nhắn hỏi trước.`, p.id]);
        }
      });
      // Nhiều người vướng cùng một kiểu thì nói gộp, một người thì nói rõ con số.
      const many = { hours: 'không còn đủ giờ trong tuần', rest: 'không đủ giờ nghỉ giữa hai ca', day: 'đã có ca khác hôm đó', overlap: 'đang có ca trùng giờ' };
      const rn = roleName(st, s.role), bits = order.map((t) => { const g = groups.get(t), one = g.every((x) => x[1] === g[0][1]); return listVi(g.map((x) => x[0])) + ' ' + (one || !many[t] ? g[0][1] : many[t]); });
      if (free.length) bits.unshift(listVi(free.map((p) => p.name)) + ' còn nhận được');
      if (!know.length) bits.push(M.P.length ? 'chưa có ai biết ' + rn : 'chưa có nhân viên nào'); else if (no) bits.push('còn lại không biết ' + rn);
      fixes.sort((a, b) => a[0] - b[0]);
      const h = { key: s.key, keys: [s.key], d: s.d, shift: s.shift, role: s.role, roleName: rn, where: shiftDay(M.S[s.si].src, s.d), why: bits.join(', '), brief: bits.filter((b) => !b.startsWith('còn lại')).join(', '), free: free.map((p) => p.id), fix: !know.length ? `Thêm người biết ${rn} trong mục Nhân viên.` : free.length || !fixes.length ? '' : fixes[0][1] };
      seen.set(g, h); out.push(h);
    }
    out.forEach((h) => { h.count = h.keys.length; h.text = `${h.where} thiếu ${h.count} ${h.roleName}: ${h.why}.`; });
    return out;
  }
  /** Ai thay được ở chỗ này. Người ổn đứng trước, ít giờ đứng trước. Kèm vài cách đổi vòng qua người thứ hai. */
  function replacements(st, key) {
    const C = current(st), M = C.M, s = C.slot(key); if (!s) return { list: [], swaps: [] };
    const now = M.cells[key] ? M.cells[key].s : null, sum = (id) => C.mine.get(id).reduce((a, t) => a + t.dur, 0), list = [], swaps = [];
    for (const p of M.P) {
      if (p.id === now) continue; const mine = C.mine.get(p.id), rs = reasons(M, p, s, mine), min = sum(p.id);
      list.push({ id: p.id, name: p.name, ok: !rs.length, codes: rs.map((r) => r.code), why: rs.map((r) => say(M, p, s, r)), before: min, after: min + s.dur, hard: mine.filter((t) => t.hard).length, low: min < p.min });
      if (rs.length && fixedReason(M, p, s) === null && swaps.length < 3) for (const t of mine) {
        if (M.cells[t.key].lock || reasons(M, p, s, mine.filter((x) => x !== t)).length) continue;
        const q = M.P.find((q) => q !== p && q.id !== now && !reasons(M, q, t, C.mine.get(q.id)).length); if (!q) continue;
        swaps.push({ p: p.id, q: q.id, key: t.key, text: `${p.name} sang đây, ${q.name} làm ${lowShift(M.S[t.si].src)} ${DAYS[t.d]} thay ${p.name}` }); break; }
    }
    list.sort((a, b) => (b.ok - a.ok) || (a.ok ? (b.low - a.low) || a.before - b.before || a.hard - b.hard : a.codes.includes('role') - b.codes.includes('role') || a.codes.length - b.codes.length || a.before - b.before));
    return { list, swaps };
  }
  /** Giờ, số ca, tiền công ước tính của từng người. */
  function totals(st, week) {
    const C = current(st, week);
    const rows = C.M.P.map((p, i) => { const a = C.mine.get(p.id), min = a.reduce((x, t) => x + t.dur, 0); return { id: p.id, name: p.name, full: st.staff[i].name, min, shifts: a.length, hard: a.filter((t) => t.hard).length, days: new Set(a.map((t) => t.d)).size, pay: Math.round(min * p.wage / 60), wage: p.wage, minMin: p.min, maxMin: p.max, sent: !!C.M.P[i].av }; });
    return { rows, min: rows.reduce((a, r) => a + r.min, 0), pay: rows.reduce((a, r) => a + r.pay, 0), needMin: C.M.slots.reduce((a, s) => a + s.dur, 0), canMin: C.M.P.reduce((a, p) => a + (p.roles.size ? p.max : 0), 0), slots: C.M.slots.length, filled: C.M.slots.filter((s) => C.M.cells[s.key]).length };
  }

  // ---------- Đọc lịch rảnh từ tin nhắn ----------
  const ALL7 = [0, 1, 2, 3, 4, 5, 6];
  const DICT = (() => {
    const L = [], add = (kind, val, ...ph) => ph.forEach((s) => L.push({ kind, val, a: s.split(' '), f: s.split(' ').map(fold) }));
    add('D', [0], 'thứ hai'); add('D', [1], 'thứ ba'); add('D', [2], 'thứ tư'); add('D', [3], 'thứ năm'); add('D', [4], 'thứ sáu'); add('D', [5], 'thứ bảy', 'thứ bẩy'); add('D', [6], 'chủ nhật', 'chúa nhật', 'cn');
    add('D', [5, 6], 'cuối tuần', '2 ngày cuối tuần', 'hai ngày cuối tuần'); add('D', [0, 1, 2, 3, 4], 'trong tuần', 'ngày thường', 'các ngày thường');
    add('D', ALL7, 'cả tuần', 'nguyên tuần', 'full tuần', 'mọi ngày', 'mỗi ngày', 'hằng ngày', 'hàng ngày', 'ngày nào cũng được', 'ngày nào cũng', 'nào cũng được', 'nào cũng', 'hôm nào cũng được', 'tất cả các ngày', 'hết tuần');
    add('D', 'rest', 'còn lại', 'các ngày còn lại', 'những ngày còn lại', 'mấy ngày còn lại', 'mấy hôm còn lại', 'ngày còn lại', 'ngày khác', 'các ngày khác', 'mấy ngày khác');
    add('N', 1, 'rảnh', 'free', 'đi được', 'làm được', 'đi làm được', 'đi làm', 'đăng ký', 'đăng kí', 'đk', 'dk', 'không bận', 'ko bận', 'k bận', 'nhận');
    add('W', 1, 'được', 'dc', 'đc', 'ok', 'oke', 'okie');
    add('Z', 0, 'hôm nay', 'ngày mai', 'mai', 'ngày mốt', 'mốt', 'hôm qua', 'đầu tuần', 'giữa tuần', 'cuối tháng', 'đầu tháng');
    add('N', -1, 'bận', 'off', 'nghỉ', 'xin nghỉ', 'xin off', 'kẹt', 'vướng', 'về quê', 'đi học', 'có lịch học', 'học', 'đi thi', 'thi', 'busy', 'ốm', 'bệnh', 'có việc');
    for (const no of ['không', 'ko', 'k', 'kh', 'hok', 'hông', 'chẳng', 'không thể', 'ko thể']) for (const v of ['rảnh', 'đi được', 'làm được', 'đi làm được', 'đi làm', 'đi', 'làm', 'được', 'dc', 'đc', 'free', 'nhận']) add('N', -1, no + ' ' + v);
    add('X', -1, 'trừ', 'ngoại trừ', 'trừ ra', 'ngoài trừ');
    add('P', 'all', 'cả ngày', 'nguyên ngày', 'full ngày', 'full', 'fulltime', 'full time', 'all day', 'cả 3 ca', 'cả ba ca', 'ca nào cũng được', 'ca nào cũng', 'mấy ca cũng được', 'mọi ca', 'giờ nào cũng được');
    add('P', 'sang', 'sáng', 'buổi sáng'); add('P', 'chieu', 'chiều', 'buổi chiều'); add('P', 'toi', 'tối', 'buổi tối'); add('P', 'dem', 'đêm', 'khuya', 'ca đêm'); add('P', 'trua', 'trưa', 'buổi trưa');
    add('H', 0, 'chắc', 'chắc là', 'có thể', 'hình như', 'nếu', 'tùy', 'tuỳ', 'chưa chắc', 'chưa biết', 'không chắc', 'để xem', 'dự kiến', 'xem lại', 'báo sau', 'nhờ', 'đổi', 'đổi ca', 'đổi lịch', 'thay', 'hoặc');
    add('B', 'from', 'từ', 'sau', 'từ sau'); add('B', 'to', 'trước', 'về trước'); add('R', 0, 'đến', 'tới', 'đến hết', 'tới hết'); add('S', 0, 'và', 'với', 'vs', 'cùng', 'nhưng', 'còn');
    add('F', 0, ...('em e mình m tớ tui tôi nha nhé nhe nhá á ý ak vs các những bữa hôm ạ a ah à ơi dạ vâng chị anh sếp bạn quản lý tuần này sau tới lịch của cho xin là thì có buổi ca ngày cả hết luôn vào trong rồi chỉ thôi mà vẫn đều giúp add ad all mn mọi người thêm gửi báo hôm lúc giờ khoảng tầm thứ the t nên cũng gì lắm nữa trở đi xong về ở quán phép ngoài vì bị phải').split(' '), 'tuần này', 'tuần sau', 'tuần tới', 'trở đi', 'mọi người', 'cả nhà', 'thứ', 'cảm ơn', 'cám ơn', 'thanks', 'đăng ký ca', 'làm ca');
    return L.sort((x, y) => y.a.length - x.a.length);
  })();
  const DIG = { hai: 0, ba: 1, 'tư': 2, 'năm': 3, 'sáu': 4, 'bảy': 5, 'bẩy': 5 };
  const TOK = /\d{1,2}\s*(?:h|g|giờ)(?![\p{L}])\s*(?:\d{2}(?!\d))?|\d{1,2}[hg:]\d{2}(?!\d)|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|th?(?:ứ|u)?\.?\s?[2-8](?:[2-7]{1,5})?(?![\d\p{L}:\/])|\d+|->|=>|[\p{L}]+\d*|[-–—~]|[,;.]|[+&]|\?|\S/giu;
  function tokenize(s) {
    return (s.match(TOK) || []).map((raw) => { const a = raw.toLowerCase().trim(), f = fold(a); let m;
      if ((m = /^th?u?\.?\s?([2-8]+)$/.exec(f))) return { k: 'D', v: [...m[1]].map((c) => +c - 2), raw, a, f, num: true };
      if ((m = /^(\d{1,2})\s*(?:h|g|:|gio)\s*(\d{2})?$/.exec(f)) && +m[1] <= 24 && +(m[2] || 0) < 60) return { k: 'T', v: +m[1] * 60 + +(m[2] || 0), raw, a, f };
      if ((m = /^(\d{1,2})\/(\d{1,2})/.exec(f)) && a.includes('/')) return { k: 'date', d: +m[1], m: +m[2], raw, a, f };
      if (/^\d+$/.test(a)) return { k: 'num', v: a, raw, a, f };
      if (/^[-–—~]$|^[-=]>$/.test(a)) return { k: 'dash', raw, a, f };
      if (/^[,;.+&]$/.test(a)) return { k: 'sep', raw, a, f };
      if (a === '?') return { k: 'ask', raw, a, f };
      if (/^[\p{L}]+\d*$/u.test(a)) return { k: 'w', raw, a, f };
      return { k: 'junk', raw, a, f }; });
  }
  const same = (t, a, f) => t.a === a || (t.a === t.f && t.f === f);
  function phraseAt(tk, i, dict) { for (const e of dict) { if (i + e.a.length > tk.length) continue; let ok = true; for (let j = 0; j < e.a.length && ok; j++) ok = same(tk[i + j], e.a[j], e.f[j]); if (ok) return e; } return null; }

  /** Tìm tên nhân viên ở đầu chuỗi token. */
  function nameAt(tk, i, staff) {
    let best = 0, hit = [];
    staff.forEach((p) => { const w = p.name.toLowerCase().split(' '); for (let n = w.length; n >= 1; n--) { if (n < best) break; const tail = [w.slice(-n), w.slice(0, n)]; for (const t of tail) if (i + n <= tk.length && t.every((x, j) => tk[i + j].k === 'w' && same(tk[i + j], x, fold(x)))) { const exact = t.every((x, j) => tk[i + j].a === x), score = n * 2 + (exact ? 1 : 0) + (n === w.length ? 0.5 : 0); if (score > (hit.s || 0)) { hit = [p]; hit.s = score; best = n; } else if (score === hit.s && !hit.includes(p)) hit.push(p); break; } } });
    return hit.length ? { people: Array.from(hit), n: best } : null;
  }
  /** Bỏ phần giờ gửi mà Zalo, Messenger chép kèm. */
  const stripStamp = (s) => s.replace(/^\s*[\[(][\d\s:\/.,\-apmsch]*\d[\d\s:\/.,\-apmsch]*[\])]\s*/i, '').replace(/^\s*\d{1,2}\/\d{1,2}(?:\/\d{2,4})?,?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]m)?\s*[-:]?\s*/i, '').replace(/^\s*\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]m)?\s*(?=\p{L})/iu, '');

  /** Đọc phần nội dung (đã bỏ tên). Trả {ops, notes, left, hedge, ask, any}. */
  function readBody(tk, ctx) {
    const items = [], notes = [], left = []; let hedge = false, ask = false, any = false, lost = false;
    for (let i = 0; i < tk.length;) {
      const t = tk[i], e = t.k === 'w' || t.k === 'num' ? phraseAt(tk, i, ctx.dict) : null;
      if (e) { let kind = e.kind;
        // "toi" không dấu: "t2 toi t6" là tới; "toi ban" là tôi.
        if (e.val === 'toi' && t.a === 'toi' && kind === 'P') { const pv = items[items.length - 1], nx = tk[i + 1]; if (pv && pv.k === 'D' && nx && nx.k === 'D') kind = 'R'; else if (!pv && nx && nx.k === 'w' && !['duoc', 'dc'].includes(nx.f)) kind = 'F'; }
        if (kind === 'S') { items.push({ k: 'sep' }); i += e.a.length; continue; } if (kind === 'Z') { lost = true; notes.push(`"${e.a.join(' ')}" chưa rõ là thứ mấy`); any = true; i += e.a.length; continue; }
        if (kind === 'W') { let j = items.length - 1; while (j >= 0 && items[j].k !== 'sep' && items[j].k !== 'N') j--; const said = j >= 0 && items[j].k === 'N';
          if (!said && items.some((x) => x.k === 'D' || x.k === 'P' || x.k === 'T')) { items.push({ k: 'N', v: 1 }); } i += e.a.length; continue; }
        if (kind === 'H') hedge = true; else if (kind !== 'F') items.push({ k: kind, v: e.val, w: e.a.join(' '), word: /^thứ /.test(e.a.join(' ')) }); if (kind !== 'F') any = true; i += e.a.length; continue; }
      if (t.k === 'D') { items.push({ k: 'D', v: t.v, num: true, lead: true }); any = true; i++; continue; }
      if (t.k === 'date') { const o = ctx.dates.get(t.d + '/' + t.m); if (o == null) { lost = true; notes.push(`ngày ${t.d}/${t.m} không nằm trong tuần này`); } else items.push({ k: 'D', v: [o] }); any = true; i++; continue; }
      if (t.k === 'T') { items.push({ k: 'T', v: t.v }); any = true; i++; continue; }
      const pv = items[items.length - 1], pd = pv && pv.k === 'sep' ? items[items.length - 2] : pv;
      if (t.k === 'num') { const c = [...t.v].map(Number); if (pd && pd.k === 'D' && (pd.num || pd.word || (pv.k !== 'sep')) && c.every((x) => x >= 2 && x <= 8)) { items.push({ k: 'D', v: c.map((x) => x - 2), num: true }); i++; continue; }
        if (pv && pv.k === 'dash' && items.length > 1 && items[items.length - 2].k === 'D' && c.length === 1 && c[0] >= 2 && c[0] <= 8) { items.push({ k: 'D', v: [c[0] - 2], num: true }); i++; continue; }
        if (pv && (pv.k === 'dash' || pv.k === 'R') && items.length > 1 && items[items.length - 2].k === 'T' && +t.v <= 24) { items.push({ k: 'T', v: +t.v * 60 }); i++; continue; }
        const n1 = tk[i + 1], n2 = tk[i + 2]; if (n1 && n1.k === 'dash' && n2 && n2.k === 'T' && +t.v <= 24) { items.push({ k: 'T', v: +t.v * 60 }); i++; continue; } }
      if (t.k === 'w' && pv && pd && pd.k === 'D' && pd.word && DIG[t.a] != null) { items.push({ k: 'D', v: [DIG[t.a]], word: true }); i++; continue; }
      if (t.k === 'dash' || t.k === 'sep') { items.push({ k: t.k }); i++; continue; }
      if (t.k === 'ask') { ask = true; i++; continue; }
      if (t.k === 'w' || t.k === 'num') left.push(t.raw); i++;
    }
    if (ask) for (let i = left.length - 1; i >= 0; i--) if (['không', 'ko', 'k', 'khong', 'hông', 'hok'].includes(left[i].toLowerCase())) left.splice(i, 1);
    // Gộp khoảng ngày và khoảng giờ.
    const it = []; const isR = (x) => x && (x.k === 'dash' || x.k === 'R');
    for (let i = 0; i < items.length; i++) { const x = items[i], y = items[i + 1], z = items[i + 2], last = it[it.length - 1];
      if (x.k === 'D' && x.v !== 'rest' && isR(y) && z && z.k === 'D' && z.v !== 'rest') { const a = x.v[x.v.length - 1], b = z.v[0], r = x.v.slice(); if (a === b) r.push(b); else for (let d = a; d !== b;) { d = (d + 1) % 7; r.push(d); } if (b < a) notes.push(`${DAYS[a]} đến ${DAYS[b]} vòng qua đầu tuần`); it.push({ k: 'D', v: r.concat(z.v.slice(1)) }); i += 2; continue; }
      if (x.k === 'T') { let from = x.v, to = null; const half = last && last.k === 'P' && typeof last.v === 'string' ? last.v : null, bound = last && last.k === 'B' ? it.pop().v : last && last.k === 'R' ? (it.pop(), 'to') : null; let used = i;
        const mer = (j) => items[j] && items[j].k === 'P' && ['sang', 'chieu', 'toi', 'dem', 'trua'].includes(items[j].v) ? items[j].v : null, up = (v, p) => p && p !== 'sang' && v < 720 && !(p === 'trua' && v >= 600) ? v + 720 : v;
        let pm = mer(i + 1); if (pm) { from = up(from, pm); used = i + 1; } else if (half && half !== 'sang') { from = up(from, half); if (x.v < 720 && !bound) { it.pop(); } }
        if (isR(items[used + 1]) && items[used + 2] && items[used + 2].k === 'T') { to = items[used + 2].v; used += 2; const p2 = mer(used + 1); if (p2) { to = up(to, p2); used++; if (!pm && p2 !== 'sang' && from < 720 && from + 720 < to) { from += 720; } } else if (from >= 720 && to < 720 && to + 720 > from) to += 720; }
        const v = bound === 'to' ? { from: 0, to: from } : { from, to: to == null ? null : to }; if (v.to != null && v.to <= v.from && bound !== 'to') v.to += DAY;
        if (!pm && !half && x.v > 0 && x.v < 300) { const alt = { from: v.from + 720, to: v.to == null ? null : v.to <= 720 && bound !== 'to' ? v.to + 720 : v.to }; if (!ctx.inRange(v).length && ctx.inRange(alt).length) { v.from = alt.from; v.to = alt.to; notes.push(`${x.v / 60}h hiểu là ${hhmm(alt.from)}`); } }
        v.bound = bound; it.push({ k: 'P', v }); i = used; continue; }
      it.push(x); }
    // Chia thành nhóm: mỗi nhóm có nhiều nhất một ý rảnh/bận, một cụm ngày, một cụm ca.
    const groups = []; let g = null, sep = false; const fresh = () => { g = { n: 0, D: null, P: null, order: '', ex: false, cut: 0 }; groups.push(g); sep = false; };
    const join = (a, b) => (a === 'rest' || b === 'rest' ? b : (a || []).concat(b));
    for (const x of it) {
      if (x.k === 'sep') { sep = true; continue; } if (x.k === 'dash' || x.k === 'R' || x.k === 'B') continue;
      const key = x.k === 'X' ? 'N' : x.k;
      if (!g || x.k === 'X') fresh();
      else if (sep) {
        if (key === 'D' && g.order.endsWith('D') && !g.P && g.D !== 'rest' && x.v !== 'rest') { g.was = g.D; g.D = join(g.D, x.v); g.last = x.v; if (!x.num && !x.word || x.lead) g.cut++; else g.cut += 0; sep = false; continue; }
        if (key === 'P' && /^N?P$/.test(g.order)) { g.P.push(x.v); sep = false; continue; }
        fresh();
      } else if (key === 'N' && g.n && g.was && g.order.endsWith('D')) { const last = g.last; g.D = g.was; g.was = null; fresh(); g.D = last; g.order = 'D'; }
      else if (key === 'D' ? g.D && (!g.order.endsWith('D') || x.v === 'rest' || g.D === 'rest') : key === 'P' ? g.P && !g.order.endsWith('P') : g.n) fresh();
      if (key === 'N') { g.n = x.v; if (x.k === 'X') g.ex = true; } else if (key === 'D') g.D = join(g.D, x.v); else { if (x.v !== 'all' && g.cut === 1 && g.D.length === 2 && !g.P) notes.push('ca nói ở cuối được hiểu cho cả các ngày đứng trước'); (g.P = g.P || []).push(x.v); }
      if (!g.order.endsWith(key)) g.order += key;
    }
    // Nối ý còn thiếu từ nhóm bên cạnh.
    const pol = groups.map((x) => x.n); let carry = 0, how = '';
    groups.forEach((x, i) => {
      if (x.n) { const late = /[DP]N$/.test(x.order) && !x.ex; if (late && x.n < 0 && x.D !== 'rest' && groups.slice(0, i).some((y) => !y.n && y.P)) notes.push('chữ báo bận chỉ được hiểu cho phần sát nó'); carry = x.n; how = late ? 'late' : /^DN/.test(x.order) ? 'mid' : 'pre'; }
      else if (carry > 0) pol[i] = 1;
      else if (carry < 0) { if (how === 'late') { pol[i] = 1; notes.push('phần sau không nói rõ rảnh hay bận, hiểu là rảnh'); } else { pol[i] = -1; if (how === 'mid') notes.push('phần sau không nói rõ rảnh hay bận, hiểu là cũng bận'); } } });
    let lastP = null, lastD = null;
    groups.forEach((x, i) => {
      if (!x.D) { if (lastD) x.D = lastD; else if (x.P || x.n) { const nx = groups[i + 1]; if (!x.P && nx && nx.D) { if (!nx.n) pol[i + 1] = x.n; x.skip = true; } else { x.D = ALL7; x.guess = true; } } else x.skip = true; }
      if (!x.P && x.D && !x.skip) { if (lastP && !x.n && groups[i - 1] && groups[i - 1].order.startsWith('PD')) { x.P = lastP; } else { let j = i + 1; while (j < groups.length && !groups[j].P && groups[j].D && !groups[j].n) j++; if (!x.n && !groups.some((y, z) => z < i && y.P) && groups[j] && groups[j].P && /D.*P/.test(groups[j].order) && !groups[j].n) { x.P = groups[j].P; notes.push('ca nói ở cuối được hiểu cho cả các ngày đứng trước'); } } }
      if (x.P) lastP = x.P; if (x.D) lastD = x.D; });
    const ops = []; const guess = groups.some((x) => x.guess && !x.skip), told = new Set(); groups.forEach((x) => { if (!x.skip && Array.isArray(x.D) && !x.guess) x.D.forEach((d) => told.add(d)); });
    groups.forEach((x, i) => { if (x.skip) return; const days = x.D === 'rest' ? ALL7.filter((d) => !told.has(d)) : [...new Set(x.D)].sort(); const sh = new Set(); let all = !x.P;
      (x.P || []).forEach((v, vi, arr) => { if (v === 'all') { all = true; return; } if (v && v.ids) { v.ids.forEach((s) => sh.add(s)); return; }
        if (typeof v === 'string') { const next = arr[vi + 1]; if (next && typeof next === 'object' && !next.ids) return; const r = ctx.part(v); if (r.note) notes.push(r.note); r.ids.forEach((s) => sh.add(s)); return; }
        let ids = ctx.inRange(v), word = v.to == null ? 'sau ' + hhmm(v.from) : v.from === 0 && v.bound === 'to' ? 'trước ' + hhmm(v.to) : hhmm(v.from) + ' đến ' + hhmm(v.to); const before = arr[vi - 1]; if (typeof before === 'string' && before !== 'all') { const only = new Set(ctx.part(before).ids); ids = ids.filter((s) => only.has(s)); }
        if (!ids.length) { ids = ctx.inRange(v, 45); notes.push(ids.length ? `giờ ${word} lệch một chút so với giờ ca` : `không ca nào nằm gọn trong ${word}`); } ids.forEach((s) => sh.add(s)); });
      ops.push({ pol: pol[i] || 1, days, shifts: all ? ctx.ids.slice() : ctx.ids.filter((s) => sh.has(s)), all: all || sh.size === ctx.ids.length }); });
    if (guess && lost) ops.length = 0; else if (guess && ops.length) notes.push('không nói ngày nào, hiểu là cả tuần');
    return { ops: ops.filter((x) => x.days.length && x.shifts.length), notes: [...new Set(notes)], left, hedge, ask, any };
  }
  function applyOps(ops, ids) {
    const neg = new Set(); ops.forEach((o) => o.pol < 0 && o.days.forEach((d) => neg.add(d)));
    const pos = ops.filter((o) => o.pol > 0), base = !pos.length || (ops[0].pol < 0 && pos.every((o) => o.days.every((d) => neg.has(d))));
    const days = ALL7.map(() => new Set(base ? ids : []));
    ops.forEach((o) => o.days.forEach((d) => o.shifts.forEach((s) => (o.pol > 0 ? days[d].add(s) : days[d].delete(s)))));
    return { days: days.map((x) => ids.filter((s) => x.has(s))), base, mixed: !base && ops[0].pol < 0 && pos.length > 0 && new Set(ops.flatMap((o) => o.days)).size < 7 };
  }
  function dayRange(ds) { const out = []; for (let i = 0; i < ds.length; i++) { let j = i; while (j + 1 < ds.length && ds[j + 1] === ds[j] + 1) j++; if (j - i >= 2) { out.push(DAYS[ds[i]] + ' đến ' + DAYS[ds[j]]); i = j; } else out.push(DAYS[ds[i]]); } return out.join(', '); }
  /** Lịch rảnh thành một câu ngắn: "T2 sáng; T4 tối; CN cả ngày". */
  function describe(days, shifts) {
    const ids = shifts.map((s) => s.id), nm = new Map(shifts.map((s) => [s.id, bareShift(s).toLowerCase()])), full = days.filter((d) => d.length === ids.length).length;
    if (days.every((d) => !d.length)) return 'Nghỉ cả tuần'; if (full === 7) return 'Rảnh cả tuần';
    const words = (list) => list.length === ids.length ? 'cả ngày' : list.map((s) => nm.get(s)).join(', ');
    const group = (sel) => { const m = new Map(); days.forEach((d, i) => { const l = sel(d); if (l.length) { const k = l.join('|'); if (!m.has(k)) m.set(k, { l, ds: [] }); m.get(k).ds.push(i); } }); return [...m.values()].map((x) => `${dayRange(x.ds)} ${words(x.l)}`).join('; '); };
    if (full >= 4) return 'Rảnh cả tuần, trừ ' + group((d) => ids.filter((s) => !d.includes(s)));
    return 'Chỉ rảnh ' + group((d) => d);
  }
  /** Đọc cả đoạn chat. pick: {số dòng: staffId} khi người dùng tự chọn người.
      Trả {lines:[{no, raw, staffId, who, level:'ok'|'check'|'bad'|'skip', text, notes, choices}], people:[{staffId, days, text, level, said}]} */
  function parseChat(text, st, opts) {
    const o = opts || {}, pick = o.pick || {}, week = o.week || st.week, shifts = st.shifts, ids = shifts.map((s) => s.id), staff = st.staff;
    const S = shifts.map((s) => ({ id: s.id, a: s.start, b: shiftEnd(s), part: partOf(s), f: fold(bareShift(s)) }));
    const dates = new Map(ALL7.map((d) => [dm(addDays(week, d)), d]));
    const own = []; shifts.forEach((s) => { const w = bareShift(s).toLowerCase().split(' '); if (!DICT.some((e) => e.kind === 'P' && e.a.join(' ') === w.join(' ')) && w.every((x) => /^[\p{L}\d]+$/u.test(x))) { own.push({ kind: 'P', val: { ids: [s.id] }, a: w, f: w.map(fold) }); if (/^\d+$/.test(w[0]) || w[0].length < 3) { own.pop(); own.push({ kind: 'P', val: { ids: [s.id] }, a: ['ca', ...w], f: ['ca', ...w.map(fold)] }); } } });
    const ctx = { ids, dates, dict: own.concat(DICT).sort((x, y) => y.a.length - x.a.length),
      part(v) { const w = fold(PARTS[v] || 'trưa'); let r = S.filter((s) => (' ' + s.f + ' ').includes(' ' + w + ' ')); if (r.length) return { ids: r.map((s) => s.id) }; if (v === 'trua') { r = S.filter((s) => s.part === 'chieu'); return { ids: r.map((s) => s.id), note: 'quán không có ca trưa, hiểu là ca chiều' }; } r = S.filter((s) => s.part === v); return { ids: r.map((s) => s.id), note: r.length ? null : `quán không có ca ${PARTS[v]}` }; },
      inRange(v, slack) { const k = slack || 0; return S.filter((s) => s.a >= v.from - k && (v.to == null || s.b <= v.to + k)).map((s) => s.id); } };
    const lines = [], who = new Map(); let carry = null;
    String(text == null ? '' : text).slice(0, LIMIT.text).normalize('NFC').split(/\r?\n/).slice(0, LIMIT.lines).forEach((raw0, no) => {
      const raw = raw0.trim(); if (!raw) return; const L = { no, raw: raw.slice(0, 500), staffId: null, who: '', level: 'bad', text: '', notes: [], choices: [] }; lines.push(L);
      if (/^\[[^\]]*\]$/.test(raw)) { L.level = 'skip'; L.notes.push('không có chữ nào về lịch'); return; }
      let s = stripStamp(raw.slice(0, 500)), tk, name = null, unknown = null, body;
      if (/^[^\p{L}\d]*$/u.test(s) || /^\d{1,2}:\d{2}$/.test(s.trim())) { L.level = 'skip'; L.notes.push('không có chữ nào về lịch'); return; }
      const c = /^([^:：]{1,60}?)\s*[:：]\s*(.*)$/u.exec(s), clock = c && /\d$/.test(c[1]) && /^\d{2}/.test(c[2]);
      if (c && !clock) { let lt = tokenize(c[1].replace(/<[^>]*>/g, ' ')).filter((t) => t.k !== 'junk'); while (lt.length && ['em', 'bạn', 'chị', 'anh', '@', 'be', 'bé'].includes(lt[0].a) && lt.length > 1) lt.shift(); const hit = nameAt(lt, 0, staff), known = lt.length && (lt[0].k !== 'w' || phraseAt(lt, 0, ctx.dict));
        if (hit) { name = hit; body = tokenize(lt.slice(hit.n).map((t) => t.raw).filter((x) => !/^\d/.test(x)).join(' ') + ' ' + c[2]); } else if (!known) { unknown = clean(c[1]); body = tokenize(c[2]); } }
      if (!body) { tk = tokenize(s); let i = 0; while (i < tk.length - 1 && (['em', 'e', 'bạn', 'chị', 'anh', 'bé', '@', 'là', 'mình', 'dạ'].includes(tk[i].a) || tk[i].k === 'junk')) i++; let hit = nameAt(tk, i, staff);
        if (hit && hit.n === 1 && tk[i].a === tk[i].f) { const e = phraseAt(tk, i, ctx.dict), exact = hit.people.some((p) => p.name.toLowerCase().split(' ').includes(tk[i].a)); if (e && e.kind !== 'F' && !exact && !(tk[i + 1] && tk[i + 1].k === 'w')) hit = null; }
        if (hit) { name = hit; body = tk.slice(i + hit.n); if (body[0] && (body[0].k === 'dash' || body[0].k === 'sep' || body[0].k === 'junk')) body.shift(); }
        else if (tk[i] && tk[i].k === 'w' && /^\p{Lu}/u.test(tk[i].raw) && !phraseAt(tk, i, ctx.dict)) { let n = 1; while (tk[i + n] && tk[i + n].k === 'w' && /^\p{Lu}/u.test(tk[i + n].raw) && !phraseAt(tk, i + n, ctx.dict)) n++; unknown = tk.slice(i, i + n).map((t) => t.raw).join(' '); body = tk.slice(i + n); } else body = tk; }
      while (body.length && body[0].k === 'T' && body.length === 1) body = [];
      if (pick[no]) { const p = staff.find((x) => x.id === pick[no]); if (p) { name = { people: [p] }; unknown = null; } }
      let person = null; const nm = (p) => shortNames(staff)[staff.indexOf(p)];
      if (name && name.people.length === 1) { person = name.people[0]; carry = person; }
      else if (name) { L.who = clean(name.people[0].name).split(' ').pop(); L.choices = name.people.map((p) => p.id); L.notes.push(`có ${name.people.length} người tên giống nhau, chọn đúng người`); carry = null; }
      else if (unknown) { L.who = unknown; L.unknown = unknown; L.notes.push(`không có ai tên "${unknown}" trong danh sách nhân viên`); carry = null; }
      else if (carry) { person = carry; L.follow = true; }
      else L.notes.push('không thấy tên người gửi');
      if (person) { L.staffId = person.id; L.who = nm(person); }
      const r = readBody(body, ctx);
      if (person && !body.length) { L.level = 'skip'; L.notes.push('tên người gửi cho các dòng dưới'); return; }
      if (!r.ops.length) { L.ops = []; if (person || !name && !unknown) { if (!r.any && !r.ask) { L.level = 'skip'; L.notes = ['không nói gì về ngày hay ca']; return; } } L.notes.push(...r.notes, r.any ? 'không đọc ra ngày hoặc ca nào' : 'không nói ngày hay ca nào'); return; }
      const got = applyOps(r.ops, ids); L.text = describe(got.days, shifts); L.ops = r.ops; L.notes.push(...r.notes);
      if (!person) return;
      const others = r.left.filter((x) => staff.some((p) => p !== person && p.name.split(' ').includes(x)));
      if (others.length) L.notes.push(`có nhắc tới ${listVi(others)}, xem có đúng người không`);
      const odd = r.left.filter((x) => !others.includes(x) && !person.name.split(' ').includes(x)); if (odd.length) L.notes.push(`chưa hiểu: "${odd.slice(0, 6).join(' ')}"`);
      if (r.hedge) L.notes.push('người gửi có vẻ chưa chắc hoặc muốn đổi'); if (r.ask) L.notes.push('đây là câu hỏi nên chưa dùng'); if (got.mixed) L.notes.push('các ngày không nhắc tới coi như không rảnh');
      L.level = r.ask && !(o.force || {})[no] ? 'bad' : L.notes.length ? 'check' : 'ok'; if (L.follow) L.notes.push('nối với tên ở dòng trên');
      if (L.level === 'bad') { L.canForce = true; return; }
      if (!who.has(person.id)) who.set(person.id, { ops: [], lines: [] }); const w = who.get(person.id); w.ops.push(...r.ops); w.lines.push(L);
    });
    const people = [...who].map(([staffId, w]) => { const got = applyOps(w.ops, ids); return { staffId, days: got.days, text: describe(got.days, shifts), level: w.lines.some((l) => l.level === 'check') ? 'check' : 'ok', said: w.lines.map((l) => l.raw).join(' / ').slice(0, 300), lines: w.lines.map((l) => l.no) }; });
    return { lines, people, count: { ok: lines.filter((l) => l.level === 'ok').length, check: lines.filter((l) => l.level === 'check').length, bad: lines.filter((l) => l.level === 'bad').length, skip: lines.filter((l) => l.level === 'skip').length } };
  }

  // ---------- Gửi ra ngoài ----------
  function personShifts(st, id, week) { const C = current(st, week); return (C.mine.get(id) || []).slice().sort((a, b) => a.a - b.a).map((s) => ({ key: s.key, d: s.d, date: addDays(C.M.week, s.d), shift: C.M.S[s.si].src, role: s.role, roleName: roleName(st, s.role), min: s.dur, a: s.a, b: s.b })); }
  const span = (s) => hhmm(s.start) + ' đến ' + hhmm(s.end) + (s.end <= s.start ? ' hôm sau' : '');
  /** Tin nhắn riêng cho từng người. */
  function personText(st, id, opts) {
    const o = opts || {}, i = st.staff.findIndex((p) => p.id === id); if (i < 0) return ''; const list = personShifts(st, id), min = list.reduce((a, x) => a + x.min, 0), nm = shortNames(st.staff)[i];
    if (!list.length) return `${nm} ơi, tuần ${weekLabel(st.week)} bạn không có ca nào.`;
    return [`${nm} ơi, lịch làm tuần ${weekLabel(st.week)}${st.shop ? ' tại ' + st.shop : ''}:`, ...list.map((x) => `${DAYS[x.d]} ${dm(x.date)}: ${lowShift(x.shift)}, ${span(x.shift)}, ${x.roleName}`), `Tổng ${list.length} ca, ${hours(min)} giờ.` + (o.pay && st.staff[i].wage ? ` Tiền công ước tính ${money(min * st.staff[i].wage / 60)}, không phải bảng lương.` : '')].join('\n');
  }
  /** Lịch cả tuần dạng chữ cho nhóm chat. */
  function weekText(st) {
    const nm = new Map(st.staff.map((p, i) => [p.id, shortNames(st.staff)[i]])), W = weekOf(st), out = [`LỊCH LÀM TUẦN ${weekLabel(st.week)}${st.shop ? ', ' + st.shop : ''}`];
    for (let d = 0; d < 7; d++) { const rows = []; st.shifts.forEach((s) => { const bits = []; st.roles.forEach((r) => { const n = s.need[r.id][d]; if (!n) return; const ppl = []; let miss = 0; for (let k = 0; k < n; k++) { const c = W.cells[slotKey(d, s.id, r.id, k)]; if (c) ppl.push(nm.get(c.s)); else miss++; } if (miss) ppl.push(`CÒN THIẾU ${miss}`); bits.push(`${r.name.toLowerCase()} ${ppl.join(', ')}`); }); if (bits.length) rows.push(`- ${bareShift(s)} (${hhmm(s.start)} đến ${hhmm(s.end)}): ${bits.join('; ')}`); }); if (rows.length) out.push('', `${DAYS_LONG[d]} ${dm(addDays(st.week, d))}`, ...rows); }
    return out.join('\n');
  }
  const te = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
  function foldLine(s) { const out = []; let cur = '', n = 0; for (const ch of s) { const b = te ? te.encode(ch).length : 3; if (n + b > 73) { out.push(cur); cur = ' '; n = 1; } cur += ch; n += b; } out.push(cur); return out.join('\r\n'); }
  const icsText = (s) => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  /** File lịch .ics cho một người. Giờ Việt Nam (UTC+7) được đổi sang giờ UTC. */
  function ics(st, id) {
    const z = (iso, m) => new Date(toUTC(iso) + (m - 420) * 6e4).toISOString().replace(/[-:]|\.\d{3}/g, ''), out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Xep Ca//VI', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    personShifts(st, id).forEach((x) => { const e = shiftEnd(x.shift); out.push('BEGIN:VEVENT', `UID:${x.date}-${x.shift.id}-${x.role}-${id}@xep-ca`, `DTSTAMP:${z(st.week, 420)}`, `DTSTART:${z(x.date, x.shift.start)}`, `DTEND:${z(x.date, e)}`, `SUMMARY:${icsText(`Đi làm: ${lowShift(x.shift)}, ${x.roleName}`)}`); if (st.shop) out.push(`LOCATION:${icsText(st.shop)}`); out.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsText('Sắp tới ca làm'), 'TRIGGER:-PT60M', 'END:VALARM', 'END:VEVENT'); });
    out.push('END:VCALENDAR'); return out.map(foldLine).join('\r\n') + '\r\n';
  }
  /** Bảng cho Excel: lịch ở trên, giờ và tiền ước tính ở dưới. */
  function sheetRows(st) {
    const nm = new Map(st.staff.map((p) => [p.id, p.name])), W = weekOf(st), T = totals(st), rows = [['Ca', 'Giờ', 'Việc', ...DAYS.map((d, i) => d + ' ' + dm(addDays(st.week, i)))]];
    st.shifts.forEach((s) => st.roles.forEach((r) => { const n = Math.max(...s.need[r.id]); for (let k = 0; k < n; k++) rows.push([bareShift(s), hhmm(s.start) + ' - ' + hhmm(s.end), r.name, ...DAYS.map((_, d) => { if (k >= s.need[r.id][d]) return ''; const c = W.cells[slotKey(d, s.id, r.id, k)]; return c ? nm.get(c.s) : 'CÒN THIẾU'; })]); }));
    rows.push([], ['Người', 'Số ca', 'Số giờ', 'Ca tối và cuối tuần', 'Lương một giờ', 'Tiền công ước tính']); T.rows.forEach((r) => rows.push([r.full, r.shifts, Math.round(r.min / 6) / 10, r.hard, r.wage, r.pay]));
    rows.push(['Cộng', '', Math.round(T.min / 6) / 10, '', '', T.pay], [], ['Tiền công chỉ là ước tính từ số giờ xếp, không phải bảng lương. Chưa tính phụ cấp đêm, lễ, tăng ca.']); if (st.shop) rows.push([st.shop, 'Tuần ' + weekLabel(st.week)]); return rows;
  }
  /** Chép lịch đã xếp sang tuần sau. Lịch rảnh không chép vì mỗi tuần mỗi khác. */
  function copyNext(st) { const to = addDays(st.week, 7), cells = {}; const src = weekOf(st).cells; for (const k in src) cells[k] = { s: src[k].s, lock: src[k].lock }; const old = st.weeks[to]; const weeks = Object.assign({}, st.weeks, { [to]: { avail: old ? old.avail : {}, cells } }); return Object.assign({}, st, { week: to, weeks }); }

  /** Dữ liệu mẫu, người và quán đều bịa. */
  function sample(week) {
    const st = emptyState(week); st.sample = true; st.shop = 'Quán Mẫu';
    st.shifts[0].need.pv = [1, 1, 1, 1, 1, 1, 1]; st.shifts[1].need.tn = [0, 0, 0, 0, 0, 0, 0]; st.shifts[1].need.pv = [1, 1, 1, 1, 1, 2, 1]; st.shifts[2].need = { pc: [1, 1, 1, 1, 1, 1, 1], pv: [1, 1, 1, 1, 2, 2, 1], tn: [1, 1, 1, 1, 1, 1, 1] };
    [['Lan', 'pc pv', 28000, 12, 24], ['Minh', 'pc', 30000, 20, 40], ['Hà', 'pv tn', 26000, 12, 28], ['Tú', 'pc pv', 28000, 8, 24], ['Khoa', 'pv', 25000, 8, 30], ['Vy', 'tn pv', 27000, 16, 36], ['Phúc', 'pc', 30000, 16, 36], ['Bảo Ngọc', 'pv', 24000, 0, 20, true], ['Thảo', 'tn', 27000, 16, 40], ['Duy', 'pv', 25000, 8, 24], ['Quân', 'pv tn', 26000, 12, 36], ['My', 'pv', 24000, 0, 20]]
      .forEach(([name, roles, wage, minH, maxH, minor], i) => st.staff.push({ id: 'p' + (i + 1), name, roles: roles.split(' '), wage, minH, maxH, off: name === 'Thảo' ? [6] : [], minor: !!minor, mark: i }));
    st.weeks[week] = { avail: {}, cells: {} }; const r = parseChat(SAMPLE_CHAT, st); r.people.forEach((p) => { st.weeks[week].avail[p.staffId] = { days: p.days, said: p.said }; });
    st.weeks[week].cells = solve(st).cells; return st;
  }
  const SAMPLE_CHAT = ['Lan: T2 sáng, T3 tối, T5 cả ngày, T6 chiều tối, CN cả ngày', 'Minh bận thứ 3', 'Hà rảnh t2-t6 chiều, cuối tuần cả ngày', 'Tú off thứ 7', 'Khoa: tối nào cũng được ạ, trừ T4', 'Vy bận sáng t3, t5', 'Phúc: em xin nghỉ T5', 'Ngọc: thứ 7, cn cả ngày, t4 chiều', 'Thảo rảnh cả tuần trừ tối T5', 'Duy: T2 T4 T6 cả ngày, T7 tối', 'My: t3 5 7 sáng chiều'].join('\n');

  return { DAYS, DAYS_LONG, PARTS, LIMIT, RULES, SAMPLE_CHAT, fold, clean, money, hhmm, hours, parseTime, addDays, mondayOf, toUTC, dm, weekLabel, listVi, shiftEnd, partOf, touchesNight, bareShift, lowShift, shiftDay, span, shortNames, initials, roleCodes, slotKey, slotsOf, emptyState, normalize, cleanWeek, weekOf, solve, violations, tryPut, fitMap, explain, replacements, totals, parseChat, describe, personShifts, personText, weekText, ics, sheetRows, copyNext, sample };
});
