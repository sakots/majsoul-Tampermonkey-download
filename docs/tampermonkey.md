# Tampermonkey の導入とスクリプトのインストール

## 1. Tampermonkey を入れる

[Tampermonkey 公式サイト](https://www.tampermonkey.net/index.php?locale=ja)から、使っているブラウザ用の拡張機能をインストールします。

### Chrome・Edge の場合

Chrome・Edge では、ユーザースクリプトの実行を許可する設定が必要です。

1. アドレスバーに `chrome://extensions`（Edge は `edge://extensions`）を入力して拡張機能の管理画面を開きます。
2. Tampermonkey の「詳細」を開き、「ユーザー スクリプトを許可する」をオンにします。
   この項目がないバージョンでは、管理画面の「デベロッパー モード」をオンにします。
3. Tampermonkey をツールバーに固定しておくと、動作状況を確認しやすくなります。

## 2. スクリプトをインストールする

1. [最新のリリース](https://github.com/sakots/majsoul-Tampermonkey-download/releases/latest)から `majsoul-download.user.js` をダウンロードします。
2. Tampermonkey のアイコンから「ダッシュボード」を開き、「ユーティリティ」タブを選びます。
3. 「ファイルからインポート」でダウンロードした `majsoul-download.user.js` を選び、表示された画面で「インストール」を押します。

ソースからビルドする場合は、Node.js 22.18 以降と pnpm がある環境で `pnpm install`、`pnpm build` の順に実行し、生成された `dist/majsoul-download.user.js` を同じ手順でインポートします。

インストール時に、雀魂の牌譜データ配信元（`mahjongsoul.com` など）への通信許可を求められた場合は許可してください。牌譜データの取得に使います。

## 3. 動作を確認する

1. [雀魂の Web 版](https://game.mahjongsoul.com/index.html)を開きます。すでに開いている場合は再読み込みします。
2. Tampermonkey のアイコンに「雀魂牌譜ダウンロード」が有効として表示されていることを確認します。
3. 牌譜を開き、再生画面で `S` キーを押すと JSON が保存されます。

スクリプトは雀魂の通信から牌譜を受け取るため、**インストール後や更新後はページの再読み込みが必要**です。再読み込み前に開いた牌譜は保存できないので、開き直してください。

## 更新する

スクリプトは自動更新されません。新しいリリースが出たら、同じ手順で `majsoul-download.user.js` をインポートし直してください。上書きインストールになります。

## うまく動かないとき

- Tampermonkey のアイコンでスクリプトが無効になっていないか確認します。
- Chrome・Edge では「ユーザー スクリプトを許可する」がオンになっているか確認します。
- ページを再読み込みしてから牌譜を開き直します。
- 入力欄にフォーカスがあるときや、`Ctrl`・`Alt`・`Shift` などを押しながらでは保存しません。
