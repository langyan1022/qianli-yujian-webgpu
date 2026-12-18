# 千里江山 · 步行、奔跑与招手动捕

本项目的 `cmu-walk.json` 使用 [CMU Graphics Lab Motion Capture Database](https://mocap.cs.cmu.edu/) 的 [第 7 号步行采集](https://mocap.cs.cmu.edu/subjects/07/)。源骨架为 [07.asf](https://mocap.cs.cmu.edu/subjects/07/07.asf)，动作文件为 [07_01.amc](https://mocap.cs.cmu.edu/subjects/07/07_01.amc)。原始文件未随项目分发。

`cmu-run.json` 使用同一数据库[第 9 号采集者的第 4 段跑步](https://mocap.cs.cmu.edu/search.php?subjectnumber=09)。源文件为 [09.asf](https://mocap.cs.cmu.edu/subjects/09/09.asf) 和 [09_04.amc](https://mocap.cs.cmu.edu/subjects/09/09_04.amc)。

`cmu-wave.json` 使用[第 141 号采集者的第 16 段 Wave Hello](https://mocap.cs.cmu.edu/search.php?subjectnumber=141&trinum=16)。源文件为 [141.asf](https://mocap.cs.cmu.edu/subjects/141/141.asf) 和 [141_16.amc](https://mocap.cs.cmu.edu/subjects/141/141_16.amc)。

The data used in this project was obtained from mocap.cs.cmu.edu.
The database was created with funding from NSF EIA-0196217.

## 使用范围

[CMU 首页](https://mocap.cs.cmu.edu/)允许在商业产品中使用这些数据，同时禁止单独转售动捕数据，包括转换格式后的数据。[官方 FAQ](https://mocap.cs.cmu.edu/faqs.php)允许复制、修改及再分发。请保留来源和使用范围说明，勿把试片单独当作动作资产包转售。项目的代码许可不替代这些数据的使用条件。

## 本项目的加工

三段原始动作都按 120 Hz 采集，按 30 Hz 重定向。步行和奔跑使用主角的 20 个人体关节，另有 3 条披风轨道取自原模型相应动作。脚趾与手指没有单独映射。控制器负责世界坐标中的水平移动。

1. 步行取 07_01 第 123 至 251 帧。根据目标模型的靴底重建髋位，按连续触地顶点的速度估算周期步幅。
2. 跑步取 09_04 第 41 至 129 帧。使用源片段的周期位移和髋部起伏，按目标靴底修正接地高度与支撑期髋部前后偏移，在腾空时恢复偏移。
3. 招手取 141_16 第 1 至 241 帧，从 2 秒放缓到 2.4 秒，用四元数加权平均平滑腕部和手臂的高频变化。只覆盖 13 个上身关节，减小躯干和未挥动的左臂相对待机姿态的偏移。髋、腿、披风保留当前游戏动作。主角没有独立指骨，手掌随腕部转动。

源骨架的 lowerneck、upperneck 和 head 共同驱动主角的 Neck 和 Head。重定向后在模型坐标系内校准三段动作的平均朝向，分别参照原版 Walk、Run 和 Idle。保留动捕的逐帧朝向变化，具体参数见 `target.headCalibration`。

三份 JSON 的 `source` 与 `target` 字段记录了原始文件及目标模型的 SHA-256、帧区间和采样率。JSON 中的关节轨道对应当前主角骨架。

## 街市与村落

17 套街市角色用 [fit-street-walk.mjs](../../../tools/fit-street-walk.mjs) 将同一段 07_01 步行重定向到各自的近景和远景骨架。工具按腿长调整步幅，校准支撑脚的鞋底与权重，把循环写入 GLB 的 Walk 动作，并在人物清单中记录 `walkSource` 和 `strideMeters`。另 8 套庭院角色由 [courtyard_walk.py](../../../tools/courtyard_walk.py) 适配这段动捕。游戏按角色实际移动距离推进步相，船员按甲板上的相对位移计步。
