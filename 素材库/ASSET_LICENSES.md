# 《垃圾吞噬者》外部素材许可台账（ASSET LICENSES）

- 核查日期：2026-12-03（所有下载均在此日完成）
- 核查原则：只收录 CC0、官方明确允许免费商用、或逐项核实并明确允许本项目使用的素材；署名要求如实记录，不把「免费个人使用」当「免费商用」，不规避登录/付费/验证码。
- 逐文件证据：原始 ZIP 全部留档于 `_downloads/`；单个模型/单包的来源页与许可快照记录在 `_downloads/poly_download_log.json`、`_downloads/oga_verify.json`、`_downloads/kenney_download_log.json`。

## 一、许可总表

| 来源 | 作者/权利方 | 许可 | 是否需署名 | 商用 | 原始下载页 | 下载日期 | 入库路径 |
|---|---|---|---|---|---|---|---|
| Kenney（18 包） | Kenney | CC0 1.0 Universal | 否（作者表示欢迎但非必需） | 允许 | https://kenney.nl/assets/（各包页） | 2026-12-03 | kenney/ |
| Poly Pizza（75 模型） | Quaternius、Kenney、Kay Lousberg 等 13 位 | 每个模型页显示 Public Domain (CC0) | 否 | 允许 | https://poly.pizza/m/&lt;id&gt;（id 见日志） | 2026-12-03 | poly_pizza/ |
| ambientCG（6 组） | ambientCG (Lennart Demes) | CC0 1.0 | 否 | 允许 | https://ambientcg.com/view?id=&lt;ID&gt; | 2026-12-03 | ambientcg/ |
| OpenGameArt：isometric-plant-pack | rubberduck | CC0 1.0 | 否 | 允许 | https://opengameart.org/content/free-isometric-plants-pack | 2026-12-03 | opengameart/free-isometric-plants-pack |
| OpenGameArt：roadTiles_nova | Kenney | CC0 1.0（页面署名栏：Credit "Kenney.nl"，非强制） | 否 | 允许 | https://opengameart.org/content/isometric-road-tiles-nova | 2026-12-03 | opengameart/isometric-road-tiles-nova |
| OpenGameArt：isometric hero / heroine | Clint Bellanger | CC BY 4.0 | **是** | 允许（须署名） | https://opengameart.org/content/isometric-hero-and-heroine | 2026-12-03 | opengameart/isometric-hero-and-heroine_CC-BY |
| OpenGameArt：64x64 isometric roguelike tiles | Mitsuhiro Itakura（MedicineStorm 提交） | CC BY 4.0 | **是** | 允许（须署名） | https://opengameart.org/content/64x64-isometric-roguelike-tiles | 2026-12-03 | opengameart/64x64-isometric-roguelike-tiles_CC-BY |
| OpenGameArt：6 isometric buildings | Scribe | CC BY-SA 4.0 | 是 | 允许但**传染性** | https://opengameart.org/content/6-isometric-buildings | 2026-12-03 | **已隔离** `_pending_review/` |
| Screaming Brain Studios（18 包已识别，未下载） | Screaming Brain Studios | 站点声明全部为 CC0 / Public Domain，可商用可修改 | 否 | 允许 | https://screamingbrainstudios.com/downloads/ | 未取得文件 | sbs/（空） |
| Quaternius（官方包，未下载） | Quaternius | 包页标注 CC0（链接至 CC0 1.0） | 否 | 允许 | https://quaternius.com/packs/&lt;pack&gt;.html | 未取得文件（经 Poly Pizza 官方账号取得 36 个同源模型） | quaternius/（空） |

## 二、各来源许可原文要点

1. **Kenney**：站点每个素材页底部标注 License 为 CC0，包内附 `License.txt`（已随包保留）。CC0 允许商用、修改、再分发，无需署名。
2. **Poly Pizza**：模型详情页信息行显示「FBX/GLTF format • Public Domain (CC0)」，并链接至 creativecommons.org 的 CC0 说明；下载无需登录。
3. **ambientCG**：全站素材为 CC0，1K JPG 包内附 `License.txt`。
4. **OpenGameArt**：每个提交页有独立 License 字段（页面用 cc0 / cc-by / cc-by-sa 图标标注），本项目按页面标注逐包核对，未做「同站推定」。
5. **Screaming Brain Studios**：下载页原文为「Every asset pack … released under the CC0 / Public Domain license, and are free to use in any project, commercial or non-commercial, modified or unmodified」。许可无问题，**仅因网络不可达而未取得文件**。
6. **Quaternius**：包页 License 字段为 CC0（链接 creativecommons.org/publicdomain/zero/1.0/），描述写明「free to use in personal and commercial projects」。

## 三、署名文案（若最终采用 CC BY 素材）

```
Isometric Hero / Heroine — Clint Bellanger — CC BY 4.0 — via OpenGameArt.org
64x64 Isometric Roguelike Tiles — Mitsuhiro Itakura — CC BY 4.0 — via OpenGameArt.org
```

放置位置建议：游戏「关于/致谢」页 + 抖音小游戏详情页说明。当前**尚未使用**上述素材，因此项目内暂不需署名。

## 四、许可风险与处置

| 风险项 | 说明 | 处置 |
|---|---|---|
| CC BY-SA 传染性 | `6 isometric buildings` 为 CC BY-SA 4.0，衍生作品须同协议开放 | 已整体移入 `_pending_review/`，不进入正式场景 |
| CC BY 署名遗漏 | 两包 CC BY 素材若使用而未署名即违约 | 目录名加 `_CC-BY` 后缀，目录内 README 与本文档双重提示 |
| 3D 模型来源混淆 | Poly Pizza 上同名模型可能来自不同作者（如 Bench 有 4 位作者版本） | 已按作者分目录存放，禁止跨作者混用同一套场景 |
| 素材与既有美术冲突 | ambientCG 为 PBR 贴图，与「纯 Graphics 不贴图」决策冲突 | 仅作参考，不入 `game/assets/art` |
| 未取得文件的来源 | SBS、Quaternius 官方 ZIP 未落地 | 未在目录中伪造文件，空目录保留 README 说明补救方式 |

## 五、未采用的许可类型（记录在案）

- 任何 CC BY-NC（禁止商用）：未下载。
- 任何「仅个人使用」「需购买」素材：未下载。
- 需登录、付费、验证码才能取得的资源：未尝试绕过，直接记为不可获取。
