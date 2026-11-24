# 千里江山 · 御剑行 (WebGPU Edition)

基于 **Three.js r188dev 原生 WebGPU + TSL (Three Shading Language)** 构建的北宋青绿山水与东京汴梁双界开放世界游览作品。融合《千里江山图》18 公里青绿长卷、孟凡人考古版三重城郭《东京梦华录 / 清明上河图》北宋东京开封府，以及 Blender 5.2 骨骼蒙皮北宋人物与实时交通生态。

---

## 核心特性

### 1. 双界无缝开放世界
- **主世界 · 《千里江山图》青绿长卷 (`index.html`)**
  - 横跨 18 公里（`x ∈ [-9600, 9600]`），按故宫原画 46 区段山脊轮廓与 20 切片场景清册程序化还原远山叠嶂、江南水城、清溪县城、北境边城、灵岩古刹、水田渡口与 21 艘真实撑篙/摇橹渔舟。
  - 支持 134 秒双轴展卷开场、原画 1–24 倍鉴赏、3 条逐鹤光门挑战路线、24 枚画卷残印、39 处山水图鉴与六重修为境界。
- **京都汴梁 · 东京开封府 (`bianliang-realm.html`)**
  - 严格依据孟凡人北宋东京城考古复原三重城郭：外城（2.80km × 3.04km）、内城（1.64km × 1.48km）、宫城（570m × 690m）、十里御街与莲荷双御沟、汴河 47 座名桥、大虹桥倒桅过桥漕船、宣德门、大相国寺、樊楼、开封府署、宣徽院教坊司、金明池演武水军。
  - **《天际线》式路网节点图与十二时辰生态**：1,400+ 干道与坊巷市民、148 辆马车、100 名骑手、72 匹驮粮毛驴按社会阶层与十二时辰动态出行，路口四相位绿波防死锁、人车礼让防穿模、城门昼启夜闭、圣驾出巡每日至多一次并带御道跸路清道与自动礼让机制。
- **赤龙秘境 (`public/crimson-loong-realm.html`)**：独立玄幻秘境副本入口，从主世界传送阵直达。

### 2. 四态仙侠游览与三大可步入精装建筑
- **四态无缝切换**：
  - **御剑飞行**（默认 / 再次按 `F`）：巡航、疾飞、悬停与独立升降；
  - **落地漫步 (`F`)**：真实阶梯踏面行走、台基防穿模、自动踏水凌波；
  - **乘宋式马车 (`C`)**：支持前进、倒车避让与沿御道自动巡航；
  - **泛舟游江 (`B`)**：写实阻力与稳态慢航流体动力学（约 `3.1 m/s`），限航水域零搁浅穿岸。
- **三大可步入博物馆级室内精装建筑**（敞开雕花木门，玩家可步入近距离观赏）：
  1. **开封府署正堂**（汴梁州桥西）：明镜高悬匾、海水朝日暖阁屏风、丹漆公案与文房令签、虎皮太师椅、龙头/虎头/狗头三口铜铡、活态真骨骼包公与值堂卫士；
  2. **樊楼正殿大堂**（汴梁东华门外）：《千里江山》三折巨屏、丝竹乐台、东西敞开式博古百酒柜（24 坛红绸泥封酒坛）、四席汝瓷八仙酒宴、活态真骨骼歌伎与文士；
  3. **灵岩古刹大雄宝殿**（主世界灵岩山）：双层 16 瓣仰覆莲台、精雕鎏金释迦牟尼结跏趺坐佛与舟形火焰大背光、博山铜炉红烛供案、蒲团锦幡与禅僧。

