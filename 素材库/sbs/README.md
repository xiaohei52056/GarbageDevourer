# Screaming Brain Studios（未取得文件）

- 站点：https://screamingbrainstudios.com/downloads/
- 许可：站点明示全部包为 CC0 / Public Domain，可商用、可修改、可再分发，无需署名。
- 现状：**目录为空**。该站下载页只有缩略图，所有包的下载按钮都指向 `screamingbrainstudios.itch.io/<pack>`；本机网络访问 itch.io 时 DNS 可解析但 TCP 连接超时（curl 返回 000），尝试 2 次均失败，未取得任何 ZIP。
- 未采用任何替代手段（不镜像、不第三方转存），避免引入来源不明的文件。

## 需要的包（等距 2D，优先级从高到低）

1. Isometric Object Pack — `screamingbrainstudios.itch.io/isometric-object-pack`
2. Isometric Floor Pack — `.../isotilepack`
3. Isometric Wall Pack — `.../isowallpack`
4. Isometric Crates Pack — `.../isometric-tiles-crates-pack`
5. Isometric Doorways Pack — `.../isometric-doorways-pack`
6. Isometric Roads Pack — `.../isometric-roads-pack`
7. Isometric Pathways Pack — `.../isometric-pathways-pack`
8. Isometric Overworld Pack — `.../iso-overworld-pack`
9. Isometric Town Pack — `.../iso-town-pack`
10. Isometric Floor / Wall Texture Pack
11. Interface Button Pack / Game Button Pack / Portrait Frame Pack

## 人工补救方式

在可正常访问 itch.io 的网络（或代理）下打开上述页面，点击 Download → 直接下载 ZIP，放入本目录并按 `<pack>.zip` 命名，再执行：

```powershell
Expand-Archive -LiteralPath .\<pack>.zip -DestinationPath .\<pack> -Force
```

下载后按 `ASSET_CATALOG.md` 的字段补登记，许可按 CC0 记录，来源写各包 itch 页面。
