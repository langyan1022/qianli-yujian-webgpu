# 花果山 · 猕猴

[桃林猕猴](peach-macaque.glb)由本项目的 `tools/build-peach-macaque.py`、`animal_sculpt.py` 和 `macaque_motion.py` 生成。使用同一套模型、骨架和七段动作，成年与幼年个体在体型、毛色、节奏和活动区域上有差异。靠近桃林里的猴群，等递桃提示出现后按 X 互动。

单体有 15,255 个顶点，29,594 个三角面，35 根变形骨骼。动作分别为 Bound、Watch、Perch、Eat、Offer、Pluck 和 Leap。运行时的行进、接桃和树间跳跃由 `src/huaguo` 下的场景逻辑驱动。

可编辑工程和骨骼、循环、面数检查留在 `source-assets/creatures/peach-macaque`，不随游戏装载。在项目根目录启动 Blender 5.2 后台重建一份新副本。

```powershell
chcp 65001 > $null
$env:PYTHONUTF8 = '1'
$env:PYTHONIOENCODING = 'utf-8'
$env:PYTHONUNBUFFERED = '1'
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new()
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new()
$OutputEncoding = [System.Text.UTF8Encoding]::new()
$out = 'source-assets/creatures/peach-macaque/.work/rebuild'
& 'D:/Blender 5.2/blender.exe' --background --factory-startup --python-exit-code 42 --python tools/build-peach-macaque.py -- --work "$out" --source "$out/PeachMacaque.blend" --out "$out/peach-macaque.glb"
```

若已安装 Blender 的 asset-qa、character-rigging、animation、game-optimization 技能脚本，可设置环境变量 `BLENDER_SKILLS` 指向它们的父目录，然后在命令末尾加 `--qa` 输出检查报告。
