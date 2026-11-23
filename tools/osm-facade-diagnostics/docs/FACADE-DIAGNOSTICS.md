# 🧭 OSMファサード診断（読み取り専用）

## 現行Komorebiへの引き継ぎ（2026-11-23）

**先に [現行実機PASS・ロジックとツールの引き継ぎ](facade-validation-handoff-2026-11-23.md) を読む。** 星乃珈琲店と鳥貴族は、ユーザーから現在のKomorebi表示に対するSafari実機PASS報告がある。基準コミット `828628277d184f5daa8ff6f0bd68e31a2bffd4db`。以下に記録する254/469/894棟の計算は旧 `9d072e9f4f57a9efb1176763ede5f8c9961b3732` を使った試作比較であり、現行mainで改めて実行・実機検証した結果ではない。

診断ツールの役割は原因の**読み取りと比較**。現行と試作を正解扱いせず、看板の自然さ・OSM分割耐性を独立に調べる。Node実行が環境上できない場合は実行済みと書かず、通常のGitHub読み取りに切り替える。Komorebi本体にdevkit依存を作らない。

星乃珈琲店・ローソン・鳥貴族で、ロゴが思った壁に出ない理由を、実際のOSMタイルとKomorebiの壁面判定コードで調べるための、devkit専用診断ツール。

**Komorebi本体には何も追加しない。devkitがなくなってもゲームはそのまま動く。**

## 実行例（Node.js 20以上）

~~~bash
node tools/osm-facade-diagnostics/facade-diagnostics.mjs \
  --tile ./tile_0_0_20261123090844.json \
  --ref <Komorebiの40文字コミットSHA> \
  --name "星乃珈琲店" --name "ローソン" --name "鳥貴族" \
  --output table
~~~

タイルはファイル、またはGitHub Pagesの公開HTTPS URLを指定できる。refのSHAに固定して以下を取得する。

- komorebi3d/maps/entrance-wall-selection.js（実際の自動ドア・ロゴ判定）
- komorebi3d/maps/tile-grid.js（2kmタイルの正確な投影中心）

ローカルにKomorebiがある場合は次のとおり。ネットワーク接続なしで動作可能。

~~~bash
node tools/osm-facade-diagnostics/facade-diagnostics.mjs \
  --tile /path/to/tile.json \
  --selector /path/to/komorebi/komorebi3d/maps/entrance-wall-selection.js \
  --tile-grid /path/to/komorebi/komorebi3d/maps/tile-grid.js \
  --building-id way/123456 --output json
~~~

## 自動ドア式「代表面中央」プロトタイプ（schema v3）

[試作ロジック](../facade-central-faces.mjs) ／ [専用テスト](../tools/osm-facade-diagnostics/tests/facade-central-faces.test.mjs)

建物名・ブランド・OSM way IDに依存しない、**比較専用の代替案**。現行Komorebiの `selectLogoWalls()` と一緒に出力するが、ゲームの選択を置換・修正しない。

1. 実際の `eligibleFacadeWalls(..., 0, blocked)` による非遮蔽壁と道路判定をそのまま受け取る。
2. 75cm以下で両隣がほぼ平行（25°以内）、短壁の折れ角が各70°以上なら「小さな折れ壁」としてつなぐ。**元からつながる壁は切らない。**
3. 同じ方向に続くOSMの分割壁を、長さ加重の向きが約40°以内の **代表面** にまとめる。短い折れ壁はグループのつなぎとして使い、独立した1面とは数えない。
4. 道路に面した幅1.2m以上の壁を少なくとも1枚含むグループを優先する。小さすぎる道路候補だけを理由に裏側へフォールバックしない。
5. 代表面を奇数個なら中央、偶数個なら中央2面の長いほうから選ぶ。選ばれた代表面の内部でロゴが収まる元OSM壁（1.2m以上）の中央付近を選択する。

**例：** 流鉄松戸ビルの道路側OSM壁 `0,1,2,3,4,5,6` は、短壁 `3,5` を数えず、`[0] / [1] / [2,4,6]` の3代表面になる。現行のロゴ候補 `[0,4]` に対し、試作は `[1]`。

診断のJSONには `buildings[].prototype_central_faces.chosen_logo_edges`、`representative_groups`、`prototype_comparison` を追加。テーブル出力でも比較結果を表示する。

