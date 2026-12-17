# 骊珠廊桥 · 听剑

网页版直接使用 `public/assets/humans` 中的运行时模型和压缩贴图。原始工程、绑定资料与 8K 母版留在本地制作目录。下文重建步骤需要自行准备有使用许可的原件。

在本地打开 `LizhuImmortal.blend`，在动作编辑器选 `Resonance` 查看廊桥相遇的 15 秒动作，`Listen` 是 8 秒待机。两段均为 30 帧每秒。游戏里的虚影、景深遮挡与明暗变化在 WebGPU 里合成，直接打开模型看到的是服饰和身体的实体底色。

## 源文件与绑定

- 剑仙子由用户提供的「古装女 02」工程副本改制。保留原头脸、发型走势和身高比例，收细身形，重做交领白绢、绣边透纱、玉带、流苏、披帛和眉心剑钿。原装与原花钿隐藏，原件留在项目外。
- `制作资料/G_skin.json`、`G_skin.npz` 与同目录的原始网格和发束数据保留完整。原骨架有 539 个关节，其中 232 个有绑定矩阵，原网格对 160 个关节有实际权重。部分辅助关节位置为估算值。保留八组校正数据，未移植 Maya 的控制器约束。
- 导出的 GLB 保留 539 个关节，换装后 147 个关节带有游戏网格权重。每个顶点使用权重最高的四项并重新归一化，导出时的损失分布见 `qa/packing.json`。披帛和袖纱各有 36 个动作形态，头发按发束蒙皮。原工程中的权重没有截断。
- `8k` 存放月白内裙和烟青外纱两套 8192 × 8192 的 BaseColor、法线、ORM 母版。`8k/portable` 存放内嵌于 GLB 的两张 4K 颜色图。独显支持 BC7 时，游戏在廊桥附近按需加载四张带 14 级 mip 的 KTX2，用 RG 保存切线法线的 XY，BA 保存粗糙度与金属度。
- `.work/original` 是本地受许可的原包副本，不随网页发布。迁移工程时一并保留该目录下的 `Blender_Review` 和 `94-_GuZhuangNv2/Tex` 相对结构。可对照 `制作资料/original-hashes.txt` 复核原件。请勿把制作原包放进 public。

## 复建与验收

在游戏根目录打开 PowerShell。需要 Blender 5.2、uv 与 Python 3.13。只重建模型可以直接使用已保存的 8K 母版和 4K 贴图。

```powershell
chcp 65001 > $null
$env:PYTHONUTF8 = '1'
$env:PYTHONIOENCODING = 'utf-8'
$env:PYTHONUNBUFFERED = '1'
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new()
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new()
$OutputEncoding = [System.Text.UTF8Encoding]::new()
$blender = 'D:/Blender 5.2/blender.exe'
$fc = (Resolve-Path 'source-assets/characters/lizhu').Path
$pr = "$fc/.work/original"
$out = "$fc/.work/rebuild"
$py = "$fc/.work/py313/Scripts/python.exe"
if (!(Test-Path -LiteralPath $py)) { uv venv --python 3.13 "$fc/.work/py313" }
uv pip install --python $py -r tools/lizhu-immortal/requirements.txt
if ($LASTEXITCODE) { throw '请检查 Python 环境' }
& $py tools/lizhu-immortal/maps.py "$pr/94-_GuZhuangNv2/Tex" "$out/maps"
if ($LASTEXITCODE) { throw '原版贴图转换失败' }
Copy-Item "$fc/8k/portable/*.webp" -Destination "$out/maps"
& $blender --background --factory-startup -t 4 --python-exit-code 42 --python tools/lizhu-immortal/build.py -- --copy "$pr/Blender_Review/GuZhuangNv.blend" --dest "$out" --maps "$out/maps" --fabric "$fc/8k" --source
& $blender --background --factory-startup -t 4 --python-exit-code 42 --python tools/lizhu-immortal/verify_source.py -- --project "$out/LizhuImmortal.blend" --report "$out/inspection.json"
Get-FileHash "$out/spirit.glb", public/assets/humans/lizhu-immortal.glb
```

修改织纹时，在上面的 `build.py` 步骤前运行以下两条命令，并将 `--fabric` 指向 `"$out/8k"`。织纹和压缩依赖已列入 requirements.txt，还需要 Node.js。

```powershell
& $py tools/lizhu-immortal/weave_maps.py "$out/8k"
& $py tools/lizhu-immortal/bc7.py "$out/8k" "$out/lizhu" --portable "$out/maps"
```

`qa/source.json` 记录了重新打开 Blender 工程后对九个时刻的骨骼与衣发采样。分部检查与面数预算见 `qa/release-*.json`，其中保留了接缝和相邻表面的警告。完整模型约 60.3 万三角面，只在廊桥附近加载。游戏内还应从「游历」选择「骊珠廊桥」，走到剑条上方按 X，确认眼睛、额饰和袖纱的遮挡，并在远离后返回一次。
