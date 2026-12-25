/* Nạp trang vào jsdom để kiểm thử giao diện. const {window, document, errors, tick, click, type} = await load(dir) */
const { JSDOM, VirtualConsole, ResourceLoader } = require('jsdom'); const path = require('path');
module.exports.load = async function (dir, { reduced = true, before, width = 1280, height = 900 } = {}) {
  const errors = [], vc = new VirtualConsole(); vc.on('jsdomError', (e) => { if (!/Not implemented/.test(e.message)) errors.push(e.message + (e.cause ? ' ' + (e.cause.stack || e.cause) : '')); }); vc.on('error', (...a) => errors.push(a.join(' ')));
  const dom = await JSDOM.fromFile(path.join(dir, 'index.html'), { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc, beforeParse(w) {
    w.matchMedia = (q) => ({ matches: reduced && /reduce/.test(q), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    Object.defineProperty(w, 'innerWidth', { value: width, configurable: true }); Object.defineProperty(w, 'innerHeight', { value: height, configurable: true });
    for (const k of ['TextEncoder', 'TextDecoder', 'DecompressionStream', 'CompressionStream', 'Response', 'structuredClone', 'ReadableStream']) if (!w[k]) w[k] = globalThis[k];
    if (!w.crypto || !w.crypto.subtle) Object.defineProperty(w, 'crypto', { value: globalThis.crypto, configurable: true });
    w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = function () {}; w.URL.createObjectURL = (b) => { (w.__blobs = w.__blobs || []).push(b); return 'blob:test/' + w.__blobs.length; }; w.URL.revokeObjectURL = () => {};
    w.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} }; w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    const D = w.HTMLDialogElement && w.HTMLDialogElement.prototype; if (D && !D.showModal) { D.showModal = function () { this.setAttribute('open', ''); }; D.show = D.showModal; D.close = function (v) { this.removeAttribute('open'); this.returnValue = v; this.dispatchEvent(new w.Event('close')); }; }
    if (before) before(w);
  } });
  await new Promise((r) => (dom.window.document.readyState === 'complete' ? r() : dom.window.addEventListener('load', r)));
  const w = dom.window, d = w.document, $ = (s) => (typeof s === 'string' ? d.querySelector(s) : s), need = (s) => { const e = $(s); if (!e) throw new Error('Không thấy phần tử ' + s); return e; };
  const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms)); await tick();
  return { dom, window: w, document: d, errors, tick, $, click: async (s) => { need(s).click(); await tick(); }, type: async (s, v) => { const e = need(s); e.value = v; e.dispatchEvent(new w.Event('input', { bubbles: true })); e.dispatchEvent(new w.Event('change', { bubbles: true })); await tick(); }, close: () => w.close() };
};
