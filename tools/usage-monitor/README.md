# 📈 利用記録・モニター

実際に観測したdevkit利用を記録し、オフラインでも開ける静的HTMLに反映する。すべてのチャットの自動監視ではない。

- 実装：[利用記録](../record-usage.mjs)、[ログ検証](../usage-ledger.mjs)、[HTML更新](../refresh-dashboard.mjs)、[静的画面生成](../dashboard-static-view.mjs)
- [モニターHTML](../../dashboard/index.html) ／ [モニターの使い方](../../dashboard/README.md)
- データ：`data/usage-events.json`（プロジェクトルートの共有データ）
- テスト：`tests/usage-ledger.test.mjs`、`tests/refresh-dashboard.test.mjs`

記録できた利用と本人申告の利用を区別。未実施のNode起動を実績として追加しない。**今は索引用のフォルダ。実装本体は上記リンク先にある。**
