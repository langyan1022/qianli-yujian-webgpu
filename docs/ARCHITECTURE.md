# 架构与资产管线说明 (Architecture & Asset Guide)

## 1. WebGPU + TSL 渲染架构

画卷、汴京、龙谷和花果山共用本地 Three.js r188-dev 快照。画卷、汴京和花果山使用 WebGPU，龙谷通过 `valley-engine.js` 使用相同核心的 WebGL2 渲染器，以保留剧情分镜、着色器和水面反射。版本与复验方法见[引擎快照与跨界交接](three-realms.md)。

- **统一材质基类** (`src/tsl/material-base.js`)：`SongStandardNodeMaterial` 与 `SongLambertNodeMaterial` 暴露 `localPositionNode`（实例化前局部形变）与 `postDiffuseColorNode`（选择性染布与皮肤暖光微调）。
- **静态合批与动态裁剪** (`src/song-imperial-bianliang.js`)：城郭建筑在启动阶段经 `consolidateGroupByMaterial` 合并为 `<= 280` 个网格桶（浏览器端大桶按 4×4 750m 细粒度视锥裁剪），动态地标与阴影网格按距离分级开关。
- **启动预热**　着色器与主场景分帧预热。首次加载时间受设备、画质和缓存影响，按实际可操作时刻统计。

[廊桥相遇](../src/world/lizhu-meeting.js)负责触发、动作与还原玩家状态。[八镜分镜](../src/world/lizhu-score.js)统一定义 15 秒的镜位、字幕、音色、手部目标。剑仙子使用[单独的深度和颜色目标](../src/tsl/lizhu-apparition.js)，最后与画卷合成。人物只透过一层，不会透出自己的后脑和口腔。完整骨架和服装制作记录见[角色交接](../source-assets/characters/lizhu/README.md)。

「歇剑」菜单的模板和键盘翻页在 [scroll-menu.js](../src/scroll-menu.js)，状态和操作分发在 [ui.js](../src/ui.js)。汴京通过[东京游录](../src/bianliang/city-guide.js)管理目的地、出行和设置。跨界时保留画卷，暂停原场景绘制，返回时卸载子页面。

## 2. 北宋人物双级 LOD 与四象限贴图规范

所有 Blender 导出的北宋骨骼人物（`public/assets/humans/song-*.glb`）遵循统一的 **1024×1024 四象限 PBR Atlas** 规范：

| Atlas 区域 | Blender UV (`u, v`) | glTF/Three.js UV (`v_gltf = 1 - v`) | 用途 | WebGPU TSL 行为 |
| --- | --- | --- | --- | --- |
| **Q0** | `u ∈ [0, 0.5], v ∈ [0, 0.5]` | `u < 0.5, v >= 0.5` | MakeHuman 面部与五指手肤色 | 保持原肤色 + 暖光通透微增 |
| **Q1** | `u ∈ [0.5, 1.0], v ∈ [0, 0.5]` | `u >= 0.5, v >= 0.5` | 外袍丝绸 / 麻布主衣料 | 按市民衣色选择性染色（保留暗纹与褶皱） |
| **Q2** | `u ∈ [0, 0.5], v ∈ [0.5, 1.0]` | `u < 0.5, v < 0.5` | 3D 亮泽眼珠（左半）+ 乌发（右半） | 100% 原生 PBR，不染色 |
| **Q3** | `u ∈ [0.5, 1.0], v ∈ [0.5, 1.0]` | `u >= 0.5, v < 0.5` | 铁甲/衣襟、鎏金、中单白领、熟革靴帽 | 100% 原生 PBR，不染色 |

### 替换自定义女性头模 / 全身 GLB 指南

1. 可使用 [tools/references/asian-female-face-2d-front.jpg](../tools/references/asian-female-face-2d-front.jpg) 在外部 3D 生成工具中生成高精度东亚女性头部或全身 `.glb`。
2. 若替换**头部底模**：将生成的女性头部与贴图接入 `tools/build_song_humans_blender.py` 中的 `build_makehuman_head_and_eyes`（仅当 `cfg["female"] == True` 时启用），重新运行构建与 QA 脚本即可自动复用 20 骨骨架、`Walk/Idle` 动画、宋代褙子服饰与 LOD1 减面。
3. 若直接替换**完整带骨骼 `.glb`**：需保证单网格 Y-up 米制（接地 `minY = 0`、面朝 `+Z`）、包含 `Walk` 与 `Idle` 两段 30fps 循环动画，替换 `public/assets/humans/song-lady.glb` 及对应 `song-lady-lod1.glb` 后运行 `node --test tests/instanced-morph-pipeline.test.js` 验证。

## 3. 物理防穿模与四态游览机制

- **四态控制器** (`src/xianxia-touring-modes.js`)：
  - `flight`：自由御剑与逐鹤挑战；
  - `walk`：统一台阶/桥梁/室内地板高度采样 + 实墙与台基防穿模；
  - `carriage`：支持倒车脱困、御道巡航以及偶遇圣驾出巡时的自动侧向礼让，杜绝迎面锁死；
  - `boat`：物理阻力与水翼转向控制，限航水域边界平滑回正，绝不上岸。
- **三大可步入室内建筑** (`src/song-interiors.js`)：所有室内陈设通过 `createCraftCollector` 合并为单批次顶点着色 PBR 网格，室内 NPC 在浏览器端通过 `registerSkinnedShowcaseActor` 异步直装真骨骼角色，不污染静态合批计数。
