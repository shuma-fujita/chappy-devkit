# Graphics Research

Komorebiの製品から独立した描画実験。ゲームを閉じて実施する。Engineの共通影・照明コードは固定SHAで読み込み、製品からdevkitへの依存は追加しない。

- [入口](index.html)
- [バッファ検証](graphics-buffer-probe.html)
- [影反映比較](shadow-relight-research.html)
- [検証記録](validation/README.md)

影反映比較は121〜5000個の独立物体を使う合成負荷試験。実際のOSM市街地とは異なる。MSAAなし。各方式・光源あり/なしを比較する。差分座標は左下原点で最大100件。画面サイズに応じて48 MiBの名目バッファ上限を適用する。実メモリ使用量ではない。

version 3の画質診断は頂点位置のinvariant指定あり/なしと、色差・ステンシル差を比較する。差分画像は最後の条件を表示する。性能比較のOFFは光源を維持し影だけ停止する。
