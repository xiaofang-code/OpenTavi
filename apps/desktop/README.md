# @opentavi/desktop

Electron 壳。**不是**新 Runtime。主进程只负责开窗，并 spawn 系统 `node` 跑 `#70` 的 `opentavi` host；渲染进程是浏览器，只加载 `http://127.0.0.1:<port>`。

安全基线（ADR-005）：`contextIsolation` / `nodeIntegration: false` / `sandbox`。没有 preload，没有桌面专用 IPC。

菜单 **File → Bind project folder** 用系统选目录对话框，然后 `POST /api/workspaces/:id/relink`——还是 host 的 HTTP，权限门仍是那一扇。

**不常驻托盘。** 关窗即退。后台遥控继续走 `packages/daemon`，不要两个常驻进程。

## 开发

先打前端包（host 要 serve `apps/web/ui`），再开桌面：

```bash
npm run build -w @opentavi/web
npm run desktop
```

需要本机 PATH 上有 Node ≥ 22.19。主进程故意不使用 Electron 自带的 Node（ADR-005：Pi native / 工作区解析不跟 Electron ABI 绑死）。

## 打包（第一期：未签名 Windows）

```bash
npm run build -w @opentavi/web
npm run desktop:pack
```

产物在 `apps/desktop/out/`。打包文件清单由 #73 的 `electron-builder.yml` 生成（host 在 extraResources/host，不进 asar）。SmartScreen 会报警——未签名，不是缺陷。

干净机器仍需安装 Node 22+（host 子进程）。
