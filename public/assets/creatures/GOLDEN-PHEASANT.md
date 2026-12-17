# 林下锦鸡

[锦鸡模型与动作](golden-pheasant.glb)由[建模脚本](../../../tools/build-golden-pheasant.py)和[骨架工具](../../../tools/animal_sculpt.py)生成。雄鸟的金冠、红腹和尾羽色块参考故宫博物院藏[《芙蓉锦鸡图》](https://www.dpm.org.cn/collection/paint/230125.html)。雌鸟在运行时沿羽片生成褐色横斑。贴地时分别采样两脚，冠羽与尾羽保留独立关节。

模型以米为单位，15 根骨骼，18,700 个顶点。近景、中景和投影分别用 36,644、12,800 和 4,398 个三角面。三段动作是行走（Walk，1 秒）、停栖（Rest，5 秒）和啄食（Graze，2 秒）。[群体代码](../../../src/world/golden-pheasant.js)负责远近切换和地面步幅。

## 重建

在项目目录使用 Blender 5.2 和 Node.js。设置 `BLENDER_SKILLS` 时导出前会调用 `blender-asset-qa`。脚本的预览和中间文件写入工作目录。

```powershell
chcp 65001 > $null
$env:PYTHONUTF8 = '1'
$env:PYTHONIOENCODING = 'utf-8'
$env:PYTHONUNBUFFERED = '1'
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new()
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new()
$OutputEncoding = [System.Text.UTF8Encoding]::new()
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P tools/build-golden-pheasant.py -- --work .work/pheasant --out .work/pheasant/full.glb --preview
node tools/horse-detail.mjs .work/pheasant/full.glb public/assets/creatures/golden-pheasant.glb
node --test tests/golden-pheasant.test.js tests/village-life.test.js
```
