# 马场与街道的马

`river-horse.glb` 是本项目原创的骨骼模型。源文件为 [build-river-horse.py](../../../tools/build-river-horse.py)。躯干与四肢在 Blender 内体素重构并减面，眼、耳、鼻、鬃毛、尾毛和蹄另行构造后并入同一个蒙皮网格。模型按米制作，朝向局部 +Z，Y 轴向上。近景共 43,080 个三角面和 23 根变形骨。各个体共享几何与材质，骨架和动画时间独立。

## 重建

在项目目录用 Blender 5.2 后台执行。第一步输出带骨骼的模型，第二步在同一份顶点数据上生成中景和阴影索引。

```powershell
chcp 65001 > $null
$env:PYTHONUTF8 = '1'
$env:PYTHONIOENCODING = 'utf-8'
$env:PYTHONUNBUFFERED = '1'
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new()
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new()
$OutputEncoding = [System.Text.UTF8Encoding]::new()
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P tools/build-river-horse.py -- --work .work/horse --out .work/horse/full.glb --preview
node tools/horse-detail.mjs .work/horse/full.glb public/assets/creatures/river-horse.glb
node --test tests/paddock.test.js
```

毛色、白斑与眼睛使用顶点色。重复使用同一块毛流细纹，左右两侧的 UV 有意叠用。如果要烘焙唯一的体表贴图，应先另展一套 UV。运行时四种毛色只更改棕红色区。

## 运动

- `Walk` 为 1 秒的四拍慢步。左后、左前、右后、右前依次落地，支撑相占一周的 64.5%。每周前进 1.21 米。轨迹沿直道和圆弧的实际长度取样，弯道再把支撑蹄固定到地面。
- `Feed` 为 8 秒的低头、采食、抬头循环。嘴部与草料的高度由同一组实机尺寸校对。
- `Rest` 为 5 秒的呼吸、观望、动耳与甩尾循环。

- `Trot` 为两对对角蹄轮流着地的小跑，每周期前进 1.90 米，每蹄支撑 39.8%。
- `Canter` 为左前蹄领步的三拍跑步。右后蹄先落地，左后蹄和右前蹄同时着地，最后落左前蹄，随后短暂腾空。每周期前进 3.185 米，每蹄支撑 31.2%。
- `Gallop` 为四拍疾驰。后蹄依次推进，随后两只前蹄先后着地。每周期前进 6.04 米，每蹄支撑 18.5%。六段动作均以 120 Hz 采样。

汴京近处以实际行程推进步相。坡弯按触地时的坡向、落点锁定承重蹄。肩、膝与踝一起完成姿态校正。鞍毯跟随躯干，辔头跟随头骨。骑手使用庭院居民的服装与骨架，缰绳由双手连向衔环。马车的车夫按车型落座，拉车马转向前辕的运动方向。

步态按[蒙大拿州立大学的马匹运动资料](https://animalrangeextension.montana.edu/equine/locomotion.html)与[明尼苏达大学的体态资料](https://extension.umn.edu/agriculture/animals-and-livestock/horse/conformation-of-the-horse)作参考。形体、贴色及六个动作均在脚本内生成。主角另用 CMU 人体动作数据。旧的 `Horse.glb` 仍用于远处的实例和其他场景。
