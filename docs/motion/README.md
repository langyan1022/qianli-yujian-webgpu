# 主角动作对照

需要复查动作时，在项目根目录执行 `node tools/cmu-preview.mjs`，再用 `npm.cmd run dev` 启动开发服务。打开 `/output/motion/model.html` 可切换机位、叠加关节或按方向键逐帧检查。对照页只加载主角与动捕资源，按相同周期相位回放。游戏中的坡地校正和速度混合会改变实际姿态。

三份骨架对照也会写入 `output/motion/`。直接打开 `cmu-walk-preview.html`、`cmu-run-preview.html` 或 `cmu-wave-preview.html` 即可离线查看。这些临时页面都不随游戏发布。

在游戏内先落到平地，按住 W 漫步，按住 Shift + W 奔跑。主世界、汴京和花果山共用随游戏打包的走跑动捕。骨架或动作数据不兼容时自动使用模型自带的走跑动作。

在陆地站稳后按 Y 招手一次。移动、起跳或换乘时，手臂会在 0.22 秒内过渡到新动作。要直接查看服装和手势，访问 `/output/motion/model.html?gesture=wave`。左侧待机，右侧在同一个待机周期上叠加招手。

离线对照页只显示关节位置，彩线描出踝关节或右腕的轨迹。它们不包括游戏实时足底校正、服装蒙皮、地面碰撞或镜头移动。

## 实装边界

|动作|来源|周期|周期步幅|采样点|
|---|---|---|---|---|
|[步行](../../public/assets/motion/cmu-walk.json)|CMU 07_01|1.067 秒|1.378 米|33|
|[奔跑](../../public/assets/motion/cmu-run.json)|CMU 09_04|0.733 秒|2.657 米|23|
|[招手](../../public/assets/motion/cmu-wave.json)|CMU 141_16|2.400 秒|原地|73|

两个动捕片段共用按实际位移推进的相位。首末采样点相同。奔跑保留髋部上下起伏，并用支撑期连续触地的靴底顶点速度补偿前后位移。切换时按实际混合权重插值周期步幅。原地转向另用小幅抬脚和视线跟随。

平地测试检查骨架父子关系、四元数连续性、脚底高度和支撑期纵向滑速。运行时两条腿分别按髋、膝、踝求解，保留脚踝前后轨迹与跑步腾空量。`tests/hero-motion.test.js` 复测了连续斜坡、原地转身、台阶边缘和跳跃等状态。地形断面、手部接触与宽袖穿插仍需在实景中检查。

招手仅覆盖上身 13 个关节。主角没有独立指骨，无法逐指张合。原模型右腰有 28 个衣带顶点受到前臂牵引，加载该版本模型时将这些影响转回脊柱，保留原始 GLB 文件。专项测试对比修复前后的腰带边长，并检查重复输入、加载中起步、转入跳跃和换乘时的动作退出。

## 头颈校准

采集骨架从胸到头有 lowerneck、upperneck 和 head 三个关节，主角只有 Neck 和 Head。直接合并会把采集者的习惯姿态也带入动作，步行时出现颈部后仰、脸朝下的现象。

`tools/cmu-head.mjs` 在模型坐标系中统计头、颈和胸部的平均旋转。走、跑与招手的视线分别对齐主角原有的 Walk、Run 和 Idle。胸部前倾差异由头、颈均分。每个关节在所有采样点上应用同一个旋转修正，再换回局部四元数。这样保留真人逐帧点头和转头幅度，仅更改两条轨道。

`tests/cmu-head.test.js` 在原始 GLB 上每段检查 120 个相位，招手叠加待机。下巴前缘的混合蒙皮顶点与它完全跟随头骨时的位置相比，最大距离为步行 3.91 毫米、奔跑 9.63 毫米、招手 4.91 毫米。此距离用于检查颈部变形，不能用来判断面部网格有无裂缝。两侧高度还会受髋位和跑步腾空时刻影响。

## 离线复现

从[第 7 号目录](https://mocap.cs.cmu.edu/subjects/07/)下载 07.asf 和 07_01.amc，从[第 9 号目录](https://mocap.cs.cmu.edu/subjects/09/)下载 09.asf 和 09_04.amc，放在项目外同一目录。脚本只接受校验匹配的文件。复查已有剪辑无需重新下载。

生成招手动作还需要从[第 141 号目录](https://mocap.cs.cmu.edu/subjects/141/)下载 141.asf 和 141_16.amc。将这两个文件放在同一源目录。在项目根目录运行以下命令，其中 D:\Temp\cmu07 是示例路径。

```powershell
chcp 65001 > $null
$env:PYTHONUTF8 = '1'
$env:PYTHONIOENCODING = 'utf-8'
$env:PYTHONUNBUFFERED = '1'
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new()
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new()
$OutputEncoding = [System.Text.UTF8Encoding]::new()
node tools/cmu-walk.mjs D:\Temp\cmu07 walk
node tools/cmu-walk.mjs D:\Temp\cmu07 run
node tools/cmu-gesture.mjs D:\Temp\cmu07
node tools/cmu-preview.mjs
node --test tests/cmu-head.test.js tests/cmu-walk.test.js tests/hero-motion.test.js tests/hero-gesture.test.js
```

前三条命令会重写动捕 JSON，最后两条只生成临时预览和运行测试。动作来源与使用范围见 [SOURCE.md](../../public/assets/motion/SOURCE.md)。原始数据文件无需提交。