**評価（2026-11-23、数値判定のみ）：** Geofabrik `tile_0_0_20261123090844.json`・Komorebi `9d072e9f4f57a9efb1176763ede5f8c9961b3732` の実コードを読み取り実行。
- 名前付き建物＋重点建物254棟：206棟不変、27棟でロゴ候補数減、21棟で同数の選択壁変更、増加0棟。
- 拡張894棟（タイル順で6棟おき＋名前付き建物＋重点7棟、上記254棟と重複あり）：773棟不変、89棟で候補数減、32棟で同数の選択壁変更、候補数増加0棟。元は0件→新規表示の建物も0棟。

**候補が減った＝表示が良くなった、ではない。** 894棟は松戸中央2kmタイル内の非無作為サンプルであり、全国的な正解率を示さない。また、実際の3D描画やPOIマッチの有無まで反映した看板数ではなく、建物輪郭に対する候補壁数の比較。完全なタイル全棟・実ブラウザ・Safariでの見た目確認は未実施。

`node --test tools/osm-facade-diagnostics/tests/facade-central-faces.test.mjs` は幾何学データを使う単体テスト（10件）。**OSMの外周開始頂点を変えるだけでロゴの場所が動かないこと**もテストしている。今回の試作は、全周が連続する輪郭では道路との距離・代表壁の方角・位置を使って決定的な開始位置を選び、候補が同点なら投影された物理座標を使って壁を選ぶ。実タイルの別抽出808棟で、最大3通りずつ計2,423通りの開始点変更を計算したところ、選択壁の不一致は0件。完全に同一な向き・座標の退化図形では最終的にOSM壁番号で同点処理するため、全入力に対する数学的な不変性を保証するものではない。代表面分割と本体描画の見た目は別の確認項目。

## 自然さの独立監査（schema v4）

[幾何学的な監査コード](../facade-naturalness-audit.mjs) ／ [監査テスト](../tools/osm-facade-diagnostics/tests/facade-naturalness-audit.test.mjs) ／ [自然さ・分割耐性の追加検証（469棟）](facade-naturalness-review-2026-11-23.md)

**前提：現行実装を正解とは扱わない。ロゴの増減も正否の基準ではない。** `naturalness_audit.current` と `naturalness_audit.prototype` の両方へ、次の観測情報を同じ条件で付与する。

- `review_signs_without_direct_road`：看板を置いた壁の中点では道路候補が成立しない。周辺の連続ファサードとして道路側に見えることはあり得るため、**誤配置とは断定しない**。
- `review_signs_on_narrow_walls`：選択したOSM壁の長さが3m未満。実際のブランド画像の縦横比・階の高さを考慮する前の注意情報。
- `review_close_parallel_pairs`：12m以内かつ向きが25°以内で近い2つのロゴ候補。別店舗・離れた正面なら自然なこともある。
- `signs[]`：建物内の候補位置・幅・法線・道路候補距離。**合否判定や総合「自然さ点数」は作らない**。

`naturalness_audit.prototype_geometry_stability` は、見た目の建物を変えないOSM表現上の変形を試す。

1. 輪郭の始点を移動（`rotate_first_vertex`）。
2. 同じ輪郭を逆向きに列挙（`reverse_winding`）。
3. 選んだOSM壁など最大3面をそれぞれ2分割（`split_one_wall`）。

前後でロゴ候補数と、元の平面上のロゴ中心位置の最大移動距離を比較。`geometry_sensitive` は候補数が変わるか、中心が **0.5mを超えて** 移動した検査ケースのフラグ。この0.5mは調査の優先順位を付けるための暫定閾値であり、人の目で自然な範囲の保証値ではない。

**重要な限界：** 分割テストは比較対象の道路向き・隣ビル遮蔽を固定する純粋な形状試験。実際の再読込による道路交差判定は再計算しない。現在のレンダラーと同様、ロゴ中心を個々のOSM壁の中点と仮定する。地図情報だけでは実店舗の看板位置・入口・外観上の正解は確定できない。

**2026-11-23 実タイル894棟の確認：** 上記の非無作為サンプルに対して、試作の自然さ監査を実施。894棟のうち885棟で少なくとも1つの分割試験に感度があり、181棟でロゴ候補数が変化、538棟でロゴ中心が2m超移動。頂点の逆順による位置変化は5棟、始点の移動による感度は0棟。**これらは「不自然な建物数」ではなく、入力表現による不安定性が発生する数。** また、選択壁の中点に直接の道路候補がない建物は現行61棟・試作64棟。3m未満の選択壁を持つ建物は現行298棟・試作284棟。12m以内の近接平行ロゴ候補を持つ建物は現行285棟・試作248棟。**どちらが正しいかは未評価**。

