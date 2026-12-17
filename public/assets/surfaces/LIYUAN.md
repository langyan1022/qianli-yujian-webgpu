# 梨园正殿的绢画

这七幅作品采用克利夫兰艺术博物馆 [Open Access](https://www.clevelandart.org/open-access) 的公开扫描。馆藏 API 对每条记录均标注 `share_license_status: CC0`。画名的中文简写用于定位。东西侧屏分展同一卷画心，保留原图阅读方向。作品跨越北宋末至金、南宋，作为游戏美术陈设。

| 陈设 | 馆藏作品和编号 | 馆藏年代 |
| --- | --- | --- |
| 东、西壁 | [溪山无尽 · 1953.126](https://www.clevelandart.org/art/1953.126) | 北宋末至金 |
| 西一 | [荷燕 · 1981.34](https://www.clevelandart.org/art/1981.34) | 南宋 |
| 东一 | [柳鹊 · 1982.53](https://www.clevelandart.org/art/1982.53) | 南宋 |
| 西二 | [墨竹 · 1982.138](https://www.clevelandart.org/art/1982.138) | 南宋 |
| 东二 | [樵归山水 · 1988.20](https://www.clevelandart.org/art/1988.20) | 南宋 |
| 西三 | [蹴鞠图 · 1971.26](https://www.clevelandart.org/art/1971.26) | 南宋 |
| 东三 | [竹景 · 1981.54](https://www.clevelandart.org/art/1981.54) | 南宋 |

## 重建图集

1. 从馆方获取上述七件作品的印刷版 JPEG，文件地址遵循 `https://openaccess-cdn.clevelandart.org/{编号}/{编号}_print.jpg`，保留原文件名。
2. 在游戏根目录、可解析 sharp 的 Node 环境运行 `node tools/pack-liyuan.mjs <下载目录>`。打包过程仅做尺寸适配和编码。启动游戏时从本地加载一张 WebP。
3. `src/bianliang/silk-prints.js` 定义画幅边界。`src/bianliang/liyuan-silk.js` 在网格上取画心，并构造绫边、轴头、挂绳和木框。
