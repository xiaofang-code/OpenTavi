# @opentavi/bridge

密文信封。不碰工具执行。只把 EventBus 事件封进出站，入站只允许 `message.user` / 权限决议。

**实现真相源。** 设计说明见 `docs/design/bridge.md`。依赖方向：→ event-bus；被 daemon / PWA 使用。
