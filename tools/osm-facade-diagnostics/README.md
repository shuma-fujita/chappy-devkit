# 🧭 OSMファサード診断

**実際のOSM建物形状とKomorebiの壁選択コードを照合し、ロゴ・ドアの配置原因や自然さの課題を読み取り専用で検証するツール群。** 店舗別例外やロゴ個数削減を正解としない。

## 入口・引き継ぎ

- **[最新の実機PASS・現行ロジック・次回の検証手順](docs/facade-validation-handoff-2026-11-23.md)**：星乃珈琲店・鳥貴族のPASS、判定条件、前回の検証基準と限界
- [診断CLIの使い方](docs/FACADE-DIAGNOSTICS.md)：実際のタイル、コミットSHA固定、診断項目、読み取り専用の実行例
- [自然さ・分割耐性レビュー](docs/facade-naturalness-review-2026-11-23.md)：旧コミットでの469棟の幾何学的観測。最新mainのPASS率ではない

## 実装とテスト

| ファイル | 用途 |
| --- | --- |
| [facade-diagnostics.mjs](facade-diagnostics.mjs) | 最新コードとタイルを固定して壁・道路・遮蔽・ロゴ・入口の候補を診断 |
| [facade-geometry-analysis.mjs](facade-geometry-analysis.mjs) | 曲がり・短い壁・面の中央ずれ等の観測 |
| [facade-naturalness-audit.mjs](facade-naturalness-audit.mjs) | 現行/試作の独立監査、頂点順・壁分割による位置変動 |
| [facade-central-faces.mjs](facade-central-faces.mjs) | 代表面中央方式の比較用プロトタイプ。ゲームには適用しない |
| [tests/](tests/) | 各ファイルのNode.jsテスト |

devkitルートからの実行例（Node.js 20+。実タイルの用意と参照コミット固定が必要）：

```bash
node tools/osm-facade-diagnostics/facade-diagnostics.mjs --tile /path/to/tile.json --ref <40文字SHA> --name "星乃珈琲店" --output table
node --test tools/osm-facade-diagnostics/tests/*.test.mjs
```

## 検証ルール

- 最初にKomorebiの最新main・`docs/rules/`・`docs/STATUS.md`を確認し、ソースとタイルを同じ検証基準へ固定する。
- 実機PASSは**星乃珈琲店・鳥貴族のみユーザー報告として記録**。ほかの店舗・全国の自然さは未保証。
- OSMの壁分割、歩道/階段扱い、ブランドの入居階や実際のUV描画の違いにも注意する。
- 診断ツールの実行環境が無いときは、実行したと装わず通常のGitHub読み取りで検証する。
- **Komorebi本体への変更や依存追加はしない。** 改善実装には別途ユーザー承認が必要。
