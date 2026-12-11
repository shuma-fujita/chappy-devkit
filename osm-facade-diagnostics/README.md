# 🧭 OSM Facade Diagnostics｜建物ファサード診断

実OSMの建物形状・道路・遮蔽とKomorebiの壁選択コードを照合して、ロゴや入口の候補・不自然な配置条件を調べる**読み取り専用**ツール。特定店舗の例外やロゴ枚数だけを正解としない。

| フォルダ・ファイル | 内容 |
| --- | --- |
| [facade-diagnostics.mjs](facade-diagnostics.mjs) | OSMとソースを固定して壁の候補を診断 |
| [facade-geometry-analysis.mjs](facade-geometry-analysis.mjs) | 壁の折れ・短い壁・中央のずれ |
| [facade-naturalness-audit.mjs](facade-naturalness-audit.mjs) | 自然さ・OSM壁分割耐性の独立レビュー |
| [facade-central-faces.mjs](facade-central-faces.mjs) | 代表面中央方式の**比較用試作** |
| [docs/](docs/README.md) | 診断CLIの使い方 |
| [validation/](validation/README.md) | **このツールの検証結果・実機報告・引き継ぎ** |
| [tests/](tests/) | 診断ロジックのテスト |

```bash
node osm-facade-diagnostics/facade-diagnostics.mjs --tile /path/to/tile.json --ref <40文字SHA> --name "星乃珈琲店" --output table
node --test osm-facade-diagnostics/tests/*.test.mjs
```

まずKomorebi最新mainの[開発ルール](https://github.com/shuma-fujita/komorebi/tree/main/docs/rules)を読む。過去のSafari実機報告と静的検証は分け、旧コミットの結果を現行コードのPASS率として扱わない。**Komorebi本体への変更やdevkit依存は作らない。**

現行の `--ref` は `shuma-fujita/komorebi-world` の固定SHAを指定する。旧Komorebiの検証記録は履歴として維持する。
