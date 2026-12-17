# 宣德门外的蹲狮

从御街向北看，左侧为[开口卷鬃狮](statue-gate-lion-curl.glb)，右侧为[闭口顺鬃狮](statue-gate-lion-flow.glb)。一对蹲狮的口形、鬃毛和粗壮前肢取意于川野明正所录的[北宋永昭陵东神道蹲狮](https://chubun.fpark.tmu.ac.jp/Kiyou-PDF/513Kawano.pdf#page=9)。将它们安放在宣德门前是本作的场景设计。两只狮子都从几何截面、曲线与体素重新雕成，未导入参考图或扫描模型。

[雕刻脚本](../../../tools/build-gate-lions.py)以米为单位，面向游戏局部正 Z 轴。石身的顶点色包含眼窝、口腔、卷鬃等位置的局部遮蔽。游戏用[三向石纹投影](../../../src/tsl/carved-limestone.js)做细小的凿刻和湿润反光，保留 UV 供手工修色。上下莲瓣、云纹、束腰和地袱由[石座代码](../../../src/bianliang/gate-lions.js)构造，碰撞随石座建立。

| 资产 | 解码顶点 | 近景三角面 | 远景三角面 |
| --- | ---: | ---: | ---: |
| 卷鬃 | 61,132 | 68,400 | 20,872 |
| 顺鬃 | 58,134 | 68,400 | 18,414 |

## 重建

在项目目录用 Blender 5.2 和 Node.js 运行。模型替换后需重新生成同一套解码顺序的远景索引。最后一条命令会检查全目录的索引配对。

```powershell
chcp 65001 > $null
$env:PYTHONUTF8 = '1'
$env:PYTHONIOENCODING = 'utf-8'
$env:PYTHONUNBUFFERED = '1'
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new()
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new()
$OutputEncoding = [System.Text.UTF8Encoding]::new()
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P tools/build-gate-lions.py -- --out public/assets/statues
node tools/plan-statue-indices.mjs
node --test tests/palace-portal.test.js
node tools/plan-statue-indices.mjs --check
```