### 3. Blender 5.2 全年龄/双性别 25 套全精雕北宋人物 + 6 款不同形制北宋马车 + 实时参数化微雕引擎
- **25 套全精雕北宋骨骼人物（零旧版木偶、全员独立底模零重复、全员完整接地鞋履）**（[public/assets/humans/manifest.json](public/assets/humans/manifest.json)）：
  - **官宦、文士与高僧（4 套）**：北宋展脚幞头文官（`song-official`，支持宋制**紫/绯/绿/青**公服染色）、儒巾广袖文士（`song-scholar`）、白袍青年书生（`song-scholar-white`）、大相国寺/灵岩寺高僧（`song-monk`）。
  - **大宋禁军与巡城兵（2 套，独立面容零撞脸）**：北宋禁军重甲卫士（`song-guard`，铁兜鍪+顿项护颈+冲天红缨+鱼鳞札甲+鎏金护心镜+披膊+蹀躞带+四片札甲腿裙+绛红战袍）、开封府巡城兵（`song-patrol`，宋制铁笠漆笠兜鍪+轻甲护心镜+厢军号衣）。
  - **商贾、百姓与百工（4 套）**：商贾掌柜（`song-merchant`）、市井布衣脚夫（`song-commoner`）、斗笠船夫/力夫（`song-laborer`）、挑担货郎（`song-porter`，竹扁担双编筐刚性随胸晃动）。
  - **女性角色（11 套）**：青碧褙子仕女（`song-lady`）、披风贵女（`song-lady-cloak`，补雕云头绣履）、素青褙子仕女（`song-lady-celadon`）、象牙白裙仕女（`song-lady-ivory`，补雕云头绣履）、梅粉褶裙贵女（`song-lady-plum`，补雕云头绣履）、黛青长褙贵女（`song-lady-cyan`，补雕云头绣履）、市井少妇（`song-woman`，补雕方口布履）、素褐麻裙妇人（`song-woman-tan`）、包巾村妇大娘（`song-peasant-woman`）、慈祥老夫人（`song-elder-woman`）、长袍老妇（`song-elder-matron`，补雕方口布履）。
  - **童稚（4 套）**：红带少年郎（`song-boy`）、束带小男童（`song-boy-toddler`）、双丫髻小女童（`song-girl`）、草鞋稚童（`song-kid-straw`）。
- **6 款不同形制精雕北宋马车（按社会阶层混编 + GPU 真实木轮滚转 + 写实 `Horse.glb` 套马）**（[public/assets/carriages/manifest.json](public/assets/carriages/manifest.json)）：
  - 木构卷棚厢车（`carriage-wood-cabin`）、青漆鎏金锦盖敞轩车（`carriage-noble-pavilion`，同步升级为主角 `C` 键可驾驶座驾）、黑漆鎏金紫帷油壁车（`carriage-lacquer-noble`）、朱漆攒尖亭顶敞车（`carriage-vermilion-canopy`）、《清明上河图》双轮木栏商运大车（`carriage-freight-cart`）、市井简朴卷棚双轮车（`carriage-folk-covered`）。
- **「GLB 基础模型 + 跨角色复用 + 实时程序化参数微雕」全双界覆盖**（[src/song-character-parametric.js](src/song-character-parametric.js)、[src/instanced-morph-pipeline.js](src/instanced-morph-pipeline.js)、[src/song-living-world.js](src/song-living-world.js)、[src/village-life.js](src/village-life.js)）：
  - **汴梁 + 主世界全场景统一升级**：不仅覆盖京都汴梁街市，主世界（`index.html`）的城郭街市人群（25/25 原型 + 6/6 精雕马车）、乡野村落行走与劳作村民（`village-life.js`，12 套乡野原型）、以及全卷 18 个城镇/县衙/边塞/寺观/渡口/小品地标模块（通过 `registerPooledWorldHuman` 全局池化 LOD）全部升级为 Blender 5.2 骨骼人物，彻底告别旧版程序化木偶；
  - **跨角色基础模型互换**：文士/商贾/仕女/撑伞仕女/宫娥/巡兵/百姓/挑夫/货郎/顽童均支持多套基础 GLB 混编，仅换宋代服饰色谱与角色器物；
  - **骨骼级参数化体态与发丝贴片胡须年龄演化**：每名市民持独立 DNA 种子，实时微雕身高（`0.91–1.09×`）、肩宽胸厚腰臀比例、头型微调、老态含胸前倾与步频；成年男性按 Blender 实测下巴顶点精确挂载 **256×256 多层曲面逐根发丝半透明羽化贴片胡须（短颔须 / 中年长髯 / 霜白长髯）**，配合严格保护正脸双目与黑漆冠帽的 TSL 两鬓花白，实现自然跨年龄演化；
  - **TSL 多通道着色与可切换器物**：Q1 主衣袍宋代色谱 + Q2/Q3 次衣裙裤副色微调 + Q0 肤色冷暖晒黑度，并在 `handR` 动态挂载**红缨枪 / 宋制朴刀 / 象牙朝笏 / 油纸伞 / 团扇 / 折扇 / 书卷**；近景 `<= 38m` 真骨骼 `SkinnedMesh`，远景 `> 38m` 7× 减面 LOD1 GPU Morph `InstancedMesh`（带非均匀身高/体宽矩阵）。

