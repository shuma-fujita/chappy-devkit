# 🧪 Wikidata Logo Lab｜松戸Commonsロゴ実験

[ブラウザ実験画面](index.html) で、松戸のKomorebi用OSMデータから `brand:wikidata` を持つ施設を自動抽出し、ロゴを**一覧カード**で比較する読み取り専用ツール。

## 使い方

`index.html` をブラウザで開き、「松戸のロゴを取得・分析」を押す。ローカルでの直接起動が制限されるブラウザでは、`python3 -m http.server 8000` をリポジトリルートで実行して `http://localhost:8000/wikidata-logo-lab/` を開く。

松戸の最新 `tiles-2km-geofabrik/index.json` を読み、そこに記載されたタイルを取得。同じブラウザ・同じオリジン（`shuma-fujita.github.io`）のKomorebi `localStorage` にある `komorebi3d:osm-tag-changes:v2:` 記録を読み取り専用で重ね合わせる。地図JSONにまだない店舗でも、保存記録に `brand:wikidata` があれば一覧に加える。地図のOSM versionが確定記録のversion以上なら重ね合わせない。**OSMへ登録しただけでKomorebi側に保存記録がない場合は検出できない。** 異なるブラウザ・プロファイルや `localhost` では共有されない。QIDごとに重複をまとめ、Wikidata P154とCommons imageinfoを参照する。**Q38076のファイル指定だけはKomorebi本体の現行 `wikidata-logo.js` に合わせている**。この参照ルールは今後Komorebi側の変更に追従が必要。

## カードの見方

- 元ロゴ：Commonsから取得した画像。ファイル名・寸法・出典リンク付き
- 現行：Komorebiの `inspectCommonsCorners` 相当の外周色抽出（完全透明の四隅なら白）。画像は未加工で表示するため、実ゲームのトリミングやUV比率まで再現するものではない
- 実験：reverse対象のアコム・サブウェイ・みずほ銀行では、背景色とロゴ画像を反転したプレビュー。それ以外は、不透明領域の外周で最頻色を抽出し、同系色が外周45%以上・内部35%以上の場合のみ背景候補とする**比較用の仮説**（未採用時は白）
- 比較表示は左「現行」、右「実験」の2列。reverse対象のアコム（Q4674469）・サブウェイ（Q244457）・みずほ銀行（Q2882956）は、透明背景のAlpha層を用いた比較実験もできる。不透明画像へのフォールバックはKomorebi本体のP154通常Reverse共通モジュールを直接読み込むため、画素変換ロジックのコピーを維持しない。Reverse Bottomの比較処理は廃止した。実験用Alpha層の変換はKomorebiの本番処理ではない。\n- 不透明率・可視率・外周/内部同色率・採用判定を表示。店舗名・QID検索、並び替え対応

**注意：** 実験判定は背景の正解を保証しない。透明文字ロゴ、色のある図形、部分透明やグラデーションなどで誤判定し得る。外周・内部比率の閾値は検証用の暫定値で、Komorebi本体に適用しない。現在のKomorebiにはファミマ等の固定背景や旧PNG由来の処理もあり、全店舗の実際の描画を完全に再現するツールではない。API/CORS・Commons画像の読込失敗はカードに表示し、成功扱いしない。

## 分離原則

Komorebi本体のソース・OSMデータを変更しない。devkitをKomorebiの依存にしない。GitHubの最新mainの地図と画像を都度取得する。追加の書き込み権限は不要。ブラウザでの実機表示と結果の目視確認は別途必要。

## リバース処理の共通化・検証

`node --test wikidata-logo-lab/tests/reverse-colors.test.mjs` で、Logo LabにP154のreverse実装コピーが存在せず、Komorebiの共通モジュールから取得することを検査する。単色ロゴ・2色ロゴの合成画像による画素回帰テストは、正本であるKomorebiの `tests/logo-color-reverse.mjs` に移した。Logo Labは実験用Alpha層の変換・診断を維持しており、これはゲームの実際のreverseとは区別する。実機表示のPASSを代替しない。

## Reverse診断（Logo Lab）

リバース対象のカードで「🔬 Reverse診断（画素数・判定マスク）」を展開すると、透明背景の画像について、主要色・白変換対象マスク・元色維持画素数・Alpha分布・不透明画素の純白変換数を確認できる。「診断ログをコピー」でQID付きの集計結果を共有できる。

- 白黒マスクは**白へ変換すると判定された領域**を示す。最終的な見た目とは異なる。
- 不透明背景のロゴは従来方式へフォールバックし、Alpha方式の詳細集計は表示しない。
- 診断はブラウザ上で実行し、Komorebi本体やCommonsの画像を変更しない。実機表示のPASSを代替しない。

現行の地図・個社設定は komorebi-world/main、Reverse共通モジュールは komorebi-world の固定SHA `c235e5e3f67e6a377457597ae648a5fb8dc90c90` を参照する。保存キー・読み取り専用方針は変更しない。
