# 开发与发布检查

## 接入方式

插件遵循 [Magpie 的 Agent 规范](https://usemagpie.ai/docs/plugins#agents)，沿用社区 [Eta](https://github.com/magpie-community/plugins/tree/main/packages/eta) 的连接开关和 [zycode](https://github.com/magpie-community/plugins/tree/main/packages/zycode) 的常驻运行模块。无需修改 Dora 源码。

| 文件 | 职责 |
| --- | --- |
| `dora.agent.js` | 在 Magpie 的 JavaScript 沙箱注册 `dora`。接收当前 Agent 可见的聊天模型，保留完整模型 ID。Dora 管理实际选择。 |
| `index.mjs` | 在 Magpie 的 Bun 插件宿主内启动单例。每 1.5 秒检查一次连接文件，正常退出前再同步一次。 |
| `runtime.mjs` | 解析本机数据路径和连接文件。拒绝非法网关与损坏的配置。若同步成功且文件内容未变，跳过数据库操作。 |
| `storage.mjs` | 用 [Bun SQLite](https://bun.com/docs/runtime/sqlite) 在同一事务内更新模型及归属记录。 |

数据库使用 Dora 桌面版的默认位置。

| 系统 | 路径 |
| --- | --- |
| Windows | `%APPDATA%\IppClub\DoraSSR\dora.db` |
| macOS | `~/Library/Application Support/IppClub/DoraSSR/dora.db` |
| Linux | `$XDG_DATA_HOME/IppClub/DoraSSR/dora.db`，未设置时从 `~/.local/share` 查找 |

Dora 首次打开 [Agent 配置](https://github.com/IppClub/Dora-SSR/blob/7cfddd247b991a051cf315f2eaf98de9f38f491c/Assets/Script/Dev/WebServer.yue#L1591-L1651) 时创建表并完成升级。插件会等待配置版本与名称版本就绪。Dora 的 HTTP 配置接口要求引擎在线，并按单行更新。直接写本机 SQLite 能同时更新模型和归属记录，也支持引擎关闭时同步。升级 Dora 后，应先复核字段和迁移逻辑。

同步时，插件按行号读取已有配置，比较整行内容的摘要。用户在 Dora 中修改配置后，插件下次同步会放弃管理该行。若表结构出现不支持的列，插件会停止写入并在宿主日志中提示检查 Dora 版本。

连接文件只接受本机 HTTP 网关。写入 Dora 的请求地址以 `/v1/chat/completions` 结尾。上下文长度未知时沿用 Dora 的 64000 默认值。模型未提供输出上限，或上限占满上下文时，按窗口的 20% 预留输出，给[历史消息压缩](https://github.com/IppClub/Dora-SSR/blob/7cfddd247b991a051cf315f2eaf98de9f38f491c/Assets/Script/Lib/Agent/Runtime/Memory.ts#L1794-L1807)留出输入空间。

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

Windows x64 实测使用 Magpie 0.1.8055、Dora 1.10.4.5 和 Bun 1.4.3。自动化验收和截图使用本地模拟聊天服务。另在 Dora 编辑器中通过 Magpie 选择 DeepSeek Flash，验证了中文对话和 `read_file` 工具调用。模型从测试文件中读出随机校验码，回复与文件内容一致。尚未在 macOS 和 Linux 上实机验证。

## 社区发布前

1. 确认包名、仓库地址、MIT 许可和图标使用说明。将 `package.json`、入口文件和运行时模块放在仓库根目录。
2. 检查 `package.json` 的 `magpie.agent`、`main`、图标和中英文摘要。用 `npm pack` 生成安装包，在独立目录解压，再运行 `bun scripts/acceptance.mjs <解压后的包目录>`。
3. 按照 [Magpie 上架说明](https://usemagpie.ai/docs/zh/plugins#publish)，需要在发现页展示时，给公开仓库添加 `magpie-plugin` 主题。在 **插件 → 发现 → 非官方插件 · GitHub** 核对作者和安装结果。仓库根目录的插件可以直接从 GitHub 安装，发布到 npm 是可选步骤。
