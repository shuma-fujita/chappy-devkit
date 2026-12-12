# Controller Research

既存Playの操作を同一オリジンiframe内で受動観測する研究ツール。本体の変更・依存追加なし。

[記録画面](index.html) / [検証状況](validation/README.md)

Play起動完了後、指を離して記録開始し、普段どおり操作する。指を離して記録終了、JSON出力。Builder接続・画面切替・再読み込みは避ける。記録はメモリのみ、外部送信なし。20万イベントで自動停止。非表示・フォーカス喪失・iframe再読み込みで停止。

JSON schemaVersion 1: iframeのtimeOriginを基準とするイベント時刻、観測時刻、pointerId、CSS px座標、接触幅・高さ・圧力、開始時の領域矩形・viewport・DPR、resize、操作領域と同時指数による推定ラベルを記録する。圧力等はブラウザが報告した値であり実測圧力の保証なし。candidateは既存の1移動/2カメラ制限を近似するだけで、内部状態・実際の動作・意図の正解ではない。タップは事後に軌跡から分析する。開始前の指、無効化やリセット、失われたイベントは完全には判定できない。終了時のopenPointersは不完全な軌跡として扱う。

分析画面・判定アルゴリズムは実測後に検討する。左右位置を分類特徴に使わず、操作開始後の時間窓で評価する。iframeによる画面寸法・操作感の変化も確認する。

## WebViewスクロール対策

親ページを固定し、iframe内のルートでスクロール連鎖を抑止する。Playの mountGameScrollGuard と同様、ゲーム領域から始まった touch.identifier の touchmove のみ non-passive listener で preventDefault する。記録の有無にかかわらず有効。子ページのパネルスクロールは禁止しない。iframe再接続時にリスナーを解除する。Play本体のファイル変更なし。

## カメラ操作調整

同一オリジンの研究用iframeでPlayの明示的な実行時調整口に接続。7項目をスライダーで即時反映し、標準値に戻す・JSONコピーが可能。調整値は現在のiframeセッションだけに適用し、永続化やGitHub更新は行わない。折りたたんでゲーム操作を試せる。既存のログ記録・スクロール対策は維持する。PlayにDevkitへのimport依存は追加しない。接続には対応するPlay公開版が必要。

カメラ感度は標準1.00の倍率（0.25〜1.75、0.05刻み）。コピーするJSONの cameraSensitivity も倍率。Play調整口への送信時だけ基準係数0.0055 rad/pxを掛け、角度の理論値にも同じ変換を適用する。他のパラメータの単位・値は変更しない。

研究用初期値・リセット値は threshold=180, decay=1, stopSpeed=10, maxSpeed=300, windowMs=100, idleMs=100, cameraSensitivity=1。各スライダーの中央に一致させ、接続時に研究用iframeだけへ適用する。初期値は通常Playの標準設定と一致する。研究中の変更は通常Playへ永続化しない。windowMsは離す直前の速度推定窓、idleMsは最終移動イベントからの経過時間による慣性禁止条件。
