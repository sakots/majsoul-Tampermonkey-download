import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';

const { name, version } = JSON.parse(await readFile(new URL('./package.json', import.meta.url)));
await build({
  entryPoints: ['src/userscript.ts'],
  outfile: 'dist/majsoul-download.user.js',
  bundle: true,
  format: 'iife',
  target: 'es2022',
  charset: 'utf8',
  banner: { js: `// ==UserScript==
// @name         雀魂牌譜ダウンロード
// @namespace    ${name}
// @version      ${version}
// @description  雀魂の四麻・三麻の牌譜を天鳳形式のJSONで保存
// @match        https://game.mahjongsoul.com/*
// @match        https://mahjongsoul.game.yo-star.com/*
// @match        https://majsoul.union-game.com/*
// @match        https://game.maj-soul.com/*
// @grant        unsafeWindow
// @grant        GM_xmlhttpRequest
// @connect      mahjongsoul.com
// @connect      yo-star.com
// @connect      maj-soul.com
// @connect      maj-soul.net
// @connect      majsoul.com
// @connect      union-game.com
// @run-at       document-start
// @noframes
// ==/UserScript==` },
});
