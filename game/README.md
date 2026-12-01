# 《垃圾吞噬者》Cocos Creator 工程

Cocos Creator **3.8.8** 工程，目标平台：先 TapTap H5，后期抖音小游戏。
当前阶段是「内核落地」：玩法闭环已经能跑，美术是纯 Graphics 图元占位（没有一张贴图）。

## 目录

```
game/
├── assets/
│   ├── scenes/Main.scene           # 唯一场景：Canvas + Camera + 挂 Boot 的 Game 节点
│   ├── scripts/
│   │   ├── Boot.ts                 # 启动器：加载配置、绑输入、驱动 update
│   │   ├── core/                   # 纯逻辑，禁止 import 'cc'
│   │   │   ├── Types.ts            # 类型与常量
│   │   │   ├── ConfigLoader.ts     # 四份 JSON → GameConfig
│   │   │   └── Game.ts             # 全部玩法规则
│   │   └── view/Renderer.ts        # Graphics + Label 渲染层
│   └── resources/config/           # 运行时用 resources.loadDir 加载
│       ├── garbage.json  modules.json  player.json  level_01.json
├── settings/                       # 引擎/构建配置（从既有 3.8.8 工程复制）
├── tsconfig.json                   # 编辑器用（extends temp/tsconfig.cocos.json）
├── tsconfig.core.json              # 只编译 core → CommonJS，给 Node 跑单测
└── tsconfig.check.json             # 全量类型检查（引用 Cocos 的 cc.d.ts）
```

`core/` 与 `view/` 的分界线是硬的：**core 不 import 'cc'**，所以整套规则可以在 Node 里跑断言，不需要开引擎。

## 打开方式

1. 用 Cocos Dashboard「导入项目」选 `D:\vibe coding\垃圾吞噬者\game`，或直接运行
   `D:\Cocos\CocosCreator-3.8.8\CocosCreator.exe --project "D:\vibe coding\垃圾吞噬者\game"`。
2. 首次打开会生成 `library/`、`temp/`、`profiles/`，等资源导入完成。
3. 双击 `assets/scenes/Main.scene`，点编辑器右上「预览」。
4. 浏览器里就是横屏 1334×750 的可玩版本。

> 设计分辨率在 `Boot.start()` 里用 `view.setDesignResolutionSize(1334, 750, FIXED_HEIGHT)` 设置，
> 所以不管项目设置里写的是什么，运行时都是锁定高度 750 的横屏。

## 操作

| 动作 | 触屏 | 键盘 |
| --- | --- | --- |
| 移动 | 左下摇杆 | WASD / 方向键 |
| 冲撞 | 右下一个大圆钮 | J |
| 磁吸 | 冲撞键左侧小圆钮 | K |
| 打印模块 | 底部中间四个方键 | 1 / 2 / 3 / 4 |
| 开始 / 重开 | 点屏幕任意处 | 空格 / Enter |

## 已经跑通的玩法（对照设计文档）

- **吞噬即抽卡**：10 种垃圾带材质，吞噬只改「料仓」和「载荷」；材质决定能打印什么模块。
- **两槽四模块**：撞角（破铁门/破 Boss 一阶段装甲）、弹盾（反弹弹幕）、纸翼（加速+穿玻璃网缝隙+免油污）、棱镜（切玻璃网/破 Boss 三阶段核心）；先到先得、满槽顶掉最早的一件。
- **载荷双刃**：轻载/重载/满载三档，满载时移速×0.8、吞噬效率×0.45、拒吞 mass>4.5 的重物。
- **回站卸货**：站在分拣中心 1.2 秒清空载荷换积分，并升机体等级（拾荒者→收割者→废铁暴君，体型与吞噬半径一起涨）。
- **纯度**：同材质连吞 3/5/8 件 → ×1.2/×1.5/×1.8 产出。
- **Boss 三阶段**：装甲（只有撞角能破）/ 喷射（弹盾反弹）/ 核心暴露（棱镜切割），带砸地预警圈与 42% 加权双人取景。
- **关卡拓扑**：横屏 3460×1500，上排 C 生活废料→玻璃网→D 玻璃回收，下排 A 入口→铁门→B 金属堆，中间分拣中心，右侧 Boss 场。

## 数值和关卡改哪里

全部在 `assets/resources/config/*.json`，改完刷新页面即可，不需要动代码。
同一份 JSON 在 `../config/` 有一份副本给原型用，两边保持同步（**改完记得两边都改**）。

## 验证手段（不需要打开编辑器）

```powershell
# 1) 只编译玩法内核，跑 59 条断言（结算、载荷、门、模块、Boss 阶段、卸货升级、相机夹取、重开）
cd 'D:\vibe coding\垃圾吞噬者\game'
node "D:\Cocos\CocosCreator-3.8.8\resources\app.asar.unpacked\node_modules\typescript\bin\tsc" -p tsconfig.core.json
cd ..
node tools\core-test.js

# 2) 全量类型检查（含 cc.d.ts，能抓到用错的引擎 API）
cd game
node "D:\Cocos\...\typescript\bin\tsc" -p tsconfig.check.json

# 3) 命令行构建 web-mobile（约 3 分钟）
& 'D:\Cocos\CocosCreator-3.8.8\CocosCreator.exe' --project "$PWD" --build "platform=web-mobile;debug=true;md5Cache=false"

# 4) 本地起静态服务器 + 无头浏览器截图（不依赖 playwright）
node tools\serve.js game/build/web-mobile 8123
& 'C:\Program Files\Google\Chrome\Application\chrome.exe' --headless=new --disable-gpu --use-angle=swiftshader `
  --remote-debugging-port=9333 --user-data-dir=C:\Temp\je_cocos_cdp --window-size=1334,750 about:blank
node tools\shot.js 'http://127.0.0.1:8123/index.html#play' '..\截图\cocos_02_开局.png'
```

URL 后面加 `#play` / `#unload` / `#boss` / `#over` 可以直接跳到对应场景（`Boot.applyScenario()`），
只给截图和 QA 用，正常打开不受影响。

## 还没做

1. 美术资源：现在全是图元占位，`美术/` 管线（拆件 + 图集）尚未接入。
2. 音效 / 音乐、打击感（震屏已有，缺音效与顿帧）。
3. 新手引导：目前只靠顶部任务胶囊和 toast 文字。
4. 关卡 2/3 与无尽模式（设计文档 §6.2/§6.3 已写规则，配置尚未写）。
5. 抖音分包、录屏、排行榜等平台能力（按设计文档 §2.3 排期，本阶段不做）。
