// tools/vendor/plugin-packer.mjs を作り直す(npm run vendor)。要るのは devDependencies(esbuild・@kintone/plugin-packer)だけ。
// プラグインの画面から入れた写しには node_modules が無いので、deploy に要る plugin-packer を依存ごと1ファイルに束ねて同梱する。
// 束ねると node_modules の外になり、古い new Buffer() が DEP0005 の警告を出す(node_modules の中なら黙っている)。
// 中身は数(大きさ)か元データだけなので、同じ意味の Buffer.alloc / Buffer.from に置き換える。
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const pkg = JSON.parse(readFileSync(here('../../node_modules/@kintone/plugin-packer/package.json'), 'utf8'));
const out = here('./plugin-packer.mjs');
await build({
  entryPoints: [here('./entry.mjs')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  legalComments: 'none',
  outfile: out,
  banner: {
    js: [
      `// @kintone/plugin-packer ${pkg.version} を依存ごと1ファイルに束ねたもの(npm run vendor で作り直す)。ライセンスは tools/vendor/THIRD_PARTY_LICENSES.txt`,
      "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);",
      'const __legacyBuffer = (a, e) => (typeof a === "number" ? Buffer.alloc(a) : Buffer.from(a, e));',
    ].join('\n'),
  },
});
const src = readFileSync(out, 'utf8');
const n = src.split('new Buffer(').length - 1;
writeFileSync(out, src.split('new Buffer(').join('__legacyBuffer('));
console.log(`plugin-packer ${pkg.version} → ${out}(new Buffer を ${n} 箇所置き換え)`);
