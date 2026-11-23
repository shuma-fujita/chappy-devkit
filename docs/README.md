# 📚 ドキュメント目次

この `docs/` は **ツール横断のガイド・計測ルール・実際の検証証拠** を保持する場所。
実行コードとツール別の詳しい説明は、[リポジトリのツール一覧](../README.md) から各 `tools/<tool-name>/README.md` を参照。

## 利用ガイド・測定基準

| ドキュメント | 目的 |
| --- | --- |
| [QUICKSTART.md](QUICKSTART.md) | GitHub連携かFile Scoutかを最短で判断 |
| [USAGE.md](USAGE.md) | File Scoutの実行・静的参照追跡の詳細 |
| [file-scout-v0.2-design.md](file-scout-v0.2-design.md) | v0.2の設計と未対応範囲（当初の設計記録） |
| [MEASUREMENT.md](MEASUREMENT.md) | API操作・時間・関連ファイル品質の比較 |
| [EFFICIENCY.md](EFFICIENCY.md) | **計測・記録コスト込み**の正味作業効率の算定 |

## File Scout の実測と検証

| 記録 | 確認内容 |
| --- | --- |
| [benchmark-2026-11-22.md](benchmark-2026-11-22.md) | 既知ファイルの読み取り比較。操作数は6→7で増加 |
| [benchmark-discovery-2026-11-22.md](benchmark-discovery-2026-11-22.md) | 関連ファイル探索。GitHub操作数9→7 |
| [benchmark-guide-2026-11-22.md](benchmark-guide-2026-11-22.md) | 最短ガイドの探索検証。GitHub操作数7→4 |
| [benchmark-v02-2026-11-22.md](benchmark-v02-2026-11-22.md) | v0.2の参照追跡・静的テスト |
| [node-connectivity-2026-11-22.md](node-connectivity-2026-11-22.md) | NodeからGitHubへ実接続できなかった環境制約 |

## 利用状況の記録

| 記録 | 確認内容 |
| --- | --- |
| [cross-chat-test-2026-11-22.md](cross-chat-test-2026-11-22.md) | 別チャットの**利用報告**。直接観測したツール実行ではない |
| [usage-observation-2026-11-22.md](usage-observation-2026-11-22.md) | 同一コミット固定のGitHub連携による**直接観測** |

実際の計測値はルート `data/` に保存し、[オフラインモニター](../dashboard/README.md) に表示する。
未計測の記録コストは推定せず、「未算定」として扱う。

## OSMファサード診断

このツールの資料は **[OSMファサード診断専用フォルダ](../tools/osm-facade-diagnostics/README.md)** にまとめてある。
まず [実機確認と再検証の引き継ぎ](../tools/osm-facade-diagnostics/docs/facade-validation-handoff-2026-11-23.md) を読む。

## アーカイブとパスを維持する理由

- [旧ルートREADME（2026-11-23）](archive/README-2026-11-23.md)：当時の設計経緯を保存した**歴史資料**。移動前のリンクや数字は古い可能性があるため現行手順には使わない。
- 検証記録の `docs/*.md` は、`data/measurement-pairs.json`、`data/usage-events.json`、`data/efficiency-cases.json` の**根拠パス**として参照される。履歴の追跡可能性を優先して現行の場所を維持する。
- 追加整理時に証拠ファイルを移動するなら、JSONの参照、各READMEや相対リンク、HTMLダッシュボードの参照先を一緒に変更・検証する。移動したファイルを黙って複製しない。
- `tools/` 内は各ツール単位でコードとテストを近接配置済み。機能が独立している限り、別ツールを一つのフォルダへ無理に統合しない。

## 更新と検証

リポジトリルートから：

```bash
node --test tools/*/tests/*.test.mjs
node tools/usage-monitor/refresh-dashboard.mjs
```

構成・リンクを変更した場合は、上記テスト（File Scout内のドキュメントリンク検証を含む）とダッシュボード再生成を確認する。
Komorebi本体への依存追加や、GitHub外への自動送信は行わない。
