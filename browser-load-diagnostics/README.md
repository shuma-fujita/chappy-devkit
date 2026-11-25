# Browser Load Diagnostics

ブラウザのJS取得・ES module読み込みを比較する独立ツール。Komorebi本体の変更・CI依存・公開設定変更は不要。

## Safariで使う

1. Safariで任意のページをブックマークに追加する。
2. ブックマークを編集し、URLを [bookmarklet.txt](bookmarklet.txt) の1行全体（javascript: から）に置き換える。
3. 診断対象のHTTPSページをSafariで開き、ブックマークを実行する。
4. HTTP測定はそのまま実行。import測定は安全と確認済みのモジュールのみ残す。結果をコピーする。
5. 別の条件を測るときは対象ページを再読み込みし、同じ手順で実行する。

Safariのファイルプレビューでは実行できない場合がある。Devkitは非公開・Pages未公開のまま。ブックマークレットが端末やCSPにより拒否される場合は実機で確認し、無断で公開しない。

## 計測内容

- 現在ページの静的importから同一オリジンのJSを抽出（簡易正規表現、完全なJSパーサーではない）。対象は手動編集可能。
- HTTP GET：直列／並列、既定キャッシュ／no-store、ヘッダー到達時間、本文取得時間、サイズ、HTTP状態、Content-Type。
- native import：直列／並列、既存URL／新規クエリURL、完了時間、export数、失敗理由。
- Resource Timing：対象の元の読み込みと計測後の観測値。転送0は必ずしもキャッシュヒットの証明ではない。
- 20秒タイムアウトは計測側の制限。importは中断できず、後から完了する場合がある。新規クエリは直接モジュールのみで依存すべてのキャッシュを無効化しない。
- モード間のキャッシュ条件は完全には独立しない。別ロード・複数回の比較を行う。ブラウザのHTTPキャッシュを消去する機能は持たない。

HTTP取得は認証情報を付けない読み取り専用。importは対象コードを実行するので、信頼できる副作用のないモジュールだけを明示的に選択する。自動送信、OSM編集、ストレージ削除、GitHub書き込みは行わない。診断ログは手動コピーのみ。

## Komorebiの今回の調査

最初にHTTP並列／直列を測定。次に以下の依存なしモジュールだけを入力欄に残し、既存URLのimport直列／並列を比較する（必要なら新規URLも比較）。

- dev-panel-components.js
- dev-panel-layout.js
- maps/map-filename-indicator.js
- maps/matsudo-camera-depth.js

ソース確認時点で上記は依存なし・トップレベルに長時間処理なし。OSM認証関連はimport比較対象にしない。

## ファイル

- [bookmarklet.js](bookmarklet.js)：ソース
- [bookmarklet.txt](bookmarklet.txt)：Safari登録用（URLエンコード済み）
- [validation/README.md](validation/README.md)：検証状況
- [tests/bookmarklet.test.mjs](tests/bookmarklet.test.mjs)：構文・生成一致確認（Node）
