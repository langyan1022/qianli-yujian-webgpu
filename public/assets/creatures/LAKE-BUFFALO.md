# 桑村水牛

[滨湖水牛模型](lake-buffalo.glb)由[造型与动作脚本](../../../tools/build-lake-buffalo.py)和[通用蒙皮、导出程序](../../../tools/animal_sculpt.py)生成。体态参考[国家家养动物种质资源库](https://www.cdad-is.org.cn/admin/Genetic.Cngenetics1/view2?id=448&subtype=)和[中国科学院亚热带农业生态研究所](https://www.isa.ac.cn/kxcb/kpwz/202012/t20201221_5831244.html)的滨湖水牛资料。网格、骨架、毛色、眼部与步态由项目自行制作。

模型按米制作，局部 +Z 向前。近景有 30,456 个三角面和 26 根变形骨，中景与阴影分别使用 12,710 和 4,398 个三角面。毛色来自顶点色，身体两侧共用可平铺的短毛纹理。UV 有意重叠。

## 重建与检查

在项目目录使用 Blender 5.2 和 Node.js。若设置了 `BLENDER_SKILLS`，可同时调用其中的 `blender-asset-qa`，检查结果写入工作目录的 `rig-qa.json`。

```powershell
chcp 65001 > $null
$env:PYTHONUTF8 = '1'
$env:PYTHONIOENCODING = 'utf-8'
$env:PYTHONUNBUFFERED = '1'
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new()
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new()
$OutputEncoding = [System.Text.UTF8Encoding]::new()
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P tools/build-lake-buffalo.py -- --work .work/buffalo --out .work/buffalo/full.glb --preview
node tools/horse-detail.mjs .work/buffalo/full.glb public/assets/creatures/lake-buffalo.glb
node --test tests/lake-buffalo.test.js tests/field-mirror.test.js
```

## 运动与水面

1. `Walk` 为四拍慢步，循环长 1 秒。运行时按 1.08 米的步幅和实际行程计算相位。各蹄在支撑期间按坡度贴地。
2. `Rest` 长 6 秒，`Graze` 长 10 秒。接近陡坡时减少低头幅度。行进时主角挡在前方，水牛减速、站稳，路通后再继续走。
3. 田间水深和岸边地势分别采样。[水面](../../../src/world/field-mirror.js)按蹄、口鼻和农人的手指与水面的距离生成涟漪。倒影用简化房屋与附近的活动角色，远景不逐像素重绘全村。
