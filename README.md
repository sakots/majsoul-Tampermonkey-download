# majsoul-Tampermonkey-download

![Last commit](https://img.shields.io/github/last-commit/sakots/majsoul-Tampermonkey-download)
![version](https://img.shields.io/github/v/release/sakots/majsoul-Tampermonkey-download)
![Downloads](https://img.shields.io/github/downloads/sakots/majsoul-Tampermonkey-download/total)
![License](https://img.shields.io/github/license/sakots/majsoul-Tampermonkey-download)

Tampermonkeyで雀魂（じゃんたま）の牌譜を天鳳json形式でダウンロードするスクリプトです。
四麻、三麻対応。

## インストールと使い方

1. Tampermonkey を導入し、[最新のリリース](https://github.com/sakots/majsoul-Tampermonkey-download/releases/latest)の `majsoul-download.user.js` をインストールします。手順は [Tampermonkey の導入](docs/tampermonkey.md) を参照してください。
2. [雀魂のWeb版](https://game.mahjongsoul.com/index.html)を再読み込みしてから牌譜を開き、再生画面で `S` キーを押します。このタブで最後に開いた牌譜が天鳳形式（Tenhou 6 JSON）で保存されます。

ファイル名は `YYYY-MM-DD-HH-mm-ss-(4players|3players)-(East|South).json` です。日時は対局終了時の日本時間、`4players` は四麻、`3players` は三麻、`East` は東風戦、`South` は半荘戦を表します。

キーを変更するには、Tampermonkey のエディターで `DOWNLOAD_KEY` を変更します。入力欄にフォーカスがあるときや修飾キーを押しているときはダウンロードしません。

変換テストは `pnpm test` で実行できます。

## 更新履歴

### [2026/12/21] v1.0.0

- 四麻・三麻の牌譜ダウンロードが動作するため、正式版 v1.0.0 として公開。
- Tampermonkey の導入手順を追加。

### [2026/12/20] v0.1.4

- 牌譜のファイル名の人数を `3players`・`4players`、対戦区分を `East`・`South` に変更。

### [2026/12/20] v0.1.3

- 牌譜のファイル名に対局終了日時・人数・東風戦または半荘戦の区分を含めるように変更。

### [2026/12/20] v0.1.2

- 三麻で東家と西家の間のポン・大明槓がある牌譜を Miai で読み込めない問題を修正。

### [2026/12/20] v0.1.1

- Unity 版の雀魂で再生した牌譜をダウンロードできない問題を修正。

### [2026/12/20] v0.1.0

- 四麻・三麻の牌譜をショートカットキーで天鳳形式の JSON としてダウンロードする機能を追加。
