# 《垃圾吞噬者》外部素材库目录（ASSET CATALOG）

- 建立日期：2026-12-03
- 素材根目录：`D:\vibe coding\垃圾吞噬者\素材库`
- 用途：为 2D 等距视角的《垃圾吞噬者》建立**候选素材库**，全部为真实下载并解压的文件，不是网页链接收藏。
- 与正式资源的关系：**未改动** `game/assets/art` 下任何现有正式资源，本目录独立存在，供筛选与移植。

## 一、目录结构

```
素材库/
├─ kenney/            Kenney 官方 ZIP 包（18 个，已解压，保留原始目录）
├─ opengameart/       OpenGameArt 单包（CC0 + 需署名两类，目录名带 _CC-BY 后缀）
├─ ambientcg/         ambientCG 材质（6 组 1K JPG，已解压）
├─ poly_pizza/        Poly Pizza 单模型（75 个 glb，按作者分目录）
├─ sbs/               Screaming Brain Studios（见 README，下载通道被网络阻断）
├─ quaternius/        Quaternius 官方包（见 README，下载通道被网络阻断）
├─ _pending_review/   许可或风格未通过，隔离待人工处理
└─ _downloads/        原始 ZIP 留档 + 抓取脚本 + 下载/审查日志 JSON
```

## 二、Kenney（CC0，2D 等距主套件）

原始 ZIP 与解压目录均在 `kenney/<包名>/`，文件数与体积为解压后实测值。

| 素材名称 | 类型 | 格式 | 尺寸/内容 | 作者 | 来源 | 许可 | 文件路径 | 适用场景 | 审核状态 |
|---|---|---|---|---|---|---|---|---|---|
| isometric-tiles-city | 2D 等距地块 | PNG（带 tRNS 透明） | 132×101 等，142 张 | Kenney | kenney.nl/assets/isometric-tiles-city | CC0 | kenney/isometric-tiles-city | 城市废土地面/建筑基座 | 通过 |
| isometric-tiles-buildings | 2D 等距建筑 | PNG | 99×60 等，132 张 | Kenney | …/isometric-tiles-buildings | CC0 | kenney/isometric-tiles-buildings | 回收站厂房、仓库 | 通过 |
| isometric-tiles-landscape | 2D 等距地貌 | PNG | 132×99 等，130 张 | Kenney | …/isometric-tiles-landscape | CC0 | kenney/isometric-tiles-landscape | 荒地、土坡、边界 | 通过 |
| isometric-tiles-vehicles | 2D 等距载具 | PNG | 32×25 等，553 张 | Kenney | …/isometric-tiles-vehicles | CC0 | kenney/isometric-tiles-vehicles | 报废车辆、机械残骸 | 通过 |
| isometric-roads | 2D 等距道路 | PNG | 100×65 等，96 张 | Kenney | …/isometric-roads | CC0 | kenney/isometric-roads | 关卡道路、路径指引 | 通过 |
| isometric-blocks | 2D 等距方块 | PNG | 111×128 等，144 张 | Kenney | …/isometric-blocks | CC0 | kenney/isometric-blocks | 可破坏箱体、堆叠垃圾块 | 通过 |
| isometric-miniature-library | 2D 等距场景件 | PNG 图集 | 256×512 单件图集，291 张 | Kenney | …/isometric-miniature-library | CC0 | kenney/isometric-miniature-library | 书架、桌椅、室内陈设 | 通过 |
| isometric-miniature-farm | 2D 等距场景件 | PNG 图集 | 256×512，459 张 | Kenney | …/isometric-miniature-farm | CC0 | kenney/isometric-miniature-farm | 栅栏、农具、堆料 | 通过 |
| isometric-miniature-bases | 2D 等距底座 | PNG 图集 | 256×512，323 张 | Kenney | …/isometric-miniature-bases | CC0 | kenney/isometric-miniature-bases | 地块底座、平台 | 通过 |
| tiny-city | 2D 顶视（16×16） | PNG | 16×16，136 张 | Kenney | …/tiny-city | CC0 | kenney/tiny-city | 小地图/俯视示意 | 风格待筛（非等距） |
| tiny-factory | 2D 顶视 | PNG | 16×16，136 张 | Kenney | …/tiny-factory | CC0 | kenney/tiny-factory | 小地图/工厂示意 | 风格待筛（非等距） |
| sketch-town | 2D 手绘等距 | PNG 图集 | 256×352，350 张 | Kenney | …/sketch-town | CC0 | kenney/sketch-town | 线稿风备选方案 | 风格待筛 |
| ui-pack | UI | PNG 870 + SVG 434 + OGG 6 | 32/64/128 基准 | Kenney | …/ui-pack | CC0 | kenney/ui-pack | HUD、按钮、面板、弹窗 | 通过 |
| ui-pack-rpg-expansion | UI | PNG 90 | 9×18～18×18 | Kenney | …/ui-pack-rpg-expansion | CC0 | kenney/ui-pack-rpg-expansion | 图标、血条、技能格 | 通过 |
| game-icons | 图标 | PNG 425 | 50×50 / 100×100 | Kenney | …/game-icons | CC0 | kenney/game-icons | 垃圾种类图标、HUD 角标 | 通过 |
| input-prompts | 输入提示 | PNG 3056 + SVG 1504 | 64/128 | Kenney | …/input-prompts | CC0 | kenney/input-prompts | 移动端虚拟摇杆提示 | 通过 |
| particle-pack | 粒子 | PNG 193 | 512×512 | Kenney | …/particle-pack | CC0 | kenney/particle-pack | 吞噬、磁吸、爆炸特效 | 通过（需调色） |
| interface-sounds | 音效 | OGG 100 | — | Kenney | …/interface-sounds | CC0 | kenney/interface-sounds | 按钮、确认、升级音 | 通过 |

