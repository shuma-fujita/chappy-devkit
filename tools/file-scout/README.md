# 🔎 Chappy File Scout

GitHubリポジトリから関連ファイルを**同一コミットに固定して段階的に取得**する開発調査支援ツール。v0.2ではJSのimport、HTMLのscript/link、CSS参照などの静的追跡に対応。

## このフォルダ

- [file-scout.mjs](file-scout.mjs)：Node.js 20+ の読み取り専用CLI。アクセスできるGitHub接続・権限が必要
- [reference-tracker.mjs](reference-tracker.mjs)：参照追跡ロジック
- [tests/](tests/)：File Scout・参照追跡・v0.2統合テスト。`repository-links.test.mjs` は移動後のCLI、相対import、ドキュメント内リンク、ツール目次も点検する
- [使い方](../../docs/guides/USAGE.md) ／ [30秒ガイド](../../docs/guides/QUICKSTART.md) ／ [設計](../../docs/design/file-scout-v0.2-design.md)

```bash
node tools/file-scout/file-scout.mjs --repo owner/repo --query panel --trace --summary
node --test tools/file-scout/tests/*.test.mjs
```

**制約：** ChatGPTから自動起動されるとは限らず、Node版の実GitHub接続・普段の仕事全体の速度向上は未実証。パスが判明している数ファイルなら通常のGitHub直接読み取りを優先。
