# Graphics Research

Komorebiの製品から独立した描画実験。ゲームを閉じて実施する。Engineの共通影・照明コードは固定SHAで読み込み、製品からdevkitへの依存は追加しない。

- [入口](index.html)
- [バッファ検証](graphics-buffer-probe.html)
- [影反映比較](shadow-relight-research.html)
- [検証記録](validation/README.md)

影反映比較は121〜5000個の独立物体を使う合成負荷試験。実際のOSM市街地とは異なる。MSAAなし。各方式・光源あり/なしを比較する。差分座標は左下原点で最大100件。画面サイズに応じて48 MiBの名目バッファ上限を適用する。実メモリ使用量ではない。

version 3の画質診断は頂点位置のinvariant指定あり/なしと、色差・ステンシル差を比較する。差分画像は最後の条件を表示する。性能比較のOFFは光源を維持し影だけ停止する。

version 4: AA比較は現行型4x MSAA、新方式AAなし、新方式のFXAA系画面空間フィルタを同一解像度で2回ずつ比較する。カメラ回転は目視用。48 MiB名目上限は比較共通の36 bytes/pixelで適用。画面空間AAは追加フルサイズバッファ不要。実際のGPUメモリ・時間ではない。品質診断はAAなしの中間出力を比較する。

- [物理照明・散乱精度研究](physical-lighting/README.md)

- [遮蔽カリング研究](occlusion-lab.html)：個別メッシュ1600/3600棟、固定SHAの現行Engine ShadowVolumePassを直接使用するZ-failステンシル影。全影維持と押出ボリュームの保守的な視錐台カリングを比較。簡易影色・太陽1光源。製品の照明処理とは異なる。

 v14: 全押出視錐台判定に押出区間と受光範囲の光垂直投影を追加して比較。