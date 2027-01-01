# 开发与发布检查

## 接入方式

插件遵循 [Magpie 的 Agent 规范](https://usemagpie.ai/docs/plugins#agents)，沿用社区 [Eta](https://github.com/magpie-community/plugins/tree/main/packages/eta) 的连接开关和 [zycode](https://github.com/magpie-community/plugins/tree/main/packages/zycode) 的常驻运行模块。无需修改 Dora 源码。

| 文件 | 职责 |
| --- | --- |
| `dora.agent.js` | 在 Magpie 的 JavaScript 沙箱注册 `dora`。接收当前 Agent 可见的聊天模型，保留完整模型 ID。Dora 管理实际选择。 |
| `index.mjs` | 在 Magpie 的 Bun 插件宿主内启动单例。每 1.5 秒检查一次连接文件，正常退出前再同步一次。 |
| `runtime.mjs` | 解析本机数据路径和连接文件。拒绝非法网关与损坏的配置。若同步成功且文件内容未变，跳过数据库操作。 |
| `storage.mjs` | 用 [Bun SQLite](https://bun.com/docs/runtime/sqlite) 在同一事务内更新模型及归属记录。 |
| `library.mjs` | 读取 Dora 当前工作目录，单独同步资源库技能与指令，切换目录时清理旧链接。 |

数据库使用 Dora 桌面版的默认位置。

| 系统 | 路径 |
| --- | --- |
| Windows | `%APPDATA%\IppClub\DoraSSR\dora.db` |
| macOS | `~/Library/Application Support/IppClub/DoraSSR/dora.db` |
| Linux | `$XDG_DATA_HOME/IppClub/DoraSSR/dora.db`，未设置时从 `~/.local/share` 查找 |

Dora 首次打开 [Agent 配置](https://github.com/IppClub/Dora-SSR/blob/7cfddd247b991a051cf315f2eaf98de9f38f491c/Assets/Script/Dev/WebServer.yue#L1591-L1651) 时创建表并完成升级。插件会等待配置版本与名称版本就绪。Dora 的 HTTP 配置接口要求引擎在线，并按单行更新。直接写本机 SQLite 能同时更新模型和归属记录，也支持引擎关闭时同步。升级 Dora 后，应先复核字段和迁移逻辑。

同步时，插件按行号读取已有配置，比较整行内容的摘要。用户在 Dora 中修改配置后，插件下次同步会放弃管理该行。若表结构出现不支持的列，插件会停止写入并在宿主日志中提示检查 Dora 版本。

连接文件只接受本机 HTTP 网关。写入 Dora 的请求地址以 `/v1/chat/completions` 结尾。上下文长度未知时沿用 Dora 的 64000 默认值。模型未提供输出上限，或上限占满上下文时，按窗口的 20% 预留输出，给[历史消息压缩](https://github.com/IppClub/Dora-SSR/blob/7cfddd247b991a051cf315f2eaf98de9f38f491c/Assets/Script/Lib/Agent/Runtime/Memory.ts#L1794-L1807)留出输入空间。

## 资源库和模型能力

Magpie 根据 [Agent 的 library 声明](https://usemagpie.ai/docs/zh/plugins#agents) 写入 `~/.config/magpie-dora/skills` 和 `AGENTS.md`。Dora 的工作目录可变，插件从 `dora.db` 的 `Config.writablePath` 读取，未设置时使用数据库所在目录。工作目录不可用时等待恢复。

- [Dora 技能加载器](https://github.com/IppClub/Dora-SSR/blob/7cfddd247b991a051cf315f2eaf98de9f38f491c/Assets/Script/Lib/Agent/Runtime/Skills.ts#L260-L312) 从工作目录的 `.agent/skills` 加载用户技能。插件在此创建目录链接（Windows 使用 junction），撤销时核对链接目标。已有目录和指向其他位置的链接会保留。不会将 Dora 原有的技能导入 Magpie。
- [Dora 文件读取接口](https://github.com/IppClub/Dora-SSR/blob/7cfddd247b991a051cf315f2eaf98de9f38f491c/Assets/Script/Lib/Agent/Tool/Workspace.ts#L337-L360) 接受 `@agent-skill/user/` 路径。插件在自己的 `generated` 目录生成路由索引副本，把其中的绝对路径转换为该格式。指令只读取 Magpie 标记内的文本，生成带 `always: true` 的 `magpie-instructions` 技能。请在资源库编辑这些内容。
- 推理强度由 Magpie 网关按模型处理。仅当 `images === true` 时，才为托管行写入 [Dora 的 visionModel](https://github.com/IppClub/Dora-SSR/blob/7cfddd247b991a051cf315f2eaf98de9f38f491c/Assets/Script/Lib/Agent/Tool/VisionBinding.ts#L27-L43)，沿用当前模型 ID、网关和密钥。

## 本地验收

在源码目录用 Bun 运行以下命令。第二条命令依赖常规安装的 Magpie，避免使用便携模式。它会在系统临时目录创建独立配置，启动本机测试网关和模拟服务商。

```sh
bun test
bun run test:magpie
npm pack --dry-run
```

1. 在独立的 Dora 测试配置中打开 **引擎配置 → Agent 配置**，等模型表初始化。
2. 打开 Magpie 的 Dora SSR 开关，给它显示两个测试模型。在 Dora 刷新后分别选择模型，核对两次请求到达的模型 ID。
3. 在 Magpie 隐藏一个模型，确认另一个模型在 Dora 保留原行号。再试全部隐藏、恢复、断开、重连及禁用。
4. 验证同名配置和手动编辑的行均保留。检查插件包中没有个人数据库、连接文件、日志或测试账号。
5. 分配一个技能和一条专用指令，分别在直发和技能路由模式下新开 Dora 任务，检查能否按指令读取技能正文。切换工作目录，再取消分配，确认两个目录均无托管链接残留。

## 版本核对

- [上游试用版](https://github.com/Eazzzzhou/magpie-agent-dora/releases/tag/v0.1.0)于 2026 年 12 月 30 日发布。上游记录的 Windows x64 测试环境为 Magpie 0.1.8055、Dora 1.10.4.5、Bun 1.4.3。演示截图使用本地模拟聊天服务。
- 同日发布插件时，[Dora v1.10.4](https://github.com/IppClub/Dora-SSR/releases/tag/v1.10.4) 已更新到修订版 6。[修订版 5 到 6 的变更](https://github.com/IppClub/Dora-SSR/compare/0952936f76f21fc17633dfe258a9b51f117d7071...9501937d8fa52d3ffe6c79bf9cc8409ac6ba5493)未涉及 `Assets/Script/Lib/Agent`、`Dev/Entry` 或 `Dev/WebServer`。修订版 6 尚未实机联调。
- 本仓库在 Windows x64 的 Dora 1.10.4.5 和 Magpie 0.1.8108 上核对了安装与模型同步。技能、指令和请求路由使用隔离配置与模拟服务验证。图片分析验证了视觉模型绑定，未向真实服务发送图片。macOS 和 Linux 尚未实机验证。

## 同步上游

维护仓库为 [AtomCraft-AI/magpie-dora-ssr](https://github.com/AtomCraft-AI/magpie-dora-ssr)。将它克隆为 `origin`，首次同步前添加原作者的仓库。

```sh
git remote add upstream https://github.com/Eazzzzhou/magpie-agent-dora.git
```

在干净的工作区执行以下命令，先检查上游新增的提交。

```sh
git switch main
git pull --ff-only origin main
git fetch upstream main
git log --oneline HEAD..upstream/main
```

有更新时，在工作分支上合并 `upstream/main`。解决冲突时保留本插件的包名、资源库接入及仓库地址。运行 `bun test` 和 `bun run test:magpie` 后再合入 `main`。

## 社区发布前

1. 确认包名、仓库地址、MIT 许可和图标使用说明。将 `package.json`、入口文件和运行时模块放在仓库根目录。
2. 检查 `package.json` 的 `magpie.agent`、`main`、图标和中英文摘要。用 `npm pack` 生成安装包，在独立目录解压，再运行 `bun scripts/acceptance.mjs <解压后的包目录>`。
3. 在独立环境中用 `magpie plugin add "github:AtomCraft-AI/magpie-dora-ssr"` 验证从源码安装。按 [Magpie 发现规则](https://usemagpie.ai/docs/zh/plugins#publish)，保留公开仓库的 `magpie-plugin` 主题，并在 npm 包中保留关键词 `magpie`。
4. 保持包名 `magpie-dora-ssr`，确保 npm 的 `repository` 和 GitHub 仓库地址一致。发布后，在另一个独立环境中运行 `magpie plugin add magpie-dora-ssr`，核对安装版本和资源库接入。等社区目录刷新后搜索 `Dora`，检查名称、图标和仓库归属。
