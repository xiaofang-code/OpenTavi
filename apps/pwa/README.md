# @opentavi/pwa

阶段 3 遥控器：会话列表、双向消息、权限批准/拒绝。不是完整移动 App，也不是工作台（工作台在 `@opentavi/web`）。

只讲 EventBus 事件。本机开发用进程内 `createInProcessPort`；#26 Bridge 就绪后换成密文端口。

```bash
npm run dev -w @opentavi/pwa
```

可安装（`manifest.webmanifest` + `sw.js`）。不讲 Pi / ACP。
