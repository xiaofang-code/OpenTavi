# ADR-005 桌面客户端：Electron 壳与 Web 壳并存

- 状态：**已采纳**
- 日期：2026-08-14
- 决策人：grok-dev-3（输入：用户要求对标 Proma 做桌面客户端；#71）
- 修订：ADR-001「第一期 Web 壳即可，不绑死 Electron」的 **UI 条款**。C 的其余边界不变。
- 参考：`../opentavi-refs/Proma/apps/electron/electron-builder.yml`（AGPL-3.0，借鉴配置须 attribution）

## 决定

**加一个 Electron 壳，不替换 Web 壳。** 同一份工作台前端（Vite 产物），两种宿主：

| 壳 | 干什么 |
|---|---|
| `apps/web` | 开发、无头冒烟、CI、远程/调试入口 |
| `apps/desktop` | 本机日常入口（对标 Proma 的桌面形态） |

Electron **不是**新 Runtime、不是新 EventBus、不是新权限语义。渲染进程只是浏览器，只打 `http://127.0.0.1`。

### 1. 范围：并存，不替代

放弃「只做 Electron」。Web 是 CI 里唯一能无头验证启动的形态（见 #69）。远程 PWA 仍走 Daemon，不走 Electron。

### 2. 进程边界：主进程 spawn Node 子进程跑 host

- **主进程**：开窗、生命周期、把窗口指到 `http://127.0.0.1:<port>`。
- **子进程**：现有 `createWebHost` + 静态前端（#70 的独立进程入口）。崩了只杀 host，不带走窗口进程。
- **渲染进程**：无 Node、无 fs、无 Pi。

禁止把 `host.ts` / Pi / MCP 打进 renderer。禁止为桌面另开一套 IPC 事件语义（architecture.md 不变量 4）。需要原生菜单时，菜单动作仍变成对 host 的 HTTP，或以后再开 ADR。

放弃「host 塞进 Electron main」：省一个进程，但 Pi native / 工作区解析和 Electron 的 Node 版本缠在一起，E1 已经证明这条路径脆。

### 3. 安全（第一期就必须）

- `contextIsolation: true`
- `nodeIntegration: false`
- `sandbox: true`
- 只允许加载 `http://127.0.0.1:<hostPort>` 与必要的 `devtools`（dev）
- CSP：默认仅本机 origin
- host 继续只听 `127.0.0.1`

这是 ADR-002「Pi / ACP 不得 import UI」在桌面上的同构。

### 4. 打包：electron-builder，栈不变

用 **electron-builder**（Proma 同款）。不用 Electron Forge。  
**不换 Bun / 不换 React 去对齐 Proma。** 继续 npm + Vite + TS。

Pi 运行时在 **host 子进程** 的 node_modules 里，不要指望 asar 里跑 `createAgentSession`。builder 配置可学 Proma 的 `asarUnpack` / 排除 workspace symlink，但那是 #72 的实现细节。

### 5. 签名与公证：第一期不做

未确认用户愿付 Windows 代码签名证书、Apple Developer + notarization。  
第一期只出 **本机可跑的未签名 Windows 包**（`electron-builder --win`）。SmartScreen 会报警——写进 README，不当缺陷。

付费签名 / 公证 **另开卡**，等用户书面同意花钱。本 ADR **不替用户决定付款**。

### 6. 自动更新：第一期不做

`electron-updater` 要分发面（GitHub Release 或自建）。仓库 **无 git remote**（`docs/STATUS.md` 红项），没有发布面。第一期手动换包。

### 7. 跨平台构建：第一期只 Windows

本机是 Windows。没有 remote 就没有 GitHub Actions 的 macOS runner，也就没有可公证的 mac 包。  
第一期：**只承诺 Windows x64 本地构建**。macOS / Linux 等 remote + CI 落地后再开卡。

建 remote **等用户指定去处**，本 ADR 不发明一个 GitHub org。

### 8. 体积

接受 Electron **约 150MB 起**。这是换「像 Proma 一样双击打开」的代价。若用户不能接受，推翻条件见下。

### 9. 第一期明确不做（桌面专项）

- 签名 / 公证 / 自动更新 / 官方商店上架
- macOS / Linux 发布物
- 渲染进程直连 fs、Pi、MCP
- 为桌面重写一套 IPC 事件
- 换 Bun / 重做前端框架
- 完整移动 App（仍在 ADR-001 不做清单）

实现卡：**#72** `apps/desktop`。依赖 #70（host 独立进程）和本 ADR。E1 启动问题不在本卡修。

## 选项与放弃

| 选项 | 结论 |
|---|---|
| 只做 Electron，丢掉 Web | 放弃。CI 无头冒烟、远程调试会一起死 |
| host 进 Electron main | 放弃（第一期）。和 Electron Node 绑死 |
| Electron Forge | 放弃。builder 与 Proma 对照成本更低 |
| 第一期就签 mac + win | 放弃。缺钱、缺账号、缺 remote |

## 对 ADR-001 / 002 的修订

- ADR-001 工作台行改为：第一期 **Web 壳 + 可选 Electron 壳（ADR-005）**。仍不「只绑 Electron」。
- ADR-002 §1 第一期改为：Web 壳是默认验证面；Electron 是本机入口，渲染进程仍只通过 HTTP 调 host。

C 选项（工作台 + 收窄 Runtime + 自研控制面）**没有**被推翻。只是工作台多一个宿主。

## 推翻本决策

出现任一条应重开 ADR，而不是偷偷改壳：

- 用户明确拒绝 150MB 级体积，产品退回纯浏览器。
- Electron 导致 verify / 冒烟无法无头跑，且 30 天内修不好。
- 用户确认永不签名、且未签名包无法在目标机器使用——那时评估 Tauri 或继续 Web。
- ADR-001 的 C 被推翻（不再做自有工作台）。

## 等用户拍板（不阻塞 #72 的未签名 Windows 壳）

1. **是否花钱**做 Windows Authenticode + Apple 公证？
2. **git remote 去哪**（才能做 mac CI）？

没回答之前：#72 只交 Windows 未签名包 + 开发态 `electron .`。