> 说明：`isometric-tiles-*` 与 `isometric-roads`、`isometric-blocks` 属同一「Isometric」系列，45° 网格与像素质感一致，可混用；`isometric-miniature-*` 是同一套件的单体图集，尺寸基准为 256×512，需要按图集切分后使用。

## 三、OpenGameArt（单包）

| 素材名称 | 类型 | 格式 | 内容规模 | 作者 | 来源页面 | 许可 | 文件路径 | 适用场景 | 审核状态 |
|---|---|---|---|---|---|---|---|---|---|
| isometric-plant-pack | 2D 等距植被 | ZIP → PNG | 96 条目 | rubberduck | opengameart.org/content/free-isometric-plants-pack | CC0 | opengameart/free-isometric-plants-pack/isometric-plant-pack.zip | 废土杂草、绿化点缀 | 通过 |
| roadTiles_nova | 2D 等距道路 | ZIP → PNG | 102 条目 | Kenney | opengameart.org/content/isometric-road-tiles-nova | CC0 | opengameart/isometric-road-tiles-nova/roadTiles_nova.zip | 道路拼接、引导线 | 通过 |
| isometric hero / heroine | 2D 等距角色（Blend/FBX） | ZIP | 3 包，共 83 条目 | Clint Bellanger | opengameart.org/content/isometric-hero-and-heroine | CC BY 4.0 | opengameart/isometric-hero-and-heroine_CC-BY/ | 角色比例参照 | 需署名 |
| 64x64 isometric roguelike tiles | 2D 等距瓦片 | ZIP | 26 条目 | Mitsuhiro Itakura（MedicineStorm 提交） | opengameart.org/content/64x64-isometric-roguelike-tiles | CC BY 4.0 | opengameart/64x64-isometric-roguelike-tiles_CC-BY/rltiles-pack.zip | 备选瓦片风格 | 需署名 |
| 6 isometric buildings | 2D 等距建筑 | ZIP | 4 包，82 条目 | Scribe | opengameart.org/content/6-isometric-buildings | CC BY-SA 4.0 | _pending_review/oga_6-isometric-buildings_CC-BY-SA/ | — | **隔离，不可直接使用** |

