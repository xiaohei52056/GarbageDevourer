# 《垃圾吞噬者》素材下载报告（ASSET DOWNLOAD REPORT）

- 执行日期：2026-12-03
- 执行环境：本机 Windows（PowerShell 7.6.4），网络：直连
- 结论先行：**18 个 Kenney 包 + 4 个 OpenGameArt 包（其中 1 个已隔离）+ 6 组 ambientCG 材质 + 75 个 Poly Pizza 模型**已真实下载、解压、校验；**Screaming Brain Studios 与 Quaternius 官方 ZIP 因目标站点在本机网络不可达而未取得**，已如实记录，未用网页预览图充当素材。

## 一、实际访问的网站（逐个实测）

| 站点 | 结果 | 说明 |
|---|---|---|
| https://kenney.nl/assets | 可访问 | 走官方 `download-link` 签名接口取 ZIP，18 包全部成功 |
| https://quaternius.com/ | 页面可访问 | 包页确认 CC0，但下载按钮指向 Google Drive 文件夹 |
| https://poly.pizza/ | 可访问 | 模型页 `static.poly.pizza` 直链可取 glb，无需登录 |
| https://screamingbrainstudios.com/downloads/ | 页面可访问 | 包列表可读，全部下载链接指向 itch.io |
| https://opengameart.org/ | 可访问 | 提交页直链 ZIP 可取 |
| https://ambientcg.com/ | 可访问 | `get?file=xxx_1K-JPG.zip` 直链可取 |
| https://itch.io/ | **不可达** | DNS 解析正常（50.117.117.42），TCP 连接超时，curl 返回 000 |
| https://drive.google.com/ | **不可达** | 同上，TCP 超时 |

## 二、搜索到的素材包数量

| 来源 | 候选 | 实际入库 |
|---|---|---|
| Kenney | 32 个（isometric 标签 16 个 + 2D 分类 16 个，另有 UI/图标/音效按需补选） | 18 个包 |
| Screaming Brain Studios | 18 个（等距地块、墙、门洞、道路、路径、箱子、地面/墙面贴图、按钮、界面、肖像框、沙盒风、动画旗帜等） | 0（通道被阻断） |
| Quaternius | 1 个已核实（Animated Robot Pack，另有 Mech/Junk Food 等同类包同样指向 Drive） | 0（通道被阻断，改用其 Poly Pizza 官方账号模型 36 个） |
| Poly Pizza | 312 个候选模型（作者页 + 12 组关键词检索） | 75 个 glb |
| OpenGameArt | 9 个候选提交 | 4 个包（另 1 个 CC BY-SA 包已隔离） |
| ambientCG | 6 组材质 | 6 组 |

## 三、成功下载清单（含实测体积）

### Kenney（18 包，解压后 9772 个文件）

| 包 | ZIP | 解压后文件 | 解压后体积 | ZIP 校验 |
|---|---|---|---|---|
| isometric-tiles-city | 0.94MB | 147 | 0.95MB | 通过 |
| isometric-tiles-buildings | 1.63MB | 136 | 1.64MB | 通过 |
| isometric-tiles-landscape | 1.09MB | 134 | 1.10MB | 通过 |
| isometric-tiles-vehicles | 2.16MB | 563 | 2.14MB | 通过 |
| isometric-roads | 0.59MB | 101 | 0.69MB | 通过 |
| isometric-blocks | 6.95MB | 156 | 8.09MB | 通过 |
| isometric-miniature-library | 5.55MB | 297 | 5.52MB | 通过 |
| isometric-miniature-farm | 9.67MB | 463 | 9.60MB | 通过 |
| isometric-miniature-bases | 5.93MB | 329 | 5.88MB | 通过 |
| tiny-city | 0.09MB | 141 | 0.07MB | 通过 |
| tiny-factory | 0.09MB | 141 | 0.07MB | 通过 |
| sketch-town | 2.73MB | 356 | 2.77MB | 通过 |
| ui-pack | 1.17MB | 1315 | 1.35MB | 通过 |
| ui-pack-rpg-expansion | 0.20MB | 94 | 0.27MB | 通过 |
| game-icons | 1.00MB | 434 | 3.88MB | 通过 |
| input-prompts | 4.84MB | 4667 | 5.68MB | 通过 |
| particle-pack | 14.31MB | 195 | 14.52MB | 通过 |
| interface-sounds | 0.80MB | 103 | 0.92MB | 通过 |

### OpenGameArt（4 包入库 + 1 包隔离）

| 包 | 文件 | 体积 | 条目 | 许可 | 校验 |
|---|---|---|---|---|---|
| free-isometric-plants-pack | isometric-plant-pack.zip | 23.4MB | 96 | CC0 | ZIP 可读 |
| isometric-road-tiles-nova | roadTiles_nova.zip | 607KB | 102 | CC0 | ZIP 可读 |
| isometric-hero-and-heroine_CC-BY | 3 个 ZIP | 25.5MB | 83 | CC BY 4.0 | ZIP 可读 |
| 64x64-isometric-roguelike-tiles_CC-BY | rltiles-pack.zip | 269KB | 26 | CC BY 4.0 | ZIP 可读 |
| （隔离）oga_6-isometric-buildings_CC-BY-SA | 4 个 ZIP | 44.2MB | 82 | CC BY-SA 4.0 | ZIP 可读 |

### ambientCG（6 组，71 个文件，87.2MB）

Ground037、Ground048、Concrete034、Metal032、Rust004、PavingStones070，每组分 Color/Normal/Roughness/AO/Displacement 等 10–11 个文件，全部解压成功。

### Poly Pizza（75 个 glb，7.3MB）

