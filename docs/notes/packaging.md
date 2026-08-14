# Electron 打包笔记（#73）

对照：Proma `apps/electron/electron-builder.yml`（AGPL-3.0，本仓只借鉴文件清单，不抄主进程）。  
契约：ADR-005 — **Pi 在 host 子进程里跑，不进 Electron asar。**

## 和 Proma 的差别

| | Proma | OpenTavi |
|---|---|---|
| Pi 跑在哪 | Electron **main** | **Node 子进程**（#70 `opentavi` / `createWebHost`） |
| native 为什么要解压 | main `require()` asar 里的 `.node` 会炸 | 子进程读的是 `extraResources/host`，**默认就不在 asar** |
| asarUnpack | 主路径 | **保险**：万一有人把 `node_modules` 塞进 Electron `files` |

不要把 Proma 的 `asarUnpack` 当成「必须把 Pi 打进 Electron」。那会违反 ADR-005 §2/§4。

## 该怎么装

1. **Electron asar**（`apps/desktop/dist` + 壳的 `package.json`）  
   只有开窗、spawn、指到 `http://127.0.0.1`。`npmRebuild: false`。排除 `@opentavi/**` 符号链接、electron/esbuild、Pi 的 `examples/` `docs/` `*.map`。
2. **extraResources/host**（未打包进 asar）  
   生产用的 host：`apps/web/bin`、Vite 产物、`packages/*` 运行时、**完整** production `node_modules`（含 `@earendil-works/**/*.node`）。  
   子进程 `cwd` / `NODE_PATH` 指这里。
3. **asarUnpack**  
   清单在 `scripts/desktop-packaging.mjs` 的 `ASAR_UNPACK`。生成文件：`apps/desktop/electron-builder.yml`。

`electronVersion` 必须写死。Proma 注释：CI workspace 下 builder 测不到版本。改 Electron 时同时改 `ELECTRON_VERSION` 常量。

## 干净机器上怎么验（#72 落地后）

```text
1. 在构建机：按 electron-builder.yml 打 nsis
2. 拷到没装过 Node/本仓的 Windows
3. 安装 → 启动 → 窗口打开 127.0.0.1
4. Agent 发一条会调 read 的话，不应出现 “Cannot find module *.node”
```

本卡只交 **清单 + 生成器 + 单测**。完整安装包要等 #72 的 `apps/desktop` 主进程去 spawn host。

## 踩坑（先记着）

- workspace `*` 依赖不能靠打包后再 `npm install`；要在构建机 staging `extraResources/host`。
- Windows 上 `.node` 路径里如果还有 asar 虚拟盘符，Pi 的 native 绑定会找不到。host 子进程避开这个问题。
- 未签名安装包会撞 SmartScreen（ADR-005 §5）。不当成本卡失败。怎么发见 [release.md](./release.md)。
