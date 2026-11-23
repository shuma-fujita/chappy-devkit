# 🧪 比較検証

**単発検証の記録であり、開発全体の高速化率ではない。** Node本体の実行と既存GitHub連携の手順は区別する。

| 記録 | 主な結果 |
| --- | --- |
| [既知ファイルの比較](benchmark-2026-11-22.md) | GitHub API操作6→7回（増加） |
| [探索の比較](benchmark-discovery-2026-11-22.md) | 同じファイルを取得するAPI操作9→7回 |
| [最短ガイドの検証](benchmark-guide-2026-11-22.md) | 同じ3ファイルの取得7→4回 |
| [v0.2参照追跡の検証](benchmark-v02-2026-11-22.md) | 静的参照追跡のテスト記録 |

計測ルールは [measurement/](../measurement/README.md)。根拠と数値は `data/measurement-pairs.json` に対応。
