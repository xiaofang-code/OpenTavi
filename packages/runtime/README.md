# @opentavi/runtime

Pi `createAgentSession` 适配器 + Skills 目录约定。禁止自研循环、禁止 spawn `pi` CLI。

**依赖方向：** → event-bus、permission、workspace、session；运行时再接 mcp-host 与 Pi SDK。
