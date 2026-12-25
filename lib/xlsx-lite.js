/* xlsx-lite.js: đọc sheet đầu của .xlsx và ghi .xlsx đơn giản, không thư viện ngoài. MIT.
   readTable(File|ArrayBuffer|Uint8Array, tên) -> Promise<string[][]>, nhận cả .csv/.tsv. writeXlsx(rows, tênSheet) -> Uint8Array */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(); else root.XlsxLite = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const td = new TextDecoder(), te = new TextEncoder();
  const unxml = (s) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const xml = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  async function inflate(u8) {
    const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }
  function entries(u8) {
    const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let e = u8.length - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('File .xlsx bị hỏng hoặc không đúng định dạng');
    const map = new Map(); let p = v.getUint32(e + 16, true);
    for (let i = v.getUint16(e + 10, true); i > 0; i--) {
      if (v.getUint32(p, true) !== 0x02014b50) break;
      const nl = v.getUint16(p + 28, true);
      map.set(td.decode(u8.subarray(p + 46, p + 46 + nl)).replace(/\\/g, '/').replace(/^\//, ''), { m: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at: v.getUint32(p + 42, true) });
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return { get: async (name) => {
      const f = map.get(name); if (!f) return null;
      const s = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), raw = u8.subarray(s, s + f.size);
      return td.decode(f.m === 0 ? raw : await inflate(raw));
    } };
  }
  const attr = (tag, n) => { const m = new RegExp('(?:^|\\s)' + n + '="([^"]*)"').exec(tag); return m ? unxml(m[1]) : null; };
  const texts = (s) => { let r = ''; s.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, '').replace(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g, (_, t) => { r += unxml(t); return ''; }); return r; };
  const col = (ref) => { let n = 0; for (const ch of ref.replace(/\d/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  const pad = (n) => String(n).padStart(2, '0');
  function serialToText(n, d1904) {
    const d = new Date(Math.round((n + (d1904 ? 1462 : 0) - 25569) * 864e5)), t = n % 1;
    const day = `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`, h = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
    return n < 1 ? h : t > 1e-6 ? day + ' ' + h : day;
  }
  async function readXlsx(buf) {
    const z = entries(buf instanceof Uint8Array ? buf : new Uint8Array(buf)), wb = await z.get('xl/workbook.xml');
    if (!wb) throw new Error('Không thấy bảng tính trong file này');
    const rels = (await z.get('xl/_rels/workbook.xml.rels')) || '', sheets = wb.match(/<(?:\w+:)?sheet\s[^>]*>/g) || [];
    const first = sheets.find((s) => !/state="(?:very)?hidden"/i.test(s)) || sheets[0] || '', id = attr(first, 'r:id') || attr(first, '\\w+:id');
    const rel = (rels.match(/<Relationship\s[^>]*>/g) || []).find((r) => attr(r, 'Id') === id);
    let path = rel ? attr(rel, 'Target') : 'worksheets/sheet1.xml'; path = path[0] === '/' ? path.slice(1) : 'xl/' + path.replace(/^\.\//, '');
    const sheet = await z.get(path); if (!sheet) throw new Error('Không đọc được sheet đầu tiên');
    const shared = ((await z.get('xl/sharedStrings.xml')) || '').match(/<(?:\w+:)?si\b[^>]*?(?:\/>|>[\s\S]*?<\/(?:\w+:)?si>)/g) || [], ss = shared.map(texts);
    const st = (await z.get('xl/styles.xml')) || '', custom = {}; (st.match(/<(?:\w+:)?numFmt\s[^>]*>/g) || []).forEach((f) => { custom[attr(f, 'numFmtId')] = attr(f, 'formatCode') || ''; });
    const xfs = ((/<(?:\w+:)?cellXfs[^>]*>([\s\S]*?)<\/(?:\w+:)?cellXfs>/.exec(st) || [])[1] || '').match(/<(?:\w+:)?xf\b[^>]*>/g) || [];
    const isDate = xfs.map((x) => { const i = +attr(x, 'numFmtId'); return (i >= 14 && i <= 22) || (i >= 45 && i <= 47) || /[dmyh]/i.test((custom[i] || '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, '')); });
    const d1904 = /date1904="(1|true)"/.test(wb), rows = [];
    let ri = -1;
    sheet.replace(/<(?:\w+:)?row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g, (_, ra, body) => {
      ri = attr(ra, 'r') ? +attr(ra, 'r') - 1 : ri + 1; const out = []; let ci = -1;
      (body || '').replace(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g, (_, ca, inner) => {
        ci = attr(ca, 'r') ? col(attr(ca, 'r')) : ci + 1; const t = attr(ca, 't'), vm = /<(?:\w+:)?v[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/.exec(inner || ''); let v = vm ? unxml(vm[1]) : '';
        if (t === 's') v = ss[+v] || ''; else if (t === 'inlineStr') v = texts(inner || ''); else if (t === 'b') v = v === '1' ? 'TRUE' : 'FALSE';
        else if (!t || t === 'n') { if (v !== '') { const n = Number(v); v = isDate[+attr(ca, 's') || 0] ? serialToText(n, d1904) : Number.isInteger(n) && Math.abs(n) < 1e21 ? String(BigInt(n)) : String(+n.toPrecision(15)); } }
        out[ci] = v; return '';
      });
      for (let i = 0; i < out.length; i++) if (out[i] === undefined) out[i] = '';
      if (ri < 200000) rows[ri] = out; return '';
    });
    for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = [];
    while (rows.length && rows[rows.length - 1].every((c) => c === '')) rows.pop();
    return rows;
  }
  function parseCsv(text) {
    const s = text.replace(/^\ufeff/, ''), head = s.slice(0, 5000).split(/\r?\n/).slice(0, 5).join('\n');
    const sep = [',', ';', '\t', '|'].map((c) => [c, head.replace(/"[^"]*"/g, '').split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < s.length; i++) { const c = s[i];
      if (q) { if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"' && cur === '') q = true; else if (c === sep) { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; } else cur += c; }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.filter((r) => r.some((c) => c.trim() !== ''));
  }
  // Chặn công thức khi mở CSV bằng Excel (CSV injection).
  const csvCell = (v) => { let s = v == null ? '' : String(v); if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s) && !/^[+-]?\d+([.,]\d+)*$/.test(s)) s = "'" + s; return /[",\n\r;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const toCsv = (rows) => '\ufeff' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
  async function readTable(src, name) {
    const buf = src.arrayBuffer ? await src.arrayBuffer() : src, u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf), n = String(name || src.name || '').toLowerCase();
    if (u8[0] === 0x50 && u8[1] === 0x4b) return readXlsx(u8);
    if (u8[0] === 0xd0 && u8[1] === 0xcf) throw new Error('File .xls đời cũ chưa đọc được. Mở bằng Excel rồi lưu lại dạng .xlsx');
    if (/\.(xlsx|xlsm)$/.test(n)) throw new Error('File .xlsx bị hỏng hoặc không đúng định dạng');
    if (u8[0] === 0xff && u8[1] === 0xfe) return parseCsv(new TextDecoder('utf-16le').decode(u8));
    return parseCsv(td.decode(u8));
  }
  let T; function crc32(u8) { if (!T) { T = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; } } let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = T[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  function zip(files) {
    const parts = [], cd = []; let at = 0;
    for (const [name, text] of files) { const n = te.encode(name), d = te.encode(text), c = crc32(d), h = new Uint8Array(30 + n.length), v = new DataView(h.buffer);
      v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x800, true); v.setUint16(12, 0x21, true); v.setUint32(14, c, true); v.setUint32(18, d.length, true); v.setUint32(22, d.length, true); v.setUint16(26, n.length, true); h.set(n, 30);
      const e = new Uint8Array(46 + n.length), w = new DataView(e.buffer); w.setUint32(0, 0x02014b50, true); w.setUint16(4, 20, true); w.setUint16(6, 20, true); w.setUint16(8, 0x800, true); w.setUint16(14, 0x21, true); w.setUint32(16, c, true); w.setUint32(20, d.length, true); w.setUint32(24, d.length, true); w.setUint16(28, n.length, true); w.setUint32(42, at, true); e.set(n, 46);
      parts.push(h, d); cd.push(e); at += h.length + d.length; }
    const size = cd.reduce((s, e) => s + e.length, 0), end = new Uint8Array(22), v = new DataView(end.buffer); v.setUint32(0, 0x06054b50, true); v.setUint16(8, cd.length, true); v.setUint16(10, cd.length, true); v.setUint32(12, size, true); v.setUint32(16, at, true);
    const all = [...parts, ...cd, end], out = new Uint8Array(all.reduce((s, p) => s + p.length, 0)); let o = 0; for (const p of all) { out.set(p, o); o += p.length; } return out;
  }
  const letter = (i) => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };
  function writeXlsx(rows, name) {
    const wide = []; rows.forEach((r) => r.forEach((c, i) => { wide[i] = Math.min(60, Math.max(wide[i] || 8, String(c == null ? '' : c).length + 2)); }));
    const body = rows.map((r, i) => `<row r="${i + 1}">` + r.map((c, j) => c == null || c === '' ? '' : typeof c === 'number' && Number.isFinite(c) ? `<c r="${letter(j)}${i + 1}" s="${i ? 2 : 1}"><v>${c}</v></c>` : `<c r="${letter(j)}${i + 1}" t="inlineStr" s="${i ? 0 : 1}"><is><t xml:space="preserve">${xml(c)}</t></is></c>`).join('') + '</row>').join('');
    const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006', X = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    const sheet = xml((name || 'Sheet1').replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
    return zip([['[Content_Types].xml', `${H}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${X}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${X}worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${X}styles+xml"/></Types>`],
      ['_rels/.rels', `${H}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `${H}<workbook xmlns="${M}" xmlns:r="${R}"><sheets><sheet name="${sheet}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', `${H}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', `${H}<styleSheet xmlns="${M}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" applyFont="1"/><xf numFmtId="3" applyNumberFormat="1"/></cellXfs></styleSheet>`],
      ['xl/worksheets/sheet1.xml', `${H}<worksheet xmlns="${M}">${wide.length ? '<cols>' + wide.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w || 8}" customWidth="1"/>`).join('') + '</cols>' : ''}<sheetData>${body}</sheetData></worksheet>`]]);
  }
  return { readTable, readXlsx, parseCsv, toCsv, writeXlsx, zip, crc32 };
});
