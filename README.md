# 🛠️ Chappy Devkit｜開発支援ツール

Komorebiなどの開発で必要に応じて使う**独立した補助ツール集**。ルート直下は **10個のツール名フォルダとこのREADMEだけ**。各ツールのコード・使い方・テスト・検証結果は各フォルダで管理する。

| ツール名 | 役割 | そのツールの検証結果・観測記録 |
| --- | --- | --- |
| [file-scout](file-scout/README.md) | GitHubの関連ファイル探索・参照追跡 | [File Scout 検証結果](file-scout/validation/README.md) |
| [osm-facade-diagnostics](osm-facade-diagnostics/README.md) | OSM壁面・看板・入口の診断 | [OSM診断結果](osm-facade-diagnostics/validation/README.md) |
| [evaluation](evaluation/README.md) | API要求数・時間・品質・記録コストの評価 | [計測ルール](evaluation/docs/README.md)・[計測データ](evaluation/data/README.md) |
| [browser-load-diagnostics](browser-load-diagnostics/README.md) | ブラウザのHTTP取得・モジュール読み込み診断 | [検証状況](browser-load-diagnostics/validation/README.md) |
| [wikidata-logo-lab](wikidata-logo-lab/README.md) | 松戸のWikidata/Commonsロゴを一覧で視覚比較・背景色判定実験 | [実験画面](wikidata-logo-lab/index.html) |
| [usage-monitor](usage-monitor/README.md) | 確認できた利用を記録・可視化 | [利用観測の根拠](usage-monitor/docs/README.md)・[モニター](usage-monitor/dashboard/README.md) |
| [logo-registry](logo-registry/README.md) | ブランドロゴの検索・登録・管理（共通UI・GitHub保存） | [プロダクト版](logo-registry/index.html) / [モック版](logo-registry/mock.html) |
| [graphics-research](graphics-research/README.md) | 影・描画バッファ・性能の独立研究 | [研究ページ](graphics-research/index.html) / [検証結果](graphics-research/validation/README.md) |
| [controller-research](controller-research/README.md) | Playのカメラ操作調整・慣性発動診断 | [調整・診断画面](controller-research/index.html) / [検証状況](controller-research/validation/README.md) |
| [mvt-lab](mvt-lab/README.md) | XYZ MVTのZIP読込・タイル境界・地物診断 | [検証ページ](mvt-lab/index.html) |

## 運用ルール

- **利用は任意。** 既知の少数ファイルなら通常のGitHub連携を優先。効果がありそうなときだけ使用する。
- **Komorebi本体は独立。** devkitをビルド・CI・デプロイの依存にしない。削除・停止されたら利用をやめ、勝手に再作成しない。
- **実行と測定は正確に。** GitHub連携の手順利用をNode版の実行と呼ばない。全チャット横断の自動収集はない。未測定の値を推測しない。
- **計測コスト込みで判断。** 本体の開発を優先し、記録のためだけに余計な作業を増やさない。
- **対象への書き込みは了承を得る。** 調査・診断のみのツールからKomorebi本体を書き換えない。

まずは [File Scoutの最短ガイド](file-scout/docs/QUICKSTART.md) か、上表の該当ツールREADMEから始めてね。旧ルートREADMEの長い経緯はGit履歴から確認できる。
