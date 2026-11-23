# 🧭 OSMファサード診断（読み取り専用）

星乃珈琲店・ローソン・鳥貴族で、ロゴが思った壁に出ない理由を、実際のOSMタイルとKomorebiの壁面判定コードで調べるための、devkit専用診断ツール。

**Komorebi本体には何も追加しない。devkitがなくなってもゲームはそのまま動く。**

## 実行例（Node.js 20以上）

~~~bash
node tools/facade-diagnostics.mjs \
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
node tools/facade-diagnostics.mjs \
  --tile /path/to/tile.json \
  --selector /path/to/komorebi/komorebi3d/maps/entrance-wall-selection.js \
  --tile-grid /path/to/komorebi/komorebi3d/maps/tile-grid.js \
  --building-id way/123456 --output json
~~~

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
- `schema_version: 2`。既存フィールドは保持するが、新しい幾何学観測項目を追加した。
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

テストは `node --test tests/facade-diagnostics.test.mjs tests/facade-geometry-analysis.test.mjs`。**実タイル接続・Safari実機は、ユニットテストと区別して記録する。**

ソースのimport構成が変わって解析不能になれば処理を停止する。結果が空の場合は「該当なし」とし、勝手に壁番号を推測しない。
