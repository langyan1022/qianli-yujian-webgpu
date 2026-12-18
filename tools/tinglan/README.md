# 听澜草堂 · 安妙依

游戏已包含以下三个运行时文件。按[项目说明](../../README.md#听澜草堂)即可体验同游，游玩和构建游戏都无需 Python 或 Unreal。

| 文件 | 内容 |
| --- | --- |
| [tinglan.glb](../../src/local-residents/tinglan.glb) | 安妙依、骨架与「合欢·花朝粉金」 |
| [tinglan-garden.glb](../../src/local-residents/tinglan-garden.glb) | 草堂日常装「雾里·竹影」 |
| [tinglan-voyage.glb](../../src/local-residents/tinglan-voyage.glb) | 远游与御剑装「寒汀·青竹」 |

下文仅供使用工作室原始素材重新制作角色时参考。原始工程、源贴图和拟合缓存保留在本地。

## 准备三套造型

在工作室的临时副本中载入人物档案 `an-miaoyi`。不要改动原人物档、完整骨架和原始贴图。三套造型都设置 `outfit=4, earrings=1, propOff=1`。首套使用工作室原始搭配和丝料参数，两套新装沿用她的耳坠，按衣料重配颜色。先在编辑器里穿到角色身上再导出，通用衣柜的平铺网格缺少身形修正。

| QA 输出 | 装束 | dress | shoe | jewel | necklace | 拟合部件 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `$original` | 合欢·花朝粉金 | 1 | 2 | 62 | 1 | 43 |
| `$garden` | 雾里·竹影 | 22 | 47 | 69 | 0 | 27 |
| `$voyage` | 寒汀·青竹 | 31 | 48 | 67 | 1 | 32 |

1. 把 `fitting.inl` 作为 include 放到工作室曲面实现文件末尾，编译临时编辑器模块。用本地 QA 模式载入上表三套造型，关闭跟随、眨眼、风和姿势偏移。仅在拟合基准帧将关节相对绑定姿态的变换、发束和领部额外的头部变换归为恒等。保持体型与衣料修正。
2. 等服装和配饰就绪，分别调用 `WriteFitting(Miaoyi.Anchor(), QAPath)`。每套用独立目录。检查 `fitting.txt` 行数和每个 `section-*.bin`。部件顺序变化时核对 `bake.py`、`robes.py` 的蒙皮和配饰分组。
3. 让安装了 Python Editor Script Plugin 的临时编辑器工程能读取 `/Game/Studio/Miaoyi` 和 `/Game/Studio/Weaves`。用编辑器 PythonScript 命令行工具运行 `maps.py`，在工程根目录导出八张人物贴图和四组织物遮罩及法线，共十六张 PNG。已存在的同名图片会跳过。
4. Python 环境使用 NumPy、SciPy、Pillow 与 scikit-image。将 `meshoptimizer@1.3.0` 装在独立 Node 工具目录中，保留游戏本身的依赖版本。

## 本地装配

从游戏目录执行。`$wardrobe` 指向工作室 Content/Wardrobe，`$hair` 指向人物原发束目录，`$export` 指向 PNG 导出目录，`$tools` 是含 meshoptimizer 的项目根目录。三个 QA 目录与上表对应。

```powershell
New-Item -ItemType Directory -Force -Path src/local-residents, .work/tinglan-maps
python tools/tinglan/textures.py $export .work/tinglan-maps
foreach ($fit in $original, $garden, $voyage) {
    node tools/tinglan/reduce.mjs $fit $tools
    if ($LASTEXITCODE) { throw "拟合面片处理失败 $fit" }
}
python tools/tinglan/bake.py $wardrobe $hair .work/tinglan-maps $original --slippers $garden $voyage --target .work/tinglan.glb
node tools/tinglan/compress.mjs .work/tinglan.glb src/local-residents/tinglan.glb $tools
python tools/tinglan/robes.py $wardrobe .work/tinglan-maps $original $garden .work/tinglan-garden.glb garden
node tools/tinglan/compress.mjs .work/tinglan-garden.glb src/local-residents/tinglan-garden.glb $tools
python tools/tinglan/robes.py $wardrobe .work/tinglan-maps $original $voyage .work/tinglan-voyage.glb voyage
node tools/tinglan/compress.mjs .work/tinglan-voyage.glb src/local-residents/tinglan-voyage.glb $tools
npm run build
```

`reduce.mjs` 将精简的索引另存为 `.faces`，保留原片网格和 UV。底模包包含运行时骨骼、发束、表情、步行动捕、原装和两双新鞋的脚型。两套新装只装载衣服与配饰，复用正在表演的骨架。青竹另有双层披帛、腰饰和直立御剑时向两侧分开的裙摆。材质使用 4096 像素无损织纹遮罩和 2048 像素法线贴图，由 WebGPU 的 `src/companion-silk.js` 和龙谷 WebGL 的 `src/valley/silk.js` 解释。通用 glTF 查看器无法显示全部分层材质。

人物身高以 `SONG_METRICS` 为准。妙依从 175 cm 底模等比缩放至 168 cm，鞋底厚度按当前装束另算。主角按 178 cm 标定，含靴跟及发髻的模型包围盒另加约 7.2 cm。双人站位以剑尖和护手之间的刃身为准，让前鞋尖到后靴跟的中点和刃身中点重合。

## 检查

- 院里 06:00 起穿竹影，18:30 起穿花朝。按 `L` 邀她出门，出岛后换青竹。进汴京落地后穿花朝，四处地图御剑都穿青竹。检查鞋底、衣摆、双手、转头和坐姿。
- 从小院出发御剑、上船、掠水再回家，检查角色持续可见、落地牵手。缺少衣裙包时保留可用的造型，缺少 `tinglan.glb` 时不显示同游入口，仍可独自使用草堂。
- 执行 `npm run build` 后，检查 `dist/assets` 中的三个 `tinglan-*.glb`，确认人物和两套替换衣装都已打包。
