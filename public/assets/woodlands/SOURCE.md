# 山林模型与贴图来源

下表中的模型使用 [Poly Haven](https://polyhaven.com/license) 的 CC0 资产。游戏运行时只读取本地文件。模型名称与树种别名用于美术分组。

| 模型与原件 | 作者 | 用途 |
| --- | --- | --- |
| [Tree Small 02](https://polyhaven.com/a/tree_small_02) | Rico Cilliers | 小阔叶树和树干 |
| [Island Tree 01](https://polyhaven.com/a/island_tree_01) | Rob Tuytel, Rico Cilliers | 林冠和枝干 |
| [Fir Tree 01](https://polyhaven.com/a/fir_tree_01) | Rob Tuytel, Rico Cilliers | 大针叶树 |
| [Pine Sapling Medium](https://polyhaven.com/a/pine_sapling_medium) | Rob Tuytel, Rico Cilliers | 幼松 |
| [Shrub 02](https://polyhaven.com/a/shrub_02) | Rico Cilliers | 低灌丛 |
| [Grass Medium 01](https://polyhaven.com/a/grass_medium_01) | Rob Tuytel, Rico Cilliers | 林下草丛 |
| [Grass Medium 02](https://polyhaven.com/a/grass_medium_02) | Rob Tuytel, Rico Cilliers | 草叶 |
| [Fern 02](https://polyhaven.com/a/fern_02) | Rob Tuytel, Rico Cilliers | 蕨类 |
| [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01) | Kless Gyzen | 苔石 |

## 离线生成

1. 每个素材放在以其 ID 命名的目录，保留同名 glTF 和二进制缓冲。几何采用 1k 版下载包，灌木用 4k，蕨类和苔石用 8k。贴图采用原站 1k 的颜色和遮罩通道，文件名见 `tools/bake-woodlands.py` 与 `tools/pack-understory.mjs`。
2. 用 Blender 5.2 后台执行 `tools/bake-woodlands.py`，在 `--` 后传入素材根目录、烘焙目录和单个别名。依次执行 `grove`、`fir`、`pine`、`alder` 和 `thicket`。在项目根目录用带有 sharp 的 Node 环境执行 `node tools/pack-woodlands.mjs 烘焙目录`，一起生成 `canopies.webp` 和 `src/world/canopy-bounds.js`。
3. Blender 后台执行 `tools/prepare-understory.py -- 素材根目录 烘焙目录 public/assets/woodlands`，对树干、植物和石块进行减面、接地和 UV 排布，输出 `understory.glb`。再运行 `node tools/pack-understory.mjs 素材根目录` 输出带透明通道的林下图集。
4. `node tools/plan-woodlands.mjs` 根据游戏地形、道路与建筑重新生成 `hillside.bin`。这份分布数据和竹枝、菜园、院门几何由项目生成。
5. 在游戏根目录执行 `node tools/plan-capital-woods.mjs` 生成 `capital.bin`，沿用上面的林冠与近景模型。汴京城外的林带避开城门、商路、码头和已划定的宅地。两张地图共用 `tools/woodland-index.mjs` 写入的分块格式。
6. Blender 后台执行 `tools/bake-needles.py -- out/forest.png`，然后执行 `node tools/pack-orchard.mjs out/forest.png branchlets`。这八簇阔叶枝和针叶枝为本项目美术程序独立建模、烘焙的图集。
7. Blender 后台执行 `tools/prepare-branches.py -- 素材根目录 烘焙目录 public/assets/woodlands` 生成 `branches.glb`。读取上表前四种树木的树干和原始叶片位置，按空间分簇重新生成细枝，将枝端接入树干，再安装本项目的叶簇。树皮取自[地表贴图](../surfaces/SOURCE.md)。为复用树皮和八个小枝纹理，多处 UV 有意共用同一区域。游戏采用与烘焙树冠相同的原点和高宽比，视距约 14 到 25 米时按株过渡。


## 果树与春花

`sprays.webp` 由本项目独立生成。用 Blender 5.2 后台执行 `tools/bake-orchard.py -- out/sprays.png`，将八种小枝、叶片和桃花几何烘焙到透明底。再执行 `node tools/pack-orchard.mjs out/sprays.png` 生成 2048 × 1024 的游戏图集。树干、枝桠和树根在 `src/world/orchard-tree.js` 中生成。树皮材质来源见[地表贴图说明](../surfaces/SOURCE.md)。

## 汴京河岸与里坊

`riverbank.webp` 由项目自制。用 Blender 5.2 后台执行 `tools/bake-riverbank.py -- out/riverbank.png`，再执行 `node tools/pack-orchard.mjs out/riverbank.png riverbank`。透明图集包含两种柳枝、两种银杏枝、槐枝、竹叶、花丛与草。枝干和树冠的三维分布见 `src/world/riverbank-trees.js`。

## 东郊农田

`tillers.webp` 由项目自制。用 Blender 5.2 后台执行 `tools/bake-tillers.py -- out/tillers.png`，再执行 `node tools/pack-orchard.mjs out/tillers.png tillers`。图集包括抽穗的麦、返青的麦、芥花和散叶菜。近处的麦穗、叶片和土垄由三维几何补足，叶梢和茎秆的风动见 `src/tsl/tillers-node.js`。
