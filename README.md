# majsoul-Tampermonkey-download

Tampermonkeyで雀魂（じゃんたま）の牌譜を天鳳json形式でダウンロードするスクリプトです。
四麻、三麻対応。

## インストールと使い方

1. Node.js 22.18 以降と pnpm がある環境で `pnpm install`、`pnpm build` の順に実行します。
2. 生成された `dist/majsoul-download.user.js` を Tampermonkey にインストールします。
3. [雀魂のWeb版](https://game.mahjongsoul.com/index.html)を再読み込みしてから牌譜を開き、再生画面で `S` キーを押します。このタブで最後に開いた牌譜が、天鳳形式（Tenhou 6 JSON）の `<牌譜ID>.json` として保存されます。

キーを変更するには、Tampermonkey のエディターで `DOWNLOAD_KEY` を変更します。入力欄にフォーカスがあるときや修飾キーを押しているときはダウンロードしません。

変換テストは `pnpm test` で実行できます。

## 更新履歴

### [2026/12/20] v0.1.2

- 三麻で東家と西家の間のポン・大明槓がある牌譜を Miai で読み込めない問題を修正。

### [2026/12/20] v0.1.1

- Unity 版の雀魂で再生した牌譜をダウンロードできない問題を修正。

### [2026/12/20] v0.1.0

- 四麻・三麻の牌譜をショートカットキーで天鳳形式の JSON としてダウンロードする機能を追加。
