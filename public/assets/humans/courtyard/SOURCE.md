# 院落与街市人物

此目录包含农妇、短工、两套妇人、两套年长妇人、布衣百姓和挑夫，共八个角色。原扫描版仍保存在上一级目录。游戏按上一级的 manifest.json 加载此处的近景骨骼和远景模型。

- 头部、眼眶和肤色取自本项目的 [MakeHuman 资源说明](../../../../src/hero-assets/README.md)。近景保留面部拓扑，缝合 UV 分界线的重复顶点。根据角色微调脸形，给髻发加入发带和簪饰。远景减面时优先保留眉眼、鼻尖、口周和下颌轮廓。手部使用项目通用手网格，按左右腕部的坐标调整拇指和其余手指。手指是预弯的，没有独立指骨。
- 头巾、发髻、交领、衣袖、下裳和布鞋由 [裁衣脚本](../../../../tools/tailor-households.py) 分片生成。每片单独分配关节权重，组合后共用一套材质。景深层次切换时仍使用同一轮廓、配色与姿态源。
- 行走由 [CMU 07_01](https://mocap.cs.cmu.edu/subjects/07/) 重新适配。使用游戏已有的 [处理后动作与来源说明](../../motion/SOURCE.md)，将肩臂摆动和重心转移映射到不同身材，按实际鞋底顶点重新求解触地与步幅。[离线适配脚本](../../../../tools/courtyard_walk.py) 只读取主角文件的关节层级和绑定旋转。站姿、推磨、扫地等额外动作由关键帧和程序控制。项目不单独销售动作数据。
- 在工程目录用 Blender 5.2 执行 `blender -b --factory-startup -P tools/tailor-households.py -- --out 输出目录` 可以离线检查。把末尾两个参数换成 `--install` 更新正式目录。用 `node --test tests/household-rig.test.js` 检查导出的步幅、手掌接触与落脚误差。

The data used in this project was obtained from mocap.cs.cmu.edu.\
The database was created with funding from NSF EIA-0196217.
