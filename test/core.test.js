'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const C = require('../core.js'), P = require('../poster.js'), X = require('../lib/xlsx-lite.js');
const WEEK = '2026-12-28';

// ---------- Công cụ kiểm: viết độc lập với core.js để không tự chấm bài mình ----------
function rng(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function instance(seed, o) {
  const { staff, shifts, cap, days = 7, avail = 0.6 } = o, r = rng(seed), roles = ['pc', 'pv', 'tn'], T = [[390, 720], [720, 1050], [1050, 1350], [1320, 360]].slice(0, shifts), st = C.emptyState(WEEK);
  st.shifts = T.map(([start, end], i) => ({ id: 's' + i, name: 'Ca ' + i, start, end, need: Object.fromEntries(roles.map((x) => [x, Array.from({ length: 7 }, (_, d) => (d < days ? Math.floor(r() * (cap + 0.01)) : 0))])) }));
  st.staff = Array.from({ length: staff }, (_, i) => { const minH = Math.floor(r() * 10); return { id: 'p' + i, name: 'N' + i, roles: roles.filter(() => r() < 0.6), wage: 25000, minH, maxH: 10 + Math.floor(r() * 30), off: r() < 0.3 ? [Math.floor(r() * 7)] : [], minor: r() < 0.2, mark: i }; });
  st.rules = { rest: [0, 8, 10, 12][Math.floor(r() * 4)], perDay: 1 + Math.floor(r() * 2), consec: 2 + Math.floor(r() * 5), silent: r() < 0.2 ? 'skip' : 'free' };
  const av = {}; st.staff.forEach((p) => { if (r() < 0.8) av[p.id] = { days: Array.from({ length: 7 }, () => st.shifts.filter(() => r() < avail).map((s) => s.id)) }; });
  st.weeks[WEEK] = { avail: av, cells: {} };
  if (r() < 0.3) { const prev = { avail: {}, cells: {} }; st.staff.forEach((p) => { for (let d = 4; d < 7; d++) if (r() < 0.5) prev.cells[`${d}|s${shifts - 1}|pv|${p.id.slice(1) % 9}`] = { s: p.id, lock: false }; }); st.weeks[C.addDays(WEEK, -7)] = prev; }
  return st;
}
/** Trả danh sách lỗi của một lịch, tính từ đầu theo giờ tuyệt đối. */
function broken(st, cells) {
  const bad = [], W = st.weeks[WEEK], S = Object.fromEntries(st.shifts.map((s) => [s.id, s])), len = (s) => (s.end > s.start ? s.end - s.start : s.end + 1440 - s.start), by = {};
  const prev = (st.weeks[C.addDays(WEEK, -7)] || { cells: {} }).cells; const add = (key, c, off) => { const [d, sid, role] = key.split('|'), s = S[sid], day = +d + off; (by[c.s] = by[c.s] || []).push({ key, day, role, sid, a: day * 1440 + s.start, b: day * 1440 + s.start + len(s), now: off === 0 }); };
  for (const k in prev) add(k, prev[k], -7); for (const k in cells) add(k, cells[k], 0);
  for (const p of st.staff) { const l = (by[p.id] || []).sort((x, y) => x.a - y.a), mine = l.filter((x) => x.now), days = new Set(l.map((x) => x.day));
    if (mine.reduce((a, x) => a + (x.b - x.a), 0) > p.maxH * 60) bad.push(p.id + ' quá giờ');
    for (const x of mine) { if (!p.roles.includes(x.role)) bad.push(x.key + ' sai việc'); if (p.off.includes(x.day)) bad.push(x.key + ' ngày nghỉ'); const a = W.avail[p.id]; if (a ? !a.days[x.day].includes(x.sid) : st.rules.silent === 'skip') bad.push(x.key + ' không rảnh');
      if (p.minor) for (let m = x.a; m < x.b; m += 30) { const h = ((m % 1440) + 1440) % 1440; if (h >= 1320 || h < 360) { bad.push(x.key + ' trẻ em làm đêm'); break; } }
      if (mine.filter((y) => y.day === x.day).length > st.rules.perDay) bad.push(x.key + ' quá số ca một ngày');
      for (const y of l) if (y !== x) { if (y.a < x.b && x.a < y.b) bad.push(x.key + ' trùng giờ'); else if (y.day !== x.day && Math.max(x.a, y.a) - Math.min(x.b, y.b) < st.rules.rest * 60) bad.push(x.key + ' thiếu giờ nghỉ'); }
      let n = 1; while (days.has(x.day - n)) n++; let m = 1; while (days.has(x.day + m)) m++; if (n + m - 1 > st.rules.consec) bad.push(x.key + ' quá ngày liền'); } }
  return bad;
}
const read = (text, st) => C.parseChat(text, st || C.sample(WEEK));
const one = (text, st) => { const r = read(text, st), p = r.people[0]; return { level: r.lines[0].level, text: r.lines[0].text, who: r.lines[0].who, notes: r.lines[0].notes.join('; '), days: p && p.days }; };

// ---------- Xếp lịch ----------
test('600 bài ngẫu nhiên: không lịch nào phạm ràng buộc cứng', () => {
  for (let s = 1; s <= 600; s++) { const st = instance(s, { staff: 3 + (s % 28), shifts: 3 + (s % 2), cap: 2 }), r = C.solve(st); assert.deepEqual(broken(st, r.cells), [], 'bài ' + s); assert.equal(Object.keys(r.cells).length + r.holes, C.slotsOf(st).length); }
});
test('60 bài nhỏ: số chỗ lấp được bằng đúng cách duyệt hết mọi khả năng', () => {
  let n = 0; for (let s = 1; n < 60; s++) { const st = instance(s, { staff: 3, shifts: 3, cap: 1, days: 3, avail: 0.7 }), slots = C.slotsOf(st); if (slots.length < 4 || slots.length > 8) continue; n++;
    let best = 99; const cells = {}; const go = (i, miss) => { if (miss >= best) return; if (i === slots.length) { best = miss; return; } for (const p of st.staff) { cells[slots[i].key] = { s: p.id }; if (!broken(st, cells).length) go(i + 1, miss); delete cells[slots[i].key]; } go(i + 1, miss + 1); }; go(0, 0);
    const r = C.solve(st); assert.equal(r.holes, best, 'bài ' + s); assert.equal(r.proven, true); }
});
test('30 người x 84 chỗ xếp xong dưới 300 ms', () => {
  const st = instance(4, { staff: 30, shifts: 3, cap: 2 }); st.shifts.forEach((s) => { s.need = { pc: Array(7).fill(1), pv: Array(7).fill(2), tn: Array(7).fill(1) }; }); st.staff.forEach((p) => { p.maxH = 24; });
  assert.equal(C.slotsOf(st).length, 84); C.solve(st); const t = performance.now(); C.solve(st); const ms = performance.now() - t; assert.ok(ms < 300, ms + ' ms');
});
test('cùng dữ liệu luôn ra cùng một lịch', () => { const st = instance(77, { staff: 14, shifts: 3, cap: 2 }); assert.deepEqual(C.solve(st), C.solve(JSON.parse(JSON.stringify(st)))); });
test('ô đã ghim giữ nguyên khi xếp lại, kể cả khi ô đó đang vướng', () => {
  const st = C.sample(WEEK), key = '5|s3|pc|0'; st.weeks[WEEK].cells[key] = { s: 'p1', lock: true }; const r = C.solve(st); assert.deepEqual(r.cells[key], { s: 'p1', lock: true });
  st.weeks[WEEK].cells = r.cells; const v = C.violations(st); assert.match(v[key].join(), /Lan xin nghỉ T7/);
});
test('chỉ lấp chỗ trống: người đã xếp không ai bị đổi', () => {
  const st = C.sample(WEEK), W = st.weeks[WEEK], keep = JSON.parse(JSON.stringify(W.cells)); const gone = Object.keys(keep).filter((k) => keep[k].s === 'p9').slice(0, 2); gone.forEach((k) => { delete W.cells[k]; delete keep[k]; });
  const r = C.solve(st, { keep: 'all' }); for (const k in keep) assert.equal(r.cells[k].s, keep[k].s); assert.ok(Object.keys(r.cells).length >= Object.keys(keep).length + 2); assert.equal(broken(st, r.cells).length, 0);
});
test('chia đều giờ và đều ca tối, cuối tuần khi mọi người như nhau', () => {
  const st = C.emptyState(WEEK); st.shifts.forEach((s) => { s.need = { pc: Array(7).fill(0), pv: Array(7).fill(1), tn: Array(7).fill(0) }; s.end = (s.start + 300) % 1440; });
  st.staff = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ id: 'p' + i, name: 'N' + i, roles: ['pv'], wage: 1, minH: 0, maxH: 40, off: [], minor: false, mark: i })); st.weeks[WEEK] = { avail: {}, cells: {} };
  const r = C.solve(st); assert.equal(r.holes, 0); st.weeks[WEEK].cells = r.cells; const T = C.totals(st).rows; assert.deepEqual(new Set(T.map((x) => x.min)), new Set([900])); const h = T.map((x) => x.hard); assert.ok(Math.max(...h) - Math.min(...h) <= 1, h.join());
});
test('đêm chủ nhật tuần trước chặn ca sáng thứ hai tuần này', () => {
  const st = C.emptyState(WEEK); st.staff = [{ id: 'a', name: 'An', roles: ['pc', 'pv', 'tn'], wage: 0, minH: 0, maxH: 48, off: [], minor: false, mark: 0 }]; st.weeks[C.addDays(WEEK, -7)] = { avail: {}, cells: { '6|s3|pc|0': { s: 'a', lock: false } } }; st.weeks[WEEK] = { avail: {}, cells: {} };
  assert.match(C.tryPut(st, '0|s1|pc|0', 'a').join(), /cuối tuần trước 8 giờ/); assert.deepEqual(C.tryPut(st, '0|s2|pc|0', 'a'), []);
});
test('dưới 18 tuổi: không vào ca chạm 22 giờ đến 6 giờ', () => {
  const st = C.sample(WEEK); assert.match(C.tryPut(st, '6|s3|pv|0', 'p8').join(), /dưới 18 tuổi/); st.shifts[2].end = 22 * 60; assert.doesNotMatch(C.tryPut(st, '6|s3|pv|0', 'p8').join(), /dưới 18/);
  assert.equal(C.touchesNight({ start: 1320, end: 360 }), true); assert.equal(C.touchesNight({ start: 360, end: 1320 }), false);
});