---

## 快速启动

需要 **Node.js 20+** 以及支持 **WebGPU** 的现代浏览器（推荐 Chrome / Edge 最新版）。

```powershell
# 1. 安装依赖（内置 Three.js r188dev 本地 vendor 包，离线亦可还原）
npm install

# 2. 启动本地开发服务器（默认端口 4174）
npm run dev
```

启动后访问：
- 主世界（千里江山长卷）：`http://127.0.0.1:4174/`
- 京都汴梁（东京开封府）：`http://127.0.0.1:4174/bianliang-realm.html`

构建与预览：

```powershell
npm run build
npm run preview
```

---

## 基础操作

| 按键 | 功能 |
| --- | --- |
| `W / A / S / D` | 前进、转向、减速 / 倒车（马车） |
| `Shift` | 疾飞 / 疾步 |
| `Space` / `Q` | 上升、跳跃、马车巡航 / 下降 |
| `F` | 切换「御剑飞行 ↔ 落地漫步」 |
| `C` | 乘 / 离宋式马车 |
| `B` | 乘 / 离青篷仙舟（临水） |
| `V` | 切换机位（跟随 / 第一人称 / 侧跟 / 航拍） |
| `Tab` | 打开舆图与传送点 |
| `N` | 汴梁昼夜切换（白昼 / 夜市） |
| `Esc` / `P` | 暂停菜单 |

---

## 自动化测试与质量门禁

```powershell
# 运行全量自动化测试套件
npm test

# 按模块运行核心验证
node --test tests/instanced-morph-pipeline.test.js tests/bianliang-city.test.js tests/anti-clipping-guard.test.js tests/webgpu-migration.test.js
```

测试覆盖：
- **WebGPU & WGSL 安全门禁** (`tests/webgpu-migration.test.js`)：零遗留 `WebGLRenderer` / `ShaderMaterial` / `onBeforeCompile`，零 WGSL 倒序 `smoothstep(high, low)`。
- **零穿模与物理边界门禁** (`tests/anti-clipping-guard.test.js`, `tests/wall-bridge-collision.test.js`, `tests/world-integrity-linter.test.js`)：主世界与汴梁桥梁、台基、阶梯、130m/s 城墙防穿墙、零浮空与零路侵占。
- **汴梁城郭与长时交通零死锁** (`tests/bianliang-city.test.js`)：三重城郭合批预算 `mergedMeshes <= 280`、双御沟/河道零涉水、长时绿波零路口死锁、圣驾出巡清道与闭门拦截。
- **Blender 骨骼人物与生物 Morph 管线** (`tests/instanced-morph-pipeline.test.js`)：17 套全年龄/双性别北宋骨骼人物 LOD0/LOD1 GLB 魔数、体积、骨骼、TSL 多通道染色、参数化 DNA 多样性/年龄胡须与历史规制校验 + 开源写实动物 GLB 校验。

---

## Blender 人物资产重建与自定义替换

