# @opentavi/pwa

阶段 3 遥控器：会话列表、双向消息、权限批准/拒绝。不是完整移动 App，也不是工作台（工作台在 `@opentavi/web`）。

默认走 **`createHttpRemotePort`**，对接本机 Daemon（密文 `/events` + `/inject`）。两个浏览器 profile 打开同一 URL 即可共享会话。`createInProcessPort` 只留给单测。

```bash
# 终端 1：Daemon 固定 8787（需带 EventBus，工作台/dev 脚本会起）
# 终端 2：
npm run dev -w @opentavi/pwa
```

浏览器打开 `http://127.0.0.1:5174/?daemon=http://127.0.0.1:8787`（省略 query 时也默认这个 Daemon 地址）。

可安装（`manifest.webmanifest` + `sw.js`）。不讲 Pi / ACP。
