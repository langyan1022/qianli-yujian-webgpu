# 林间梅花鹿

[模型与动作](garden-sika.glb)供汴京后苑、艮岳、延福宫、琼林苑和主世界林地共用。参考[上海自然博物馆藏品资料](https://www.snhm.org.cn/cpjc/info.htm?eid=628)和[河北科技师范学院生物标本馆](https://bhm.hevttc.edu.cn/info/1186/2536.htm)描述的体尺、鹿角分支、夏毛与臀斑。几何、毛色、骨架和动作均由[本项目脚本](../../../tools/build-sika-deer.py)生成。

模型以米为单位，局部正 Z 轴朝前。27 根骨骼驱动 37,920 个三角面。中景与投影使用同一套顶点，分别取 12,782 和 4,394 个三角面。四叉角完全绑定在头部的独立子骨骼上，雌鹿和幼鹿在运行时将角收在头内。两侧皮毛有意共用斑纹贴图，不能在此 UV 上烘焙左右不同的光照。

## 重建

在项目目录使用 Blender 5.2 与 Node.js。若设置了 `BLENDER_SKILLS`，同步运行 `blender-asset-qa` 的游戏模型检查。镜像毛色会产生预期中的 UV 重叠提示。
```powershell
chcp 65001 > $null
$env:PYTHONUTF8 = '1'
$env:PYTHONIOENCODING = 'utf-8'
$env:PYTHONUNBUFFERED = '1'
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new()
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new()
$OutputEncoding = [System.Text.UTF8Encoding]::new()
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P tools/build-sika-deer.py -- --work .work/sika --out .work/sika/full.glb --preview
node tools/horse-detail.mjs .work/sika/full.glb public/assets/creatures/garden-sika.glb
node --test tests/garden-sika.test.js tests/lake-buffalo.test.js
```

## 路线与动作

1. `Walk` 的四拍步幅为 0.81 米，支撑相占周期的 64%。由实际行程驱动步态，在坡面修正腕、跗与蹄的位置和朝向。
2. `Rest` 长 6 秒，`Graze` 长 8 秒。随路径减速停步，前方地面陡升时减少低头幅度。玩家靠近时保留身体与头部的碰撞空间。
3. [林地选点](../../../src/world/woodland-deer.js)使用树干索引，[宫苑选点](../../../src/bianliang/garden-wildlife.js)使用实际山路、岸线和植物分布。中近景复用 12 套骨架实例，较远处用同一模型的投影网格，按近景的站姿和取食姿态生成实例。
