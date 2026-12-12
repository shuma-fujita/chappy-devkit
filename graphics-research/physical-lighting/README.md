# 物理照明研究

Engine固定SHA 973b8d8351a3ff8e5c430fcbdc148461e1118e31 の単一散乱を比較。32/64/128/256/512分割、視線高度90/45/5/0度、440/550/680nm。参照は別経路の512×512積分（厳密解ではない）。各波長入射照度1。Worker内で計測しJSON保存可能。GPU診断は独立WebGL1で空・表示変換・透過LUTを比較。製品A/B全体は未検証。製品変更なし。

[研究画面](index.html)

[GPU診断](gpu-diagnostics.html)

16bit RG符号化でreadPixels、範囲外はBで検出。暫定比較基準は量子化2刻みまたはCPU値の0.1%の大きい方。独立GPU診断26条件PASS。

[材質反射比較](material-lab.html): 独立WebGL1とThree.js 0.160.1のLambert平面比較。現行直接光係数と共通Lambert式を比較。材質は線形反射率、表示はsRGB統一。製品の旧グレード・影・材質入力経路は対象外。実機未確認。
