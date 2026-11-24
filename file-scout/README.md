# 🔎 File Scout

GitHubの関連ファイルを**同一コミットに固定して**見つけ、JSのimportやHTMLのscript/linkなどの参照関係を静的追跡する読み取り専用ツール。

| フォルダ・ファイル | 内容 |
| --- | --- |
| [file-scout.mjs](file-scout.mjs) | Node.js 20+ のFile Scout CLI（読み取り専用） |
| [reference-tracker.mjs](reference-tracker.mjs) | 任意の参照追跡ロジック |
| [docs/](docs/README.md) | 最短ガイド・詳細ガイド・v0.2設計 |
| [validation/](validation/README.md) | **このツールの比較検証・Node接続試験** |
| [tests/](tests/) | File Scout・参照追跡・フォルダ整合性のテスト |

リポジトリルートで実行：

```bash
node file-scout/file-scout.mjs --repo owner/repo --query "panel" --trace --summary
node --test file-scout/tests/*.test.mjs
```

**制約：** GitHubコネクタがNodeプログラムを自動起動するわけではない。Nodeからの実GitHub接続と日常開発全体の高速化は未実証。既知の少数ファイルは直接GitHub連携で読む方が手軽な場合がある。