**次の設計候補：** 壁の枚数だけでなく、直線上の連続した物理的ファサードからロゴの**世界座標上の中心**を決める。1枚の壁が複数のOSM辺に分かれていてもロゴが消えたり大きくずれたりしないよう、必要なら画像UVを複数辺に分配する方法も試作する。ゲーム本体の変更前に建物形状や写真で確認する。

## 診断結果の見方

- osm_id / name：建物識別子と店舗名（部分一致、POI名も検索）
- edges[].index / length_m：OSM建物の壁番号と長さ
- outward_angle_degrees：外向きの方角
- neighbor_blocked：隣接建物によって塞がれた壁
- road_facing / road_eligible / road_obstructed / road_distance_m：道路候補と途中の遮蔽
- logo_drawable：ロゴの幅1.2m以上の面
- chosen_logo / chosen_door：取得したKomorebi実装で選ばれる壁
- actual_frontage_groups：実際のグループ関数をメモリ内で一時的に公開して取得する、壁群と選択結果
- road_highway / road_way_id：最短の対象道路が `steps`・`footway`・`primary` 等のどれか、元の道路way ID
- actual_frontage_groups[].net_heading_change_degrees：グループの先頭と末尾の壁の方角差
- actual_frontage_groups[].cumulative_turn_degrees：隣接壁の折れ角の累積値
- actual_frontage_groups[].gradual_major_bend：隣接壁同士は70°未満でも、グループ全体で70°以上方向が変わる場合の診断フラグ
- actual_frontage_groups[].frontage_midpoint_edge：グループの**外周長**で測った中点を含む壁
- actual_frontage_groups[].chosen_wall_midpoint_offset_m：グループ外周の中点と選択壁自体の中点の**外周に沿った距離**。空間上の直線距離ではない。現行ゲームが壁の中央に描画する際のずれの目安
- geometry_observations.micro_jog_edges：75cm以下の短い折れ壁で前後の壁がほぼ平行（25°以下）、前後の曲がりがともに70°以上の箇所
- geometry_observations.gradual_major_bend_groups / logo_wall_center_offset_over_2m_groups：注視すべきグループ番号。**問題確定や修正の指示ではない**
- origin_exact_for_tile：タイル座標を正確に再現しているか。tile-gridを省略した場合は近似と明記。

## 解釈上の注意

- この追加解析は **現行の選択結果を観測するだけ**。角度や短壁の基準を変更してロゴを再配置する機能ではない。
- 近隣建物候補の取得はKomorebi `map-builder.js` と同じ50mセル + 外側35mの照会に合わせた。道路区間の順序と元の `highway` 属性も保持する。
- `road_highway` は最も近い道路区間のタグ。階段や歩道でも道路候補として扱う現行Komorebiの処理をそのまま示す。車道だけが正しいとは判断しない。
- `schema_version: 4`。既存フィールドを維持し、自然さの**独立監査のための観測項目**を追加した。
- 画像の縦横比・店舗の入居階・ロゴ描画サイズ・OSM POIと建物の完全一致まで検証するものではない。診断結果だけでSafariの見た目をPASS扱いしない。

## 3店舗の検証手順

1. 実機スクショのタイル名・日時から、その時点の**実際のタイルJSON**を指定する。
2. 店名で絞り込み、同名の店舗があれば osm_id を見て building-id で再実行する。
3. 星乃・ローソンは中央付近の壁が道路判定やグループ分断で外れたか調べる。
4. 鳥貴族は同じ正面にある2面が別グループに入る原因を調べる。
5. 根拠が得られてからKomorebi本体の共通判定を修正する。角度や個数上限を推測で変えない。

## 境界と注意点

このツールは読み取り専用。GitHubやローカルファイルへの書き込み、ログ保存、ゲーム本体への注入は行わない。ソースコードとタイルをコミットや計測ログに複製しない。GitHubの固定コミットSHAを指定して、診断と実機を同じ版で比較する。

店舗POIを建物へ結びつけるのは診断用の簡易候補探索（内部または外壁約1m）。Komorebiの全業種マッチングの完全再現ではないため、曖昧な結果は building-id で確定すること。

テストは `node --test tools/osm-facade-diagnostics/tests/facade-diagnostics.test.mjs tools/osm-facade-diagnostics/tests/facade-geometry-analysis.test.mjs tools/osm-facade-diagnostics/tests/facade-central-faces.test.mjs tools/osm-facade-diagnostics/tests/facade-naturalness-audit.test.mjs`。**実タイル接続・Safari実機は、ユニットテストと区別して記録する。**

ソースのimport構成が変わって解析不能になれば処理を停止する。結果が空の場合は「該当なし」とし、勝手に壁番号を推測しない。