## 四、ambientCG（材质，CC0）

已解压到 `ambientcg/<ID>_1K-JPG/`，每组 10–11 个文件（Color/Normal/Roughness/AO/Displacement 等）。

| 素材 | 类型 | 格式 | 尺寸 | 许可 | 路径 | 适用场景 | 审核状态 |
|---|---|---|---|---|---|---|---|
| Ground037 | 泥土地面 | ZIP→JPG | 1024 | CC0 | ambientcg/Ground037_1K-JPG | 暖棕地面参考 | 参考（项目当前为纯 Graphics 绘制） |
| Ground048 | 沙土地面 | ZIP→JPG | 1024 | CC0 | ambientcg/Ground048_1K-JPG | 荒地地面 | 参考 |
| Concrete034 | 混凝土 | ZIP→JPG | 1024 | CC0 | ambientcg/Concrete034_1K-JPG | 站台、墙面 | 参考 |
| Metal032 | 金属板 | ZIP→JPG | 1024 | CC0 | ambientcg/Metal032_1K-JPG | 机器人金属、集装箱 | 参考 |
| Rust004 | 锈蚀金属 | ZIP→JPG | 1024 | CC0 | ambientcg/Rust004_1K-JPG | 锈桶、废铁堆 | 参考 |
| PavingStones070 | 铺装石 | ZIP→JPG | 1024 | CC0 | ambientcg/PavingStones070_1K-JPG | 广场地砖 | 参考 |

## 五、Poly Pizza（3D 单模型，CC0）

75 个 `.glb`，按作者分目录：`poly_pizza/<作者>/<模型名>.glb`。

| 作者 | 数量 | 模型 |
|---|---|---|
| Quaternius | 36 | Animated Robot、Robot Enemy、Robot Enemy Flying、Robot Enemy Flying Gun、Robot Enemy Large、Robot Enemy Legs Gun、Dumpster、Trashcan、Trashcan Small、Trashcan Large、Trash Container Open、Trash Bag、Trash Bags、Barrier Trash、Debris Pile、Debris Papers、Barrel、Exploding Barrel、Exploding Barrel Spil、Crate、Cube Crate、Scifi Crate、Pickup Crate、Lootbox、Pallet、Bottles、Can Red、Can Broken、Cardboard Boxes、Shipping Container Structure、Tires、Wheel、Traffic Cone、Traffic Barrier、Arrow Sign、Bench |
| Kenney | 13 | Barrel、Barrel Open、Bench Cushion Low、Box、Box Open、Cardboard Box Closed、Cardboard Box Open、Carton、Carton Small、Construction Barrier、Kitchen Coffee Machine、Pizza Box、Soda Can Crushed |
| Kay Lousberg | 8 | Dumpster、Crate、Bench、Box、Box B、Crate Lettuce、Crate of Carrots、Crate of Tomatoes |
| CircuitZ | 3 | Crate 1、Crate 2、Barrel 1 |
| CreativeTrio | 3 | Trash Bin、Tissue Box、Empty Box |
| Isa Lousberg | 3 | Trashcan、Bench、Bench B |
| Polygonal Mind | 3 | Robot、Trash Bin Character、Traffic Cone Character |
| 其余 6 位 | 6 | Shipping Container（Davidlamic000）、Sci Fi Crate（Dipper98）、Wooden Sign（iPoly3D）、Fruit Crate（BlenderVoyage）、crate（cg_world）、Road Cone（smallbigsquare） |

- 动画数据核查：`Quaternius/Animated Robot.glb`、`Robot Enemy*.glb` 的 glTF JSON 中均含 `animations` 节点，**带骨骼动画**，可直接导入引擎验证。
- 适配说明：项目为 2D 等距 Cocos 工程，3D 模型定位是**造型参照 / 转 2D 渲染**，不是直接拖入 2D 场景。

