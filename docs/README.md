# 📚 ドキュメント目次

ここは **ツール横断の資料を目的別に整理した入口**。実装とツールごとの使い方は[大元のツール一覧](../README.md)から確認してね。

| フォルダ | 内容 | 入口 |
| --- | --- | --- |
| [guides/](guides/) | File Scoutの使い方と最短手順 | [ガイド一覧](guides/README.md) |
| [measurement/](measurement/) | API・時間・品質・記録コストの計測ルール | [計測ルール一覧](measurement/README.md) |
| [benchmarks/](benchmarks/) | File Scout関連の比較検証4件 | [検証記録一覧](benchmarks/README.md) |
| [observations/](observations/) | 利用報告・実利用の直接観測・Node接続環境 | [観測記録一覧](observations/README.md) |
| [design/](design/) | 参照追跡の設計と未実装範囲 | [設計資料](design/README.md) |
| [archive/](archive/) | 古い大元READMEの保存版 | [履歴の説明](archive/README.md) |

## 最初に読むなら

- **使い方：** [QUICKSTART](guides/QUICKSTART.md) → [File Scout](../tools/file-scout/README.md)
- **効果の検証：** [計測ルール](measurement/README.md) → [比較結果](benchmarks/README.md)
- **実際の利用記録：** [観測記録](observations/README.md) → [利用モニター](../dashboard/README.md)
- **OSMファサード診断：** [専用フォルダ](../tools/osm-facade-diagnostics/README.md)のREADMEと診断記録を参照

## 記録を守るための約束

比較検証3件、GitHub連携の直接利用1件、利用報告1件、正味効率の比較0件という既存の**実測値は変えない**。資料を移動した場合は、JSONの根拠パス・モニター表示・テストも整合させる。過去の比較を、Komorebi開発全体の速度向上と混同しない。

devkitはKomorebiから独立した任意の開発補助ツール。Komorebi本体のファイル・CI・デプロイには依存を作らない。