按作者分布：Quaternius 36、Kenney 13、Kay Lousberg 8、CircuitZ 3、CreativeTrio 3、Isa Lousberg 3、Polygonal Mind 3、其余 6 位各 1。全部通过 glTF 魔数校验（文件头 `glTF`），其中 6 个机器人模型含 `animations` 节点。

## 四、下载失败清单与原因

| 目标 | 失败数量 | 失败原因 | 是否已重试 |
|---|---|---|---|
| Screaming Brain Studios 全部等距/UI 包 | 18 | 站内无直链，下载全部跳转 itch.io；itch.io 在本机 DNS 可解析但 TCP 连接超时（curl 返回 000），属网络层阻断 | 重试 2 次（PowerShell + curl），均超时 |
| Quaternius 官方 ZIP 包 | 1（已核实 Animated Robot Pack） | 下载按钮指向 Google Drive 文件夹，drive.google.com 同样 TCP 超时 | 重试 1 次 |
| OGA：isometric-64x64-outside-tileset | 1 | 提交页无 ZIP 直链（附件为外链），未取得文件 | 否 |
| OGA：isometric-64x64-medieval-building-tileset | 1 | 同上 | 否 |
| OGA：isometric-buildings-1 | 1 | 页面标 CC0 但无可下载附件 | 否 |
| OGA：isometric-miniature-dungeon | 1 | 同上（与 Kenney 包重复，价值低） | 否 |
| OGA：6-isometric-buildings 中的 `Isometric Building Pack.zip` | 1 个文件 | 18.7MB，下载不完整，ZIP 中央目录缺失（`End of Central Directory record could not be found`） | 已删除损坏文件，保留同包其余 4 个文件 |

> 未对任何站点使用登录、付费、验证码绕过手段；未把网页预览图当作素材交付。

## 五、下载与校验方法（可复现）

1. Kenney：抓取素材页 → 取 `data-download-id` → 请求 `https://kenney.nl/download-link/<id>` 拿签名 URL → 下载 ZIP → 校验文件头 `PK`。
2. Poly Pizza：作者页/搜索页取 `/m/<id>` → 详情页解析 `static.poly.pizza/<uuid>.jpg` → 同 uuid 的 `.glb` → 校验文件头 `glTF`。
3. OpenGameArt：提交页取 `/sites/default/files/*.zip` → 下载 → 用 `System.IO.Compression` 打开校验条目数。
4. ambientCG：`get?file=<ID>_1K-JPG.zip` → 下载 → 校验 `PK` → 解压。
5. 脚本与日志全部留档：`_downloads/fetch_kenney.ps1`、`fetch_poly.ps1`、`fetch_oga.ps1`、`extract_kenney.ps1`、`verify_oga.ps1`、`quality_audit*.ps1` 及对应 `*_log.json`。

## 六、素材分类目录（实测体量）

```
素材库/                     9960 个文件，313.4MB
├─ kenney/                  9772 个文件，65.1MB（18 包）
├─ opengameart/             6 个文件，49.7MB（4 包）
├─ ambientcg/               71 个文件，87.2MB（6 组）
├─ poly_pizza/              75 个文件，7.3MB（13 位作者）
├─ _pending_review/         4 个文件，44.2MB（CC BY-SA 隔离）
├─ _downloads/              32 个文件，59.8MB（原始 ZIP + 脚本 + 日志）
├─ sbs/                     0（空，见 README）
└─ quaternius/              0（空，见 README）
```

## 七、可直接进入游戏项目的素材

- `kenney/isometric-tiles-city|buildings|landscape|vehicles`、`kenney/isometric-roads`、`kenney/isometric-blocks`——与「平涂色块 + 硬投影 + 45° 等距」最贴近，可直接切图入场景。
- `kenney/isometric-miniature-library|farm|bases`——家具与陈设的单体图集，需先按 256×512 切件。
- `kenney/ui-pack`、`ui-pack-rpg-expansion`、`game-icons`、`input-prompts`——HUD、按钮、垃圾种类图标、移动端操作提示。
- `kenney/particle-pack`、`interface-sounds`——吞噬/磁吸/升级反馈。
- `opengameart/free-isometric-plants-pack`、`isometric-road-tiles-nova`——环境装饰与道路拼接。

## 八、尚需人工审核的素材

1. `poly_pizza/` 全部 75 个模型：许可 CC0 无问题，但项目是 2D，需决策「转 2D 渲染」还是仅作造型参考；`Bench`、`Crate`、`Barrel` 存在多作者同名版本，混用会破坏风格统一。
2. `opengameart/*_CC-BY`：可用但必须署名，需确认致谢页位置后再放入场景。
3. `_pending_review/oga_6-isometric-buildings_CC-BY-SA`：传染性许可，建议弃用。
4. `kenney/tiny-city`、`tiny-factory`、`sketch-town`：许可合规但视角/画风与等距主线不一致。
5. `ambientcg/` 6 组材质：CC0 合规，但与「纯 Graphics 不贴图」的现行美术决策冲突，建议只取配色参考。

## 九、下一步建议

1. 用 `isometric-tiles-*` + `isometric-roads` 先拼一张 8×8 的关卡测试图，验证 45° 网格与现有 `game/assets/art/tiles/ground.png` 的比例关系。
2. 从 `isometric-miniature-library|farm` 里先切 10 件家具/堆料，做「可吞噬物」候选池。
3. 若必须要 SBS 的等距地块：需在可访问 itch.io 的网络环境（或代理）下手动下载，本机网络无法完成，脚本已记录可直接复用的入口。
4. Quaternius 的完整包（含 FBX/Blend 与动作）同样需在可访问 Google Drive 的环境下载；当前已用其 Poly Pizza 官方账号的 36 个模型覆盖道具需求。
