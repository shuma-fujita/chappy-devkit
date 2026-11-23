# 🔎 Chappy File Scout

GitHubリポジトリのファイル候補を探し、同一コミットに固定して関連ファイルと参照関係を読み取る開発調査支援。

- 実装：[File Scout](../file-scout.mjs)、[参照追跡](../reference-tracker.mjs)
- 手順：[最短ガイド](../../docs/QUICKSTART.md)、[使用方法](../../docs/USAGE.md)、[v0.2設計](../../docs/file-scout-v0.2-design.md)
- テスト：`tests/file-scout.test.mjs`、`tests/reference-tracker.test.mjs`、`tests/file-scout-v02-integration.test.mjs`

Node版のGitHub実接続と恒常的な高速化は未実証。既知のファイルなら通常のGitHub読み取りを優先。**今は索引用のフォルダ。実装本体は上記リンク先にある。**
