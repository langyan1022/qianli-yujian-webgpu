# 汴京与主卷的六种车马

六种车身由 [build-coaches.mjs](../../../tools/build-coaches.mjs) 按米生成，结构、尺寸和纹样是本游戏的设计。车型名用于游戏分型。主要差异包括车舆宽度、车辙、轴心、座板、货箱、帷帐、车篷和乘客位置。可载客的车厢由 [coach-dimensions.js](../../../src/world/coach-dimensions.js) 给出坐标，旅客使用庭院居民的骨骼。挽马模型和步态说明见[马匹建模与步态](../creatures/RIVER-HORSE.md)。

车轮与车身在同一几何体中。自定义顶点属性 `_WHEEL` 标识轮毂、辐条、轮辋及金属箍。着色时仅旋转这些顶点及相应法线，角度由车轴实际滚动的有符号距离除以轮半径得到。每辆车的车轮半径与坐标写入 `manifest.json`。运行时保留该属性，二次压缩或重新导出时也须保留。

[coach-materials.mjs](../../../tools/coach-materials.mjs) 用项目中的 [Wood Planks Dirt](https://polyhaven.com/a/wood_planks_dirt) 和 [Hessian 380](https://polyhaven.com/a/hessian_380) 两套 CC0 表面生成木料、麻布、锦纹和铜饰的共享贴图。原始贴图与打包记录见[表面素材清单](../surfaces/SOURCE.md)。`coach-grain.webp` 为颜色，`coach-normal.webp` 为切线空间法线，`coach-arm.webp` 按 RGB 保存遮蔽、粗糙度和金属度。网格自遮蔽还会以顶点色烘进榫缝与车檐。

在项目根目录执行以下命令可重建并检查。重建脚本需要能解析 Node 的 `sharp` 包。游戏运行和测试只读取已经生成的文件。

```sh
node tools/build-coaches.mjs public/assets/carriages
node --test tests/coach.test.js tests/town-traffic.test.js tests/paddock.test.js
node scripts/verify-town-traffic.mjs 460 16
```

只改结构时可在输出目录参数后追加 `--mesh-only`。最后一条检查主卷各条车道的路面、碰撞边界、车辆间距和行人让行。它使用简化包围体和实际路线采样，无法判断衣料、缰绳及脚趾等细节是否穿模。