仓库内置可复现 Blender 5.2+ 脚本（详见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)）：

```powershell
# 1. 批量构建全部 25 套全精雕北宋人物（含宋制鞋履/禁军甲胄补件）LOD0 + LOD1 GLB
& "D:\Blender 5.2\blender.exe" --background --factory-startup --python tools/build_user_cast_blender.py

# 2. 批量构建 6 款不同形制北宋精雕马车（自动双轮轴对齐 + GPU 轮轴元数据）
& "D:\Blender 5.2\blender.exe" --background --factory-startup --python tools/build_song_carriages_blender.py

# 3. 执行全部 25 套人物 GLB 往返导入质检（权重/法线/贴图/接地/Walk&Idle循环跳变）
& "D:\Blender 5.2\blender.exe" --background --factory-startup --python tools/qa_verify_song_humans.py
```

---

## 目录结构

```text
qianli-yujian-webgpu/
├── index.html                      # 主世界《千里江山图》入口
├── bianliang-realm.html            # 京都汴梁·东京开封府入口
├── vite.config.js                  # Vite 多页构建配置
├── public/
│   ├── crimson-loong-realm.html    # 赤龙秘境独立入口
│   └── assets/
│       ├── humans/                 # 17 套全精雕 Blender 5.2 北宋骨骼人物 LOD0/LOD1 GLB
│       ├── creatures/              # 写实动物 GLB（Horse / Stork / Fox / Parrot / Flamingo）
│       ├── hero-lixiaoyao.glb      # 主角 3A PBR 角色模型
│       └── painting-*.jpg/webp     # 《千里江山图》公有领域全卷扫描与许可记录
├── src/
│   ├── main.js / bianliang-realm.js # 双界主循环与入口
│   ├── tsl/                        # 原生 WebGPU + TSL 材质、天空、水体、粒子管线
│   ├── instanced-morph-pipeline.js # SkinnedMesh 近景 LOD 池 + GPU Morph 烘焙与驱动
│   ├── song-character-parametric.js # 实时参数化体型微雕、年龄胡须发色、宋代器物与角色色谱引擎
│   ├── song-imperial-bianliang.js  # 孟凡人考古版北宋东京城池、桥梁与圣驾出巡
│   ├── bianliang-living-crowd.js   # 汴梁众生、城防卫兵与路网交通仿真
│   ├── bianliang-traffic-graph.js  # 节点路网 Dijkstra 与路口圆弧轨迹
│   ├── song-interiors.js           # 开封府正堂 / 樊楼大堂 / 灵岩大雄宝殿室内精装
│   ├── xianxia-touring-modes.js    # 御剑 / 漫步 / 马车 / 泛舟四态游览控制器
│   └── hero-assets/                # MakeHuman CC0 头部/肤质与手部雕刻底模数据
├── tools/
│   ├── build_song_humans_blender.py # Blender 5.2 北宋人物自动建 rigged GLB 流水线
│   ├── qa_verify_song_humans.py     # GLB 往返质检脚本
│   └── references/                  # 2D 东亚女性面部标准参考图
├── docs/
│   └── ARCHITECTURE.md             # 渲染架构、人物管线与资产替换指南
├── tests/                          # 25 套 Node.js 自动化测试与完整性审计
└── vendor/three-r188-dev/          # 本地锁定的 Three.js r188dev WebGPU/TSL 源码包
```

---

## 素材与许可

- 《千里江山图》全卷扫描来源：故宫博物院藏王希孟原作，公有领域（详见 [public/assets/素材来源.json](public/assets/素材来源.json)）。
- 标题字体 Ma Shan Zheng：SIL Open Font License（[public/assets/OFL.txt](public/assets/OFL.txt)）。
- Three.js r188dev：MIT License（[public/assets/THREE-LICENSE.txt](public/assets/THREE-LICENSE.txt)）。
- 人物基础解剖头/手底模：MakeHuman CC0；写实动物 GLB：Three.js 官方开源示例资产（MIT / CC0）。
