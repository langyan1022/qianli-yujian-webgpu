# 人物头部资源

`young-male-head.json` 来自 MakeHuman 官方 hm08 人体模型，应用官方 `asian-male-young.target` 青年男性亚洲形变后提取头部与颈部，转换坐标及尺寸，并调整下颌与唇部比例。

还使用同一官方资源库的 `eye-left-opened-up`、`eye-right-opened-up`、`l-eye-bag-decr`、`r-eye-bag-decr`、`mouth-lowerlip-middle-up`、`mouth-upperlip-middle-down`、`mouth-open` 与 `mouth-compression` 形变调整平静闭嘴表情。

`young-male-skin.json` 使用官方 system assets 的 `young_asian_male` 皮肤，其 diffuse 资源为 `young_lightskinned_male_diffuse3.png`。保留模型的 OBJ UV seams，提取头部、颈部及眼眶内部的 5 个 UV 区域，重新排列为 669 × 1024 RGBA 纹理。JSON 中的 base64 数据用于同步创建 Three.js DataTexture，浏览器与 Node 共用相同资源。头部法线在 UV 接缝处使用共享原始顶点计算，保持连续光照。

- 基础模型：https://github.com/makehumancommunity/makehuman/blob/master/makehuman/data/3dobjs/base.obj
- 形变资源：https://github.com/makehumancommunity/makehuman/blob/master/makehuman/data/targets/macrodetails/asian-male-young.target
- 官方资产许可：https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.ASSETS.md
- 官方许可说明：https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md
- 官方 system assets 目录与 CC0 许可：https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html
- 皮肤材质：https://download.tuxfamily.org/makehuman/assets/1.2/base/skins/young_asian_male/young_asian_male.mhmat
- 原始 diffuse：https://download.tuxfamily.org/makehuman/assets/1.2/base/skins/textures/young_lightskinned_male_diffuse3.png

资源许可证为 CC0 1.0 Universal。完整文本见同目录 `LICENSE-CC0.txt`。未使用 MakeHuman 程序源代码。
