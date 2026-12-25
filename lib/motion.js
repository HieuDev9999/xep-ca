/* motion.js: bộ chuyển động nhỏ dùng Web Animations API. MIT.
   Nội dung luôn hiện sẵn trong HTML/CSS; ở đây chỉ thêm chuyển động, nên JS lỗi thì trang vẫn dùng được.
   Tôn trọng "giảm chuyển động" của hệ điều hành. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(root); else root.Motion = make(root); })(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const mq = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : { matches: true };
  const off = () => mq.matches || !root.Element || !root.Element.prototype.animate;
  // Đường cong lò xo thật (tắt dần), trả về chuỗi linear() dùng làm easing.
  function spring(bounce) {
    const z = 1 - Math.min(0.9, Math.max(0, bounce == null ? 0.25 : bounce)), w = 11, pts = [];
    for (let i = 0; i <= 40; i++) { const t = (i / 40) * (z < 1 ? 1.15 : 1), wd = w * Math.sqrt(Math.max(1e-6, 1 - z * z));
      const v = z >= 1 ? 1 - Math.exp(-w * t) * (1 + w * t) : 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t)); pts.push(i === 40 ? 1 : +v.toFixed(4)); }
    return `linear(${pts.join(',')})`;
  }
  const okLinear = !!(root.CSS && root.CSS.supports && root.CSS.supports('animation-timing-function', 'linear(0,1)'));
  const ease = { out: 'cubic-bezier(.16,1,.3,1)', inOut: 'cubic-bezier(.65,0,.35,1)', spring: okLinear ? spring(0.25) : 'cubic-bezier(.34,1.4,.64,1)', soft: okLinear ? spring(0.05) : 'cubic-bezier(.16,1,.3,1)' };
  const done = { finished: Promise.resolve(), cancel() {}, finish() {}, pause() {}, play() {} };
  /** Chạy một lần; trả Animation. Khi giảm chuyển động thì bỏ qua. */
  function run(el, frames, opts) { if (!el || off()) return done; return el.animate(frames, Object.assign({ duration: 600, easing: ease.out, fill: 'backwards' }, opts)); }
  /** Cho một nhóm hiện lần lượt. */
  function stagger(els, frames, opts) { const o = Object.assign({ each: 45, delay: 0 }, opts), each = o.each; delete o.each; return Array.from(els).map((el, i) => run(el, frames, Object.assign({}, o, { delay: o.delay + Math.min(i, 24) * each }))); }
  /** Hiện khi cuộn tới: observe('.card', [{opacity:0, translate:'0 24px'}, {opacity:1, translate:'0 0'}]) */
  function onView(els, fn, opts) {
    const list = typeof els === 'string' ? document.querySelectorAll(els) : els;
    if (off() || !root.IntersectionObserver) return () => {};
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); fn(e.target); } }), Object.assign({ threshold: 0.15 }, opts));
    Array.from(list).forEach((e) => io.observe(e)); return () => io.disconnect();
  }
  /** FLIP: ghi vị trí trước, đổi DOM, rồi trượt mượt sang chỗ mới. Phần tử cần data-flip="khóa". */
  function flip(box, change, opts) {
    if (off() || !box) { change(); return; }
    const at = new Map(); box.querySelectorAll('[data-flip]').forEach((e) => at.set(e.dataset.flip, e.getBoundingClientRect())); change();
    box.querySelectorAll('[data-flip]').forEach((e) => { const a = at.get(e.dataset.flip), b = e.getBoundingClientRect(); const o = Object.assign({ duration: 520, easing: ease.soft }, opts);
      if (!a) run(e, [{ opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1 }], o); else if (Math.abs(a.left - b.left) + Math.abs(a.top - b.top) > 1) run(e, [{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px)` }, { transform: 'none' }], o); });
  }
  /** Số chạy tới giá trị mới. fmt: hàm định dạng. */
  function count(el, to, fmt, ms) {
    const f = fmt || ((n) => Math.round(n).toLocaleString('vi-VN')), from = Number(el.dataset.v || 0); el.dataset.v = to; if (el._raf) cancelAnimationFrame(el._raf);
    if (off() || from === to || !root.requestAnimationFrame) { el.textContent = f(to); return; }
    const t0 = performance.now(), d = ms || 700, step = (t) => { const p = Math.min(1, Math.max(0, (t - t0) / d)), k = 1 - Math.pow(1 - p, 4); el.textContent = f(p === 1 ? to : from + (to - from) * k); if (p < 1) el._raf = requestAnimationFrame(step); }; el._raf = requestAnimationFrame(step);
  }
  /** Đổi cảnh bằng View Transitions khi trình duyệt có. */
  function scene(change) { if (off() || !document.startViewTransition) { change(); return Promise.resolve(); } const v = document.startViewTransition(change); v.ready.catch(() => {}); return v.finished.catch(() => {}); }
  return { run, stagger, onView, flip, count, scene, spring, ease, get reduced() { return off(); } };
});