// ---------- Lời giải thích ----------
test('chỗ trống được giải thích bằng lời, nêu tên và lý do', () => {
  const st = C.emptyState(WEEK), p = (id, name, roles, maxH) => ({ id, name, roles, wage: 0, minH: 0, maxH, off: [], minor: false, mark: 0 }); st.staff = [p('a', 'Lan', ['pc'], 24), p('b', 'Tú', ['pc'], 40), p('c', 'Hà', ['pv'], 40), p('d', 'My', ['pv'], 40)];
  st.shifts = [{ id: 's3', name: 'Tối', start: 1020, end: 1380, need: { pc: [1, 1, 1, 1, 0, 1, 0], pv: Array(7).fill(0), tn: Array(7).fill(0) } }]; const all = Array.from({ length: 7 }, () => ['s3']), tu = all.map((x, d) => (d === 5 ? [] : x));
  st.weeks[WEEK] = { avail: { a: { days: all }, b: { days: tu } }, cells: Object.fromEntries([0, 1, 2, 3].map((d) => [`${d}|s3|pc|0`, { s: 'a', lock: false }])) };
  const [h] = C.explain(st); assert.equal(h.text, 'Tối T7 thiếu 1 pha chế: Lan đã đủ 24 giờ, Tú xin nghỉ T7, còn lại không biết pha chế.');
});
test('không ai biết việc đó thì nói thẳng và gợi ý thêm người', () => { const st = C.sample(WEEK); st.staff.forEach((p) => { p.roles = p.roles.filter((r) => r !== 'pc'); }); st.weeks[WEEK].cells = {}; const h = C.explain(st).find((x) => x.role === 'pc'); assert.match(h.why, /chưa có ai biết pha chế/); assert.match(h.fix, /Thêm người/); });
test('gợi ý gỡ là thật: làm theo thì người đó nhận được', () => { const st = C.sample(WEEK), h = C.explain(st)[0]; assert.match(h.fix, /2 ca một ngày thì Minh/); st.rules.perDay = 2; assert.deepEqual(C.tryPut(st, h.key, 'p2'), []); });
test('ai thay được: người đứng đầu nhận được thật, đổi vòng không vướng gì', () => {
  let swaps = 0; for (let s = 1; s <= 60; s++) { const st = instance(s, { staff: 12, shifts: 3, cap: 1.5 }); st.weeks[WEEK].cells = C.solve(st).cells; const cells = st.weeks[WEEK].cells; for (const key of Object.keys(cells).slice(0, 6)) { const R = C.replacements(st, key); R.list.filter((x) => x.ok).forEach((x) => assert.deepEqual(broken(st, Object.assign({}, cells, { [key]: { s: x.id } })), [])); R.swaps.forEach((x) => { swaps++; assert.deepEqual(broken(st, Object.assign({}, cells, { [key]: { s: x.p }, [x.key]: { s: x.q } })), []); }); } } assert.ok(swaps > 20);
});
test('quá giờ chỉ báo ở ca làm vượt mức, không báo cả tuần', () => { const st = C.sample(WEEK); st.staff[1].maxH = 28; const v = C.violations(st); assert.equal(Object.keys(v).length, 1); assert.match(Object.values(v)[0][0], /đang xếp 32,5 giờ, quá mức 28 giờ/); });

