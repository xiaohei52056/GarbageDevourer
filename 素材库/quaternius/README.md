# Quaternius（官方包未取得，已用其 Poly Pizza 账号模型替代）

- 站点：https://quaternius.com/
- 许可：包页 License 字段为 CC0（creativecommons.org/publicdomain/zero/1.0/），描述写明可用于个人与商业项目。
- 现状：**官方 ZIP 未取得**。下载按钮不提供直链，全部跳转 Google Drive 文件夹（例：Animated Robot Pack → drive.google.com/drive/folders/18MU0RtRu9G6SU6uSZ_zMQFmVkRlB4zH5）；本机访问 drive.google.com TCP 超时，尝试 1 次失败。

## 已取得的替代来源（同一作者的官方模型）

`poly_pizza/Quaternius/` 下 36 个 glb，来自作者在 Poly Pizza 的官方账号，许可同为 CC0，含：

- 机器人（带骨骼动画）：Animated Robot、Robot Enemy、Robot Enemy Flying、Robot Enemy Flying Gun、Robot Enemy Large、Robot Enemy Legs Gun
- 场景与道具：Dumpster、Trashcan、Trashcan Large、Trash Container Open、Trash Bag(s)、Barrier Trash、Debris Pile、Barrel、Crate、Pallet、Tires、Traffic Cone、Shipping Container Structure 等

## 缺口

- 官方包的 **FBX/Blend 源文件**与**完整动作库**（走/跑/攻击/受击）尚未取得；现只有 glb 内嵌动画。
- 若需要动作库做 2D 序列帧，需在可访问 Google Drive 的环境下载 Animated Robot / Animated Mech / Ultimate Modular Characters 等包。

## 人工补救

访问 `https://quaternius.com/packs/<pack>.html` → Download → 在 Google Drive 中下载 ZIP → 放入本目录 → 解压 → 在 `ASSET_CATALOG.md` 补登记（许可 CC0）。
