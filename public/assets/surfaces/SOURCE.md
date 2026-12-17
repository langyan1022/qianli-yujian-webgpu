# 实景材质来源与打包

以下材质来自 [Poly Haven](https://polyhaven.com/)，原始扫描材质按 [CC0 1.0](https://polyhaven.com/license) 发布。游戏分发离线处理过的贴图，可直接本地加载。表内尺寸是原始采样范围的约数，游戏根据构件大小单独调整平铺比例。

| 原始材质 | 文件前缀 | 作者 | 采样边长 |
| --- | --- | --- | --- |
| [Hessian 380](https://polyhaven.com/a/hessian_380) | hessian_380 | Rico Cilliers, colormass | 0.30 m |
| [Grass Ground](https://polyhaven.com/a/grass_ground) | grass_ground | Charlotte Baglioni | 2.51 m |
| [Grass Path 3](https://polyhaven.com/a/grass_path_3) | grass_path_3 | Rob Tuytel | 1 m |
| [Aerial Rocks 02](https://polyhaven.com/a/aerial_rocks_02) | aerial_rocks_02 | Rob Tuytel | 50 m |
| [Marble Cliff 06](https://polyhaven.com/a/marble_cliff_06) | marble_cliff_06 | Amal Kumar | 8.14 m |
| [Cobblestone Floor 03](https://polyhaven.com/a/cobblestone_floor_03) | cobblestone_floor_03 | Rob Tuytel | 2.40 m |
| [Cobblestone Floor 05](https://polyhaven.com/a/cobblestone_floor_05) | cobblestone_floor_05 | Rob Tuytel | 2 m |
| [Worn Mossy Plasterwall](https://polyhaven.com/a/worn_mossy_plasterwall) | worn_mossy_plasterwall | Amal Kumar | 1.80 m |
| [Thatch Roof Angled](https://polyhaven.com/a/thatch_roof_angled) | thatch_roof_angled | Rob Tuytel, Dimitrios Savva | 0.54 m |
| [Japanese Stone Wall](https://polyhaven.com/a/japanese_stone_wall) | japanese_stone_wall | Rico Cilliers, Charlotte Baglioni, Dario Barresi | 1.90 m |
| [Chinese Cedar Bark](https://polyhaven.com/a/chinese_cedar_bark) | chinese_cedar_bark | Charlotte Baglioni | 2.27 m |
| [Wood Planks Dirt](https://polyhaven.com/a/wood_planks_dirt) | wood_planks_dirt | Rob Tuytel | 2 m |
| [Brown Mud 03](https://polyhaven.com/a/brown_mud_03) | brown_mud_03 | Rob Tuytel | 1.3 m |

## 重建

1. 准备相应 1K JPG，把漫反射、OpenGL 法线和 ARM 图分别命名为 `<id>-Diffuse.jpg`、`<id>-nor_gl.jpg`、`<id>-arm.jpg`。
2. 在可解析 `sharp` 的 Node.js 环境中，从工程根目录执行 `node tools/surface-maps.mjs <输入目录> grass_ground grass_path_3`，按需替换或追加表中文件前缀。日常开发与发行构建直接使用成品，无需安装此工具依赖。
3. `<id>.webp` 为 sRGB 漫反射，混入微表面空隙遮蔽。`<id>-nr.webp` 为线性数据，RG 存去均值偏差后的切线法线 XY，B 存粗糙度。解码与降级路径见 `src/tsl/surface-maps.js`。
