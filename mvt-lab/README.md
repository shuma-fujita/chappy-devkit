# MVT Lab

[検証ページ](https://shuma-fujita.github.io/chappy-devkit/mvt-lab/)

World の MVT Actions から ZIP を取得し、ページで選択する。ローカルブラウザ内でデコードし、地物、XYZ境界、レイヤー、OSM ID、タグ、マニフェストと実ファイルの容量・地物数を確認する。建物の同一ID重複描画を切り替え可能。外部地図・OSM APIへのアクセスや製品への書き込みはない。デコーダのみ固定バージョンの外部CDNを使用する。

検証用上限: ZIP 100 MB、展開200 MB、1000タイル、50万地物レコード。全域配信ツールではない。境界接触・複数タイル出現数は診断値であり、原本との完全性や3D接続を保証しない。

実際のZIP読み込み・Safari動作は未検証。Komorebi本体から参照・依存しない。

## 3D single-tile device preview

[preview-3d.html](preview-3d.html) loads the published Matsudo center tile directly, verifies it with World MVT loader, and uses the pinned shared World mesh generator and Engine A. No legacy JSON fallback, edits, persistent storage, multi-tile rendering or remote-logo refresh. Uses fixed code/data SHAs. Visual and device tests are pending.