## 六、与现有正式资源的关系

- `game/assets/art/sprites`、`items`、`tiles` 现有 100 个文件（含 .meta），本次**未覆盖、未重命名、未删除**。
- 现有正式素材为纯 Graphics/PNG 扁平风；本库中 Kenney `isometric-*` 与 `ui-pack` 与「平涂色块 + 硬投影」最接近，是首选移植对象。

## 七、质量审查结论（实测）

1. **透明通道**：`isometric-miniature-*`、`sketch-town`、`ui-pack` 均为索引色 PNG + tRNS 透明（抽样 30/包全部有透明信息）；`isometric-tiles-*`、`isometric-roads` 为 RGBA（25/25 抽样有 alpha）。`particle-pack` 为黑底加色贴图（20/25 不透明），属正常设计，用时改混合模式。
2. **尺寸一致性**：`isometric-tiles-city/landscape` 主体在 132×99～133×133；`isometric-tiles-buildings` 99×60 级；`isometric-roads` 100×65 级。同一系列比例协调，跨系列拼接需缩放对齐网格。
3. **阴影一致性（目视抽检）**：`isometric-miniature-*` 的单体图**已烘焙硬投影**（半透明冷灰投影，方向随 `_N/_S` 视角后缀固定），与项目「平涂色块 + 硬投影」方向一致，可优先用；`isometric-tiles-city/landscape` 等地块类**不含**烘焙投影，两组混排时必须统一补投影，否则同一场景会出现「有的物件有影、有的没有」。
3. **文件完整性**：18 个 Kenney ZIP 全部可正常打开并解压；6 个 ambientCG ZIP 全部解压成功；OGA 4 个 ZIP 校验通过，1 个 18.7MB ZIP 中央目录损坏已删除。
4. **重复检测**：按「体积 + MD5」全库扫描，发现 1176 处重复文件，集中在 Kenney `isometric-tiles-city` / `isometric-tiles-buildings` / `isometric-tiles-landscape` 之间的共用图块（同系列共用素材，属正常）。**未做删除**，保留原始包结构，移植时按需去重。
5. **水印/AI 瑕疵**：抽检 Kenney、assetCG、Poly Pizza 样本未见水印与 AI 生成痕迹（三者均为人工/官方产出）。
6. **零字节文件**：Kenney 各包 0 个；OGA 损坏包已剔除。

## 八、可直接使用 vs 待人工审核

**可直接进入游戏（CC0 且风格匹配）**
- `kenney/isometric-tiles-city|buildings|landscape|vehicles`、`kenney/isometric-roads`、`kenney/isometric-blocks`
- `kenney/isometric-miniature-library|farm|bases`（需按 256×512 图集切件）
- `kenney/ui-pack`、`kenney/ui-pack-rpg-expansion`、`kenney/game-icons`、`kenney/input-prompts`
- `kenney/particle-pack`、`kenney/interface-sounds`
- `opengameart/free-isometric-plants-pack`、`opengameart/isometric-road-tiles-nova`

**需人工确认后再用**
- `opengameart/*_CC-BY`：可用于商用，但必须在游戏内或商店页署名（署名文案见 ASSET_LICENSES.md）
- `poly_pizza/*`：CC0，但为 3D，需先决定「转 2D 渲染」还是仅作造型参考
- `ambientcg/*`：CC0，但与当前「纯 Graphics 不贴图」的美术决策冲突，仅建议作配色/材质参考

**已隔离，禁止进入正式场景**
- `_pending_review/oga_6-isometric-buildings_CC-BY-SA`：CC BY-SA 4.0 传染性许可，与商业闭源项目冲突
- `kenney/tiny-city`、`kenney/tiny-factory`、`kenney/sketch-town`：许可无问题，但与等距风格不一致，标为「风格待筛」
