# @opentavi/daemon

本机常驻控制面。对标 Happy daemon：**执行永远在本机**；手机只通过以后的 Bridge 说话。

- 单实例：`~/.opentavi/daemon.lock`（pid）。第二份进程拒绝启动。
- 状态：`~/.opentavi/daemon.state.json`（pid / 127.0.0.1 端口 / 已登记会话）。
- 本机 HTTP：`GET /status` `/list`，`POST /spawn-session` `/stop-session` `/stop`。
- **不要用 launchd / systemd 用户服务拉起**——会丢掉交互式钥匙串 / PATH，OAuth 会静默 401。从交互式 shell 启动。

阶段 3 后续：#26 Bridge 挂在同一进程上订阅 EventBus。
