# Maker MCP 接入说明（《垃圾吞噬者》）

生成时间：2026-12-03

## 一、装了什么

| 项 | 位置 / 版本 |
|---|---|
| Maker MCP 包 | `@taptap/maker` 0.0.42，运行时 `C:\Users\ccb\.taptap-maker\mcp-runtime\0.0.42` |
| Codex 配置 | `C:\Users\ccb\.codex\config.toml` |
| Cursor 配置 | `C:\Users\ccb\.cursor\mcp.json` |
| Claude 配置 | `C:\Users\ccb\.claude.json` |
| MCP 启动器 | `D:\node.exe`（v24.15.0） |
| TapTap 登录 | 已完成，`pat=true` / `tap_auth=true` |
| Lua LSP | `C:\Users\ccb\.taptap-maker\lua-lsp-venv\Scripts\maker-lua-lsp.exe` |
| 3D 运行时 | UrhoXRuntime 1.40.6，`C:\Users\ccb\.taptap-maker\runtime` |

三份 IDE 配置的原文件都备份为 `*.bak_tapmak`。

## 二、两个工程的关系

- **Cocos 主线不动**：`D:\vibe coding\垃圾吞噬者`（Cocos Creator 3.8.8 + 抖音小游戏，3D-P1 已完成）
- **Maker 工程新建**：`D:\vibe coding\垃圾吞噬者-maker`（urhox + Lua 5.4）

Maker 工程信息：

- app_id：`261dd672-4bda-478a-bab3-1f3f66df5fad`
- 绑定文件：`.maker-mcp/config.json`
- dev-kit 版本：`20261201-084448`
- 当前入口：`scripts/main.lua`（内容 = `templates/scaffold-3d-scene.lua` 示例）

两套引擎不通用：Cocos 的 `Renderer3D.ts` / `World.ts` 不能迁移过去，玩法要按 Maker 的 Lua 脚手架重写。可复用的是素材（ambientCG 贴图、glb）和设计（城市大地图 + 吞→压砖→压板→闸门→Boss 链）。

## 三、常用命令

统一在 `D:\vibe coding\垃圾吞噬者` 下执行（`taptap-maker` 未进 PATH，用 npx）：

```powershell
$t = 'D:\vibe coding\垃圾吞噬者-maker'

npx -y @taptap/maker doctor --target-dir $t --json          # 体检
npx -y @taptap/maker preview start  --target-dir $t --json  # 开预览窗
npx -y @taptap/maker preview stop   --target-dir $t --json  # 关预览
npx -y @taptap/maker preview logs   --target-dir $t --limit 40 --json
npx -y @taptap/maker preview validate --target-dir $t --mode screenshot --screenshot-frame 900 --duration-ms 90000 --json
npx -y @taptap/maker console open   --target-dir $t --json  # 打开 Maker 控制台
```

截图证据落在 `~\.taptap-maker\preview\<项目哈希>\validation\<run_id>\screenshot.png`。

## 四、已修的两个环境坑（重装会再遇到）

**1. Windows curl 的证书吊销检查离线，导致 runtime 装不上**

系统 curl 走 Schannel，报 `CRYPT_E_REVOCATION_OFFLINE (0x80092013)`。`preview install` 因此恒失败。修复方式（只影响本次调用，不改系统策略）：

```powershell
$ch = "$env:TEMP\maker_curlhome"
New-Item -ItemType Directory -Force -Path $ch | Out-Null
Set-Content "$ch\_curlrc" -Value "ssl-no-revoke" -Encoding ascii
$env:CURL_HOME = $ch
$env:PYTHONIOENCODING = 'utf-8'
& 'D:\python\python.exe' "$t\.cli\install-urhox-runtime.py" --dest "$env:USERPROFILE\.taptap-maker\runtime" --platform win32 --tag stable --timeout 180
```

（`PYTHONIOENCODING` 是必要的：安装脚本用 utf-8 读 curl 的 stderr，中文 Windows 会抛 `UnicodeDecodeError`。）

**2. CLI 只认 `~\.taptap-maker\runtime\installation.json`**

手装完 runtime 后 CLI 仍报 `install_state: missing`，因为它读的不是项目 `.cli` 目录。补一份清单即可：

```json
{
  "install_state": "ready",
  "executable": "C:\\Users\\ccb\\.taptap-maker\\runtime\\UrhoXRuntime.exe",
  "runtime": { "runtime_version": "1.40.6", "commit": "51845e82a89066bee60cb46d8d6e21f6474d2f37" }
}
```

## 五、容易误判的一点：启动慢，早截帧是黑的

bootstrap 共 17 步，本机（940MX）在第 **707 帧**才走完。用 `--screenshot-frame 120` 截图会得到 97% 黑色画面并被判定 `bootstrap_incomplete`——那是启动没完，不是代码错。

## 六、MCP 工具启用

MCP 服务定义已写入三个 IDE 配置，但需要**重启对应客户端**（Cursor / Codex / Claude）才会在当前会话挂上 Maker 工具。本会话我走的是 CLI，功能等价。

## 七、下一步

1. 用 `scaffold-3d-character.lua` 起"城市 + 角色"骨架（角色控制、第三人称相机、GameHUD 摇杆已在脚手架里）
2. 把城市大地图按 Lua 重建：地面网格、道路、建筑体块、路灯、Boss 大院
3. 迁机制：吞废料 → 压砖 → 压板 → 闸门（只锁 Boss 大院一段）→ Boss
4. 素材接入：ambientCG 贴图放 `assets/Textures`，glb 用 `import-glb` skill 导入
5. 每步用 `preview validate` 出图验收，最后 `maker_build_current_directory` 走远端构建
