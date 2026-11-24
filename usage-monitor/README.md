# 📈 Usage Monitor｜実利用記録とダッシュボード

**実際に確認できた利用事実**を、Node本体の直接実行・GitHub連携の直接観測・別チャットの利用報告に区別して保存・表示する。全チャットの自動追跡ではない。

| フォルダ・ファイル | 内容 |
| --- | --- |
| [usage-ledger.mjs](usage-ledger.mjs) | 実行区分・重複・安全性の検証 |
| [record-usage.mjs](record-usage.mjs) | 記録と静的HTMLの更新 |
| [refresh-dashboard.mjs](refresh-dashboard.mjs) | 保存データからHTMLを再生成 |
| [dashboard-static-view.mjs](dashboard-static-view.mjs) | JavaScriptなしでも読める画面生成 |
| [docs/](docs/README.md) | **このモニターに属する利用観測の根拠** |
| [data/](data/README.md) | **利用イベントの実測データ** |
| [dashboard/](dashboard/README.md) | **オフラインHTMLモニターと表示方法** |
| [tests/](tests/) | 利用記録と画面再生成のテスト |

```bash
node usage-monitor/refresh-dashboard.mjs
node --test usage-monitor/tests/*.test.mjs
```

比較用の数値は [evaluation/data/](../evaluation/data/README.md) から読み込む。データの追加・HTML更新をしただけではGitHubへ自動公開されない。Komorebi本体のコード・CI・デプロイには依存を作らない。
