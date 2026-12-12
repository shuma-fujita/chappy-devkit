# Controller Research

Playの同一オリジンiframeでカメラ操作の実機調整・慣性診断を行う独立補助ツール。[調整画面](index.html) / [検証状況](validation/README.md)

7項目をスライダーで即時反映し、標準値に戻す・設定JSONコピーが可能。標準値は threshold=180, decay=1, stopSpeed=10, maxSpeed=300, windowMs=100, idleMs=100, cameraSensitivity=1。感度は倍率で、調整口では0.0055 rad/pxを掛ける。変更はiframeセッション内のみ。通常Playへの永続化なし。

慣性診断は自動記録。直近150ジェスチャーを保持し、同時・単独の発動数、推定速度、最終サンプルからの時間、判定理由を表示。発動初速はPlay内部の実値。速度・不発理由はEngineと同じ条件でサンプルから再計算した推定。コピー用JSONには移動イベント数、同一・逆転時刻、最大イベント間隔、最大フレーム間隔、設定、速度窓のサンプルも含む。自機操作は移動指の接触有無で判定し、実際の移動量ではない。診断は離した瞬間の発動を対象とし、その後の中断は対象外。開始・終了操作不要、外部送信なし。旧タッチ意図分類用の記録機能は不採用として廃止（Git履歴に保持）。

親ページ固定・iframe内スクロール連鎖抑止・ゲーム領域限定touchmove抑止を維持。PlayはDevkitに依存せず、研究用iframe限定の調整口を公開する。

慣性計算時刻を performance.now() に変更したPlayに対応。start/t/lastEvent/samples.t は受信時刻、rawStart/rawEnd/rawLastEvent は元イベント時刻。sameTime/reverseTime/maxGap は受信時刻、rawSameTime/rawReverseTime/rawMaxGap は元時刻の集計。元時刻重複数を画面にも表示。実機で改善を確認する。

履歴クリアはDevkitがPlay iframe内のゲーム面右上に注入する最新ログ付き操作バーに配置。親ページへのフォーカス移動を避け、入力領域の兄弟要素として履歴だけを消す。親の診断欄にも最新結果を常時表示し、一覧は新しい順・更新時先頭表示。通常Playのファイル変更なし。同時タッチの実機確認が必要。
