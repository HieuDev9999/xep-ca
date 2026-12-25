// Gộp index.html, CSS, JS và phông chữ thành một file HTML duy nhất trong dist/. Chạy: node build.mjs
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = dirname(fileURLToPath(import.meta.url)), name = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).name;
const mime = { '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const local = (p) => !/^(data:|https?:|#|\/\/)/.test(p);
const data = (f) => `data:${mime[extname(f)]};base64,${readFileSync(f).toString('base64')}`;
const css = (f) => readFileSync(f, 'utf8').replace(/url\((['"]?)([^'")]+)\1\)/g, (m, q, u) => (local(u) && existsSync(join(dirname(f), u)) ? `url(${data(join(dirname(f), u))})` : m));
let html = readFileSync(join(root, 'index.html'), 'utf8');
html = html.replace(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (m, u) => (local(u) ? `<style>\n${css(join(root, u))}\n</style>` : m));
html = html.replace(/<script\b([^>]*?)\ssrc="([^"]+)"([^>]*)><\/script>/g, (m, a, u) => (local(u) ? `<script>\n${readFileSync(join(root, u), 'utf8').replace(/<\/script/gi, '<\\/script')}\n</script>` : m));
html = html.replace(/(<(?:img|link)\b[^>]*?\s(?:src|href)=")([^"]+\.(?:svg|png|webp|jpg))"/g, (m, a, u) => (local(u) && existsSync(join(root, u)) ? `${a}${data(join(root, u))}"` : m));
mkdirSync(join(root, 'dist'), { recursive: true }); writeFileSync(join(root, 'dist', name + '.html'), html);
console.log(`dist/${name}.html ${(html.length / 1024).toFixed(0)} KB`);
