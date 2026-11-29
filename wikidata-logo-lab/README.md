# 🧪 Wikidata Logo Lab｜松戸Commonsロゴ実験

[ブラウザ実験画面](index.html) で、松戸のKomorebi用OSMデータから `brand:wikidata` を持つ施設を自動抽出し、ロゴを**一覧カード**で比較する読み取り専用ツール。

## 使い方

`index.html` をブラウザで開き、「松戸のロゴを取得・分析」を押す。ローカルでの直接起動が制限されるブラウザでは、`python3 -m http.server 8000` をリポジトリルートで実行して `http://localhost:8000/wikidata-logo-lab/` を開く。

松戸の最新 `tiles-2km-geofabrik/index.json` を読み、そこに記載されたタイルを取得。同じブラウザ・同じオリジン（`shuma-fujita.github.io`）のKomorebi `localStorage` にある `komorebi3d:osm-tag-changes:v2:` 記録を読み取り専用で重ね合わせる。地図JSONにまだない店舗でも、保存記録に `brand:wikidata` があれば一覧に加える。地図のOSM versionが確定記録のversion以上なら重ね合わせない。**OSMへ登録しただけでKomorebi側に保存記録がない場合は検出できない。** 異なるブラウザ・プロファイルや `localhost` では共有されない。QIDごとに重複をまとめ、Wikidata P154とCommons imageinfoを参照する。**Q38076のファイル指定だけはKomorebi本体の現行 `wikidata-logo.js` に合わせている**。この参照ルールは今後Komorebi側の変更に追従が必要。

## カードの見方

- 元ロゴ：Commonsから取得した画像。ファイル名・寸法・出典リンク付き
- 現行：Komorebiの `inspectCommonsCorners` 相当の外周色抽出（完全透明の四隅なら白）。画像は未加工で表示するため、実ゲームのトリミングやUV比率まで再現するものではない
- 実験：不透明領域の外周で最頻色を抽出し、同系色が外周45%以上・内部35%以上の場合のみ背景候補とする**比較用の仮説**。未採用時は白のプレビュー
- Reverse：アコム（Q4674469）・サブウェイ（Q244457）・みずほ銀行（Q2882956）に、Komorebi本体の色交換アルゴリズムをDevkit側で再現したプレビュー。その他のブランドは対象外と表示する。Komorebiの描画コードを直接呼び出すものではないため、本体のアルゴリズム変更時は同期が必要。\n- 不透明率・可視率・外周/内部同色率・採用判定を表示。店舗名・QID検索、並び替え対応

**注意：** 実験判定は背景の正解を保証しない。透明文字ロゴ、色のある図形、部分透明やグラデーションなどで誤判定し得る。外周・内部比率の閾値は検証用の暫定値で、Komorebi本体に適用しない。現在のKomorebiにはファミマ等の固定背景や旧PNG由来の処理もあり、全店舗の実際の描画を完全に再現するツールではない。API/CORS・Commons画像の読込失敗はカードに表示し、成功扱いしない。

## 分離原則

Komorebi本体のソース・OSMデータを変更しない。devkitをKomorebiの依存にしない。GitHubの最新mainの地図と画像を都度取得する。追加の書き込み権限は不要。ブラウザでの実機表示と結果の目視確認は別途必要。
