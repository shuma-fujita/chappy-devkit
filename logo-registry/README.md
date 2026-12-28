# Logo Registry

[プロダクト版](https://shuma-fujita.github.io/chappy-devkit/logo-registry/index.html) / [モック版](https://shuma-fujita.github.io/chappy-devkit/logo-registry/mock.html)

## 概要
ブランド名・ドメインでロゴを検索し、横長ロゴとシンボルロゴを登録・編集・削除する独立ツール。Wikidata QID、出典URL（画像ごと）、権利情報は任意項目。権利欄が空欄なら「未確認」と表示。画像はSVG/PNG/WebP/JPG/JPEG/AVIF、各5MB以下。AVIFはISO BMFFのftypに含まれるavifブランドとブラウザの画像デコードを確認し、変換せず元の形式で保存する。ブラウザがAVIFを表示できない場合は画像選択欄の下にエラーを出す。JPG/JPEGはJPEGシグネチャとブラウザのデコード結果を検証し、変換せず元の拡張子で保存する。プレビュー背景は白・黒・市松から個別に切り替えられ、画像データ自体は変更しない。

## ロゴ表示シミュレーター（mock / product共通）
`mock.html` と `index.html` の「検索・一覧」参照カードでは、**同じ`shared/ui.js`の1つの表示シミュレーター**を使用する。以前productだけに存在した「元画像／Reverse」の2択と2枚並列プレビューは廃止した。Horizontal / Symbolは1枚のプレビュー内で切り替え、Reverse ON/OFF、背景色指定なし（市松）・6色プリセット・カラーピッカー・HEX入力・「条件をリセット」を利用できる。条件リセットは見出し直下に固定し、選択中の種別だけをReverse OFF・背景色未指定に戻す。シミュレーターの操作状態はページ内の一時メモリだけで保持し、検索詳細が読み込まれて一覧が再描画されても維持する。ページを再読み込みした場合は初期化する。

初期状態は元画像と背景色指定なし（透過SVGは市松背景）。Reverse ONで背景色が未指定ならKomorebi共通Reverseから返された背景色をプレビュー領域全体に適用し、画像内部の背景はロゴから分離する。元から透明な画像はアルファを使って文字の輪郭を維持。四隅がほぼ同色の不透明画像は、元画像と加工画像の左右端を比較して単色の水平背景帯も透過分離し、白い帯の長方形などが残らないようにする。複雑な不透明背景を安全に分離できない場合は従来画像へフォールバックする。Reverse OFF時の元画像のデザインは維持し、背景色を指定したときだけプレビューの色を変更する。

Reverseの色判定・色交換とロゴ／背景の分離アルゴリズムは **Komorebiの `komorebi3d/maps/logo-color-reverse.js` が唯一の正本**。Devkitは必要なときに動的importして呼び出し、画像加工アルゴリズムをコピーしない。mock / product / ビル編集用Pickerは同じ `shared/ui.js` を利用する。SVGをベクターのまま直接Reverseする新画質方式は別工程。

通常の検索シミュレーターはプレビュー専用で、**画像ファイル、Registryのmetadata.json、Komorebiのlogo-mappings.jsonには保存しない**。登録・編集・「管理・承認」カードは変更なし。通常の汎用Picker（`?view=picker`）は従来のv1ドメイン選択通知のまま。Komorebiのビル編集がiframeで開く `?view=picker&editor=1` の場合だけ同じシミュレーターを表示し、選択時にhorizontal/symbol別の `reversed`（boolean）・`background` を含むv2通知を送る。Komorebi側が通知を検証して、明示的にPATで保存した場合だけKomorebiのlogo-mappings.json v2を変更する。Devkitの認証・ロゴ登録編集・GitHub保存フローは変更しない。

mockには実際の公開Registryの鳥貴族（背景付きSVG）とほけんの窓口（透過SVG）を初期表示する。両方ともSymbolは未登録で、選択時はその旨を表示する。ユーザーのSafari実機PASSはLogo Registryのmock版・product版に対するもの。ビル編集iframeの設定付きPickerとKomorebiのA/B描画は別途実機確認が必要。

## UIの共通化
`index.html`（product）と`mock.html`（mock）は、同じ`shared/style.css`と`shared/ui.js`を読み込む。DOM/デザイン/入力欄/ロゴプレビュー/画面操作は共通で、`data-mode`により保存先のみを切り替える。
- mock：鳥貴族・ほけんの窓口の公開済みロゴを参照して開始。追加・編集・削除はメモリ内のみで、再読み込みで初期化。実APIへの書き込みなし。
- product：公開`index.json`から一覧を読み込む。管理者トークンで認証したときだけGitHub mainへ書き込む。

## 汎用Logo Picker（公開・読み取り専用）
[単独Picker](https://shuma-fujita.github.io/chappy-devkit/logo-registry/index.html?view=picker) / [鳥貴族の検索例](https://shuma-fujita.github.io/chappy-devkit/logo-registry/index.html?view=picker&q=%E9%B3%A5%E8%B2%B4%E6%97%8F)

`index.html?view=picker` は検索・選択専用の画面。登録・管理・認証欄は非表示、ドメインとロゴ画像を登録したブランドのみ選択可能。任意の `q=` で検索語を初期入力する。横長画像・シンボル画像のどちらをタップしても同じブランドのドメインを選択し、画像種別の使い分けは利用側で決める。

画像タップ時にはJSONを画面に表示してコピー可能にする。iframe内ではさらに、親ウィンドウへ標準の `postMessage` で次のJSON互換オブジェクトを通知する。特定のアプリ、OSM、保存先を知らない汎用機能。

```json
{"type":"logo-selected","version":1,"domain":"torikizoku.co.jp"}
```

送信先オリジンは原則 `document.referrer` から求める。参照元を隠す環境では `targetOrigin=https%3A%2F%2Fexample.com` のように明示可能（URLのオリジン部分のみ）。特定できない場合は通知せずJSONコピーに留め、`'*'` で送信しない。呼び出し元は `event.source === iframe.contentWindow` に加え `event.origin` を検証し、`type`・`version`・`domain` の形式を確認すること。GitHub Pagesでは異なるリポジトリでも同じオリジンになり得るため、originだけに依存しない。認証・保存APIは提供しない。


### Komorebiビル編集から開く設定付きPicker

`index.html?view=picker&editor=1` は通常Pickerと同じiframe/sandbox/選択通知を利用する。ビル編集であらかじめ紐付いているドメインと設定（`linked` / `display` クエリ）を渡した場合は、そのドメインのプレビューだけ既存設定で初期化する。その他のロゴは初期状態で表示し、選択した画像種別の設定も含めた次の通知を送る。

```json
{"type":"logo-selected","version":2,"domain":"torikizoku.co.jp","logos":{"horizontal":{"reversed":true,"background":"#E6BD35"},"symbol":{"reversed":false,"background":"auto"}}}
```

`reversed: true/false` はReverse ON/OFF、`background: "auto"` は手動指定なしを表す。変更していない画像も含めて2種類の設定を明示する。選択通知は設定保存ではなく、Komorebi側がデータの形式・通知元iframeを検証したうえでGitHub保存する。通常Pickerのv1通知は後方互換で維持し、`allow-same-origin` を追加しない。

## データ構造
```
logo-registry/
  index.html
  mock.html
  README.md
  index.json                  # id・brand・domainだけの検索用インデックス
  shared/
    ui.js                     # 両ページ共通UI
    logo-metadata.js          # 新旧ロゴ詳細の検証・形式正規化
    style.css                 # 両ページ共通スタイル
  js/
    github.js                 # GitHub APIの認証・Git Data一括コミット
  logos/
    example.co.jp/
      metadata.json           # ブランド詳細・ロゴ情報の正本
      horizontal.svg
      symbol.jpg   # JPG / JPEG も登録可能
```
検索インデックス `index.json` の各レコードは **`id` / `brand` / `domain` の3項目だけ**。ブランドの詳細（QID、権利、日時、ロゴの形式・寸法・出典など）は `logos/<domain>/metadata.json` を正本とする。検索一覧はインデックスのみで絞り込み、画面に見えるブランドの詳細だけ個別取得する。公開ロゴPickerもこの方式を利用する。画像の拡張子は登録した形式を保持する。metadataの `logos` は `horizontal` / `symbol` をキーとするオブジェクトで、各エントリーは `ext` / `width` / `height` / `source` のみ保持する（縦横比は幅÷高さで計算）。ファイル名は `<type>.<ext>` を組み立てるため、`type` / `file` / `ratio` は保存しない。フォルダ名はドメインから一意に決まるためmetadata内の `folder` も保存しない。初期UIの画像枠は2枠。旧配列形式は読み取り互換のみ維持する。

`logos/<domain>/metadata.json` の例：

```json
{
  "id": "brand-uuid",
  "brand": "店舗名",
  "domain": "example.co.jp",
  "logos": {
    "horizontal": {"ext": "svg", "width": 180, "height": 90, "source": ""}
  }
}
```

※上記は主要フィールドの例で、実際のmetadataにはQID・権利・作成／更新日時も含む。

**ドメインが唯一の必須入力項目。** ブランド名・QID・権利情報・出典URLは任意。ドメインを正規化・検証して `logos/<domain>/` を保存先に使い、従来の `no-domain-<UUID>` フォルダは新規作成しない。IDは従来通り自動生成して保持する。インデックスとmetadataは1コミットで整合的に更新する。編集・削除時はGitHub `main` の最新metadataの `updatedAt` と編集開始時の値を照合し、他の操作による更新を誤って上書きしない。

## SVGの埋め込みビットマップ対応
SVG内部の `<pattern><image xlink:href="data:image/png;base64,..."></pattern>` のような、PNG/JPEG/WebP/AVIFを自己完結で埋め込んだロゴを許可。画像の実データの形式も検証する。画像編集ソフト由来の `data-name` は表示に不要なメタ情報として保存前に除去する。画像ファイルの形式と見た目は変換しない。
外部画像URL、data SVG、スクリプト、イベントハンドラー、外部定義付きXMLなどは従来どおり拒否し、許可属性の制限を維持する。

## SVGの安全なCSS対応
SVGのCSSは単一のクラスだけでなく `.cls-1, .cls-2 { stroke-width: 0px; }` のような複数クラスの指定、`fill` / `stroke` の16進色指定、数値の `stroke-width` を許可する。その他のCSS、外部リソース、スクリプト、任意セレクターは拒否する。

## ファイル選択・プレビュー診断
画像選択欄のすぐ下にファイル名・サイズ・処理段階・失敗理由を表示する。読み込みと画像表示の待機には各8秒の上限を設け、失敗時も選択ファイル名を自動で消さない。再選択時は同じファイルを選び直せる。選択ダイアログがキャンセルされた場合はその旨を表示する。GitHubへは明示的に保存した場合のみ書き込む。Chromeで発生した個別の選択失敗の直接原因はまだ未確認。

## GitHub認証と保存
GitHub fine-grained Personal Access Token を管理者が自分のブラウザに入力する。対象は`shuma-fujita/chappy-devkit`リポジトリ、Contents: Read and write 権限。トークンは`github.js`のメモリだけに保持し、ローカルストレージ、URL、コミット、GitHub Pagesのファイルには保存しない。共有端末ではログアウトまたはページを閉じる。**トークンをチャットやIssueなどへ貼り付けないこと。**

登録・編集・削除を確定すると、現在のmainヘッドを取得し、画像・metadata.json・index.jsonを同じGit treeにまとめ、1回のコミットでmainへ非強制更新する。途中の失敗ではmainを更新しない。別操作が先にmainを更新した場合はエラーとし、上書きしない。削除前には確認ダイアログを表示。保存後のGitHub Pages公開とブラウザ更新には時間差がある。

**現時点の制限：** ブランドのドメイン変更はフォルダ移動を伴うため編集画面で無効。変更したい場合は一度削除して再登録する（内部IDや履歴は引き継がれない）。古い画面で同じブランドを編集した場合の更新日時衝突判定や、画像の実機保存テストは未検証。公開Pagesはアクセス制御できない。公開リポジトリの履歴や画像も誰でも読める。

## セキュリティと利用条件
SVGは許可要素・属性の制限を行い、スクリプト・外部参照を拒否する。外部から入手した不明な画像は権利を確認してから登録すること。GitHub Pagesの同一オリジン配信を使うため、取り込んだSVGの安全性を完全に保証するものではない。認証はGitHubが実際に書き込み権限を判定する。将来的な一般ユーザー投稿・承認処理は未実装。

## 検証区分
ソースの構文チェックは行ったが、GitHub認証・実画像アップロード・コミット・GitHub Pages配信・iOS Safariの実機PASSは未実施。これらの確認前に本番運用を保証しない。Komorebiは本ツールに依存しない。

### SVGマスク・ドロップシャドウ
アップロードではマスクの座標系と `mask-type:alpha` / `mask-type:luminance` のインライン指定、SVG内部参照のフィルター、`feFlood`・`feColorMatrix`・`feOffset`・`feGaussianBlur`・`feComposite`・`feBlend` の限定した描画属性を許可する。任意のインラインCSS・外部参照・外部画像フィルターは許可しない。マスク・フィルターのSVG直接Reverseは未対応。安全な内部clipPath参照は共通処理で保持する。

Reverseは元の背景色と主要ロゴ色を交換し、透明背景の既定文字色は白（ラスタと同じ）。手動背景色は交換後の背景にのみ適用する。

Reverse共通モジュールの参照先は komorebi-world の固定SHA `0c21d195dda1afe5328bf258398ec23ee36ac1f9`。World更新時に必要に応じて参照を更新する。Registryの保存先・認証設定は変更しない。