// ---------- Đọc tin nhắn ----------
test('bốn kiểu câu trong đề bài', () => {
  assert.deepEqual(one('Lan: T2 sáng, T4 tối, CN cả ngày').days, [['s1'], [], ['s3'], [], [], [], ['s1', 's2', 's3']]);
  assert.equal(one('Minh bận thứ 3').text, 'Rảnh cả tuần, trừ T3 cả ngày'); assert.equal(one('Hà rảnh t2-t6 chiều').text, 'Chỉ rảnh T2 đến T6 chiều'); assert.equal(one('Tú off cuối tuần').text, 'Rảnh cả tuần, trừ T7, CN cả ngày');
  for (const t of ['Lan: T2 sáng, T4 tối, CN cả ngày', 'Minh bận thứ 3', 'Hà rảnh t2-t6 chiều', 'Tú off cuối tuần']) assert.equal(one(t).level, 'ok', t);
});
test('viết tắt, không dấu, nhiều cách nói', () => {
  const T = { 'lan ban t3 toi, t5 sang': 'Rảnh cả tuần, trừ T3 tối; T5 sáng', 'Minh: t2 toi t6 ranh chieu': 'Chỉ rảnh T2 đến T6 chiều', 'ha: t2,4,6 toi': 'Chỉ rảnh T2, T4, T6 tối', 'Hà: T246 tối, T357 sáng': 'Chỉ rảnh T2, T4, T6 tối; T3, T5, T7 sáng', 'Tu ban t3': 'Rảnh cả tuần, trừ T3 cả ngày',
    'Lan: em bận T3 với tối T5 nha chị': 'Rảnh cả tuần, trừ T3 cả ngày; T5 tối', 'Duy: sáng T2 T3 chiều T4': 'Chỉ rảnh T2, T3 sáng; T4 chiều', 'Duy: thứ hai, ba, năm sáng; thứ bảy tối': 'Chỉ rảnh T2, T3, T5 sáng; T7 tối', 'Quân: rảnh hết trừ sáng T2 và chiều T5': 'Rảnh cả tuần, trừ T2 sáng; T5 chiều',
    'Quân: T2 sáng, còn lại bận': 'Chỉ rảnh T2 sáng', 'Phúc không đi được thứ 6, còn lại ok hết': 'Rảnh cả tuần, trừ T6 cả ngày', 'Lan: bận T3 nhưng sáng T3 rảnh': 'Rảnh cả tuần, trừ T3 chiều, tối', 'Phúc: chỉ tối 28/12 với 30/12': 'Chỉ rảnh T2, T4 tối', 'Hà: toi ban t2': 'Rảnh cả tuần, trừ T2 cả ngày' };
  for (const k in T) { const r = one(k); assert.equal(r.text, T[k], k); assert.equal(r.level, 'ok', k); }
});
test('giờ cụ thể quy ra ca nằm gọn trong khoảng đó', () => {
  assert.equal(one('Vy: từ 17h các ngày trong tuần, cuối tuần cả ngày').text, 'Chỉ rảnh T2 đến T6 tối; T7, CN cả ngày'); assert.equal(one('My - thứ 2 đến thứ 6 trước 12h').text, 'Chỉ rảnh T2 đến T6 sáng');
  const r = one('Khoa: t2 7h-12h'); assert.equal(r.text, 'Chỉ rảnh T2 sáng'); assert.equal(r.level, 'check'); assert.match(r.notes, /lệch/); const n = one('Khoa: t2 14h-16h'); assert.equal(n.level, 'bad'); assert.match(n.notes, /không ca nào/);
});
test('chỗ chưa chắc bị đánh dấu, không lẳng lặng đoán', () => {
  assert.equal(one('Lan: chắc T3 em rảnh á').level, 'check'); assert.equal(one('Duy: T2, T3 sáng').level, 'check'); assert.equal(one('Khoa: T2, T3 bận, T4 sáng').level, 'check'); assert.equal(one('Thảo: full').level, 'check');
  for (const t of ['Quỳnh bận thứ 3', 'My: đổi ca T4 với Duy được không?', 'Thảo: ngày mai em nghỉ', 'Phúc: bận 5/2', 'T2 sáng']) { const r = read(t); assert.equal(r.lines[0].level, 'bad', t); assert.equal(r.people.length, 0, t); assert.ok(r.lines[0].notes.length, t); }
});
test('định dạng chép từ nhóm chat: giờ gửi, tên một dòng, câu xã giao', () => {
  const r = read('[24/12/2026 08:12] Lan: T2 sáng\nKhoa 08:15\nt3 sáng chiều\nDạ ok chị\n😀😀\n[Hình ảnh]\n\nMinh: bận T5'); assert.deepEqual(r.lines.map((l) => l.level), ['ok', 'skip', 'ok', 'skip', 'skip', 'skip', 'ok']); assert.deepEqual(r.people.map((p) => p.staffId), ['p1', 'p5', 'p2']);
});
test('nhiều dòng của một người được gộp', () => { const r = read('Lan: T2 sáng\nLan: thêm T5 chiều nữa ạ'); assert.equal(r.people.length, 1); assert.equal(r.people[0].text, 'Chỉ rảnh T2 sáng; T5 chiều'); });
test('hai người trùng tên thì hỏi, chọn xong mới dùng', () => {
  const st = C.sample(WEEK); st.staff[0].name = 'Nguyễn Lan'; st.staff[1].name = 'Trần Lan'; const r = read('Lan bận T3', st); assert.equal(r.lines[0].level, 'bad'); assert.deepEqual(r.lines[0].choices.sort(), ['p1', 'p2']); assert.equal(C.parseChat('Lan bận T3', st, { pick: { 0: 'p2' } }).people[0].staffId, 'p2'); assert.equal(read('Trần Lan bận T3', st).people[0].staffId, 'p2');
});
test('ca tự đặt tên cũng nhận ra', () => { const st = C.sample(WEEK); st.shifts[1].name = 'Ca gãy'; assert.equal(one('Hà: T3 gãy, T5 ca sáng', st).text, 'Chỉ rảnh T3 gãy; T5 sáng'); st.shifts[0].name = 'Ca 1'; assert.equal(one('Hà: T3 ca 1', st).text, 'Chỉ rảnh T3 1'); });
test('chữ rác, dòng dài, không có nhân viên: không sập', () => {
  const st = C.sample(WEEK), r = rng(9), abc = 'Lan T2 t3-t6 , : ; bận rảnh trừ sáng 7h 99 - /\n[]<b>?& cuối tuần còn lại đến 12:00 từ'.split(''); for (let i = 0; i < 400; i++) { let s = ''; for (let j = 0; j < 80; j++) s += abc[Math.floor(r() * abc.length)]; C.parseChat(s, st); }
  const words = 'Lan T2 t3 - t6 , ; bận rảnh trừ sáng tối 7h 25h cuối tuần còn lại đến từ 2 8 không được thứ ? CN'.split(' '); for (let i = 0; i < 800; i++) { let s = ''; for (let j = 0; j < 14; j++) s += words[Math.floor(r() * words.length)] + ' '; const x = C.parseChat(s, st); x.people.forEach((p) => assert.equal(p.days.length, 7)); }
  C.parseChat('x'.repeat(200000), st); C.parseChat(null, st); assert.equal(C.parseChat('Lan T2', C.emptyState(WEEK)).people.length, 0); assert.ok(C.parseChat('Lan: T2\n'.repeat(3000), st).lines.length <= C.LIMIT.lines);
});

