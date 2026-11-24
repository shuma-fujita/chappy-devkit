# 📈 利用記録・モニター

devkitを実際に利用した事実・GitHub操作・処理時間等を、根拠に基づいて記録し静的HTMLに表示する。全チャットの自動監視やリアルタイム収集ではない。

## このフォルダ

- [record-usage.mjs](record-usage.mjs)：利用イベントを登録、集計HTMLを更新
- [usage-ledger.mjs](usage-ledger.mjs)：記録の重複・整合性の検証
- [refresh-dashboard.mjs](refresh-dashboard.mjs)：保存済みデータで静的モニターを再生成
- [dashboard-static-view.mjs](dashboard-static-view.mjs)：オフライン表示用HTML生成
- [tests/](tests/)：記録・静的ビューのテスト
- [ダッシュボードHTML](../../dashboard/index.html) ／ [使い方](../../dashboard/README.md)

**互換性のため** HTML `dashboard/index.html` と計測JSON `data/*.json` はリポジトリルートのまま。変更対象はdevkit内のみ。

```bash
node tools/usage-monitor/refresh-dashboard.mjs
node --test tools/usage-monitor/tests/*.test.mjs
```

利用が確認されていないNode実行を実績として記録しない。GitHubへの反映には別途コミットが必要。
