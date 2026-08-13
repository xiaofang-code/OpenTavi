# @opentavi/daemon

本机常驻控制面。对标 Happy daemon：**执行永远在本机**；手机只通过以后的 Bridge 说话。

- 单实例：`~/.opentavi/daemon.lock`（pid）。第二份进程拒绝启动。
- 状态：`~/.opentavi/daemon.state.json`（pid / 127.0.0.1 端口 / 已登记会话）。
- 本机 HTTP：`GET /status` `/list` `/key` `/events?sessionId&fromSeq`，`POST /spawn-session` `/stop-session` `/inject` `/stop`。
- `/events` 与 `/inject` 走 `@opentavi/bridge` 密文信封；两个 HTTP 客户端可共享同一 EventBus 会话。
- **不要用 launchd / systemd 用户服务拉起**——会丢掉交互式钥匙串 / PATH，OAuth 会静默 401。从交互式 shell 启动。