// ---------- Gửi ra ngoài ----------
test('giờ và tiền ước tính tính đúng, ca qua đêm cũng đúng', () => {
  const st = C.emptyState(WEEK); st.staff = [{ id: 'a', name: 'An', roles: ['pc'], wage: 30000, minH: 0, maxH: 48, off: [], minor: false, mark: 0 }]; st.shifts = [{ id: 'n', name: 'Đêm', start: 1350, end: 375, need: { pc: [1, 0, 0, 0, 0, 0, 0], pv: Array(7).fill(0), tn: Array(7).fill(0) } }]; st.weeks[WEEK] = { avail: {}, cells: { '0|n|pc|0': { s: 'a', lock: false } } };
  const T = C.totals(st); assert.equal(T.min, 465); assert.equal(T.pay, 232500); assert.match(C.ics(st, 'a'), /DTSTART:20261228T153000Z\r\nDTEND:20261228T231500Z/); assert.match(C.personText(st, 'a', { pay: true }), /không phải bảng lương/); assert.doesNotMatch(C.personText(st, 'a'), /ước tính/);
});
test('.ics đúng cú pháp: xuống dòng, độ dài, ký tự đặc biệt', () => { const st = C.sample(WEEK); st.shop = 'Quán; "Mẫu", tầng 2\\3 ' + 'dài '.repeat(9); const t = C.ics(st, 'p1'), lines = t.split('\r\n'); assert.equal(t.replace(/\r\n/g, '').includes('\n'), false); lines.forEach((l) => assert.ok(Buffer.byteLength(l) <= 75, l)); assert.equal((t.match(/BEGIN:VEVENT/g) || []).length, C.personShifts(st, 'p1').length); assert.ok(t.replace(/\r\n /g, '').includes('LOCATION:Quán\\; "Mẫu"\\, tầng 2\\\\3')); assert.equal(new Set(t.match(/UID:.*/g)).size, C.personShifts(st, 'p1').length); });
test('file Excel mở lại đọc đúng lịch và số tiền', async () => { const st = C.sample(WEEK), rows = await X.readTable(X.writeXlsx(C.sheetRows(st), 'Tuần')); assert.equal(rows[0][3], 'T2 28/12'); assert.ok(rows.some((r) => r.includes('CÒN THIẾU'))); const lan = rows.find((r) => r[0] === 'Lan'); assert.equal(+lan[5], C.totals(st).rows[0].pay); assert.ok(rows.some((r) => /không phải bảng lương/.test(r[0] || ''))); });
test('tin cho nhóm có đủ 7 ngày, ghi chỗ thiếu, không lộ tiền', () => { const t = C.weekText(C.sample(WEEK)); C.DAYS_LONG.forEach((d) => assert.ok(t.includes(d))); assert.match(t, /CÒN THIẾU 1/); assert.doesNotMatch(t, / đ\b|công/); });
test('chép sang tuần sau: giữ lịch, bỏ lịch rảnh, không đụng tuần cũ', () => { const st = C.sample(WEEK), n = C.copyNext(st); assert.equal(n.week, '2027-01-04'); assert.deepEqual(n.weeks[n.week].cells, st.weeks[WEEK].cells); assert.deepEqual(n.weeks[n.week].avail, {}); assert.ok(st.weeks[WEEK].avail.p1); assert.equal(st.weeks['2027-01-04'], undefined); });
test('sao lưu rồi khôi phục ra y nguyên; file hỏng bị từ chối hoặc làm sạch', () => {
  const st = C.sample(WEEK), r = C.normalize(JSON.parse(JSON.stringify(st))); assert.ok(r.ok); assert.deepEqual(r.state, st); for (const x of [null, 5, 'a', [], {}, { app: 'khác' }, { app: 'xep-ca', v: 1 }, Object.assign({}, st, { v: 9 }), Object.assign({}, st, { roles: [] })]) { const b = C.normalize(x); assert.equal(b.ok, false); assert.ok(b.error.length > 10); }
  const d = JSON.parse(JSON.stringify(st)); d.staff[0].wage = 'abc'; d.staff[1].maxH = 1e9; d.staff[2].name = 'x'.repeat(5000); d.staff[3].id = '__proto__'; d.shifts[0].need.pc = 'hỏng'; d.weeks[WEEK].cells['9|s1|pc|0'] = { s: 'p1' }; d.weeks['2026-12-30'] = {}; d.week = 'bậy'; const c = C.normalize(d); assert.ok(c.ok); assert.equal(c.state.staff[0].wage, 0); assert.equal(c.state.staff[1].maxH, 84); assert.equal(c.state.staff[2].name.length, 60); assert.equal(c.state.staff.length, 11); assert.equal(c.state.weeks[WEEK].cells['9|s1|pc|0'], undefined); assert.equal(c.state.week, WEEK); C.solve(c.state);
});
test('giảm số người cần: người ở chỗ bị cắt dồn vào chỗ còn trống', () => { const st = C.sample(WEEK); st.shifts[2].need.pv[5] = 1; const w = st.weeks[WEEK].cells, who = w['5|s3|pv|1'].s; delete w['5|s3|pv|0']; const r = C.normalize(st).state; assert.equal(r.weeks[WEEK].cells['5|s3|pv|0'].s, who); assert.equal(r.weeks[WEEK].cells['5|s3|pv|1'], undefined); });
test('tên ngắn, chữ tắt, mã việc không trùng', () => { const s = ['Nguyễn Thị Lan', 'Trần Thị Lan', 'Lan Anh', 'Minh', 'Lê Văn Minh'].map((name) => ({ name })), n = C.shortNames(s); assert.equal(new Set(n).size, 5); const many = Array.from({ length: 30 }, (_, i) => ({ name: 'An ' + i })); assert.equal(new Set(C.initials(s)).size, 5); assert.equal(C.initials(many).length, 30); assert.deepEqual(Object.values(C.roleCodes([{ id: 'a', name: 'Pha chế' }, { id: 'b', name: 'Phụ chế' }])), ['PC', 'P2']); });
test('ít nhất 30 dấu hình khác nhau', () => { assert.ok(P.count >= 30); const all = Array.from({ length: P.count }, (_, i) => JSON.stringify(P.mark(i))); assert.equal(new Set(all).size, P.count); });
test('bản vẽ ảnh: đủ tên, có chỗ thiếu, không có tiền, chữ không tràn khung', () => {
  const st = C.sample(WEEK); st.staff[0].name = 'Nguyễn Hoàng Phương Uyên Thư'; const out = []; let size = 16; const ctx = { set font(v) { size = +/(\d+)px/.exec(v)[1]; }, measureText: (t) => ({ width: t.length * size * 0.56 }), fillText(t, x, y) { out.push({ t, x, y, w: this.textAlign === 'right' ? 0 : t.length * size * 0.56 }); } }; for (const k of ['fillRect', 'strokeRect', 'setLineDash', 'save', 'restore', 'translate', 'scale', 'fill']) ctx[k] = () => {};
  const L = P.draw(ctx, st, class {}); const text = out.map((x) => x.t).join('|'); assert.match(text, /Thiếu PC/); assert.match(text, /CN/); assert.doesNotMatch(text, / đ\b/); out.forEach((x) => assert.ok(x.x >= 0 && x.x + x.w <= L.w && x.y < L.h, x.t));
});
