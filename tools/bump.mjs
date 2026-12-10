// node tools/bump.mjs <版>  … version.js・index.html の ?v= と import map を更新（Pages のキャッシュ混在を防ぐ）
import fs from 'fs'; import path from 'path';
const v = process.argv[2]; if (!v) { console.log('usage: node tools/bump.mjs 2026.12.10a'); process.exit(1); }
fs.writeFileSync('src/version.js', `export const VERSION = '${v}';\n`);
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p.split(path.sep).join('/')); } })('src');
const map = Object.fromEntries(files.map(f => ['./' + f, `./${f}?v=${v}`]));
let h = fs.readFileSync('index.html', 'utf8');
h = h.replace(/\?v=[\w.]+/g, '?v=' + v).replace(/<script type="importmap">[\s\S]*?<\/script>/, `<script type="importmap">${JSON.stringify({ imports: map })}</script>`);
fs.writeFileSync('index.html', h);
console.log('bumped', v, files.length, 'modules');
