# Dora SSR for Magpie

在 Magpie 的 **Agent** 页接入多萝珍奇。勾选要给 Dora 使用的模型或路由组，回到 Dora 网页编辑器，在同一段对话中切换模型。无需在 Dora 里逐个填写服务商地址和密钥。

Use the **Dora SSR** switch on Magpie’s **Agents** page to share models and routing groups with Dora. Pick a model for the next message in Dora’s own chat panel. This community plugin runs on the same computer as the desktop engine.

![Magpie 的 Dora SSR 接入开关和可见模型列表](docs/magpie-agent.png)

## 安装与连接

需要本机的 [Magpie](https://usemagpie.ai/) 和 [Dora SSR 桌面版](https://github.com/IppClub/Dora-SSR/releases)。实测环境为 Windows x64、Magpie 0.1.8055、Dora SSR 1.10.4.5。请先在 Magpie 中配置好可用的聊天模型。

1. 启动 Dora，在 [本机网页编辑器](http://127.0.0.1:8866/) 打开 **引擎配置 → Agent 配置 → 大模型 API** 一次。Dora 会初始化自己的模型表。
2. 选择一种方式安装插件。

   从 GitHub 安装 v0.1.0 试用版，执行以下命令。

   ```sh
   magpie plugin add "github:Eazzzzhou/magpie-agent-dora#v0.1.0"
   ```

   也可以[下载试用 ZIP](https://github.com/Eazzzzhou/magpie-agent-dora/releases/download/v0.1.0/magpie-agent-dora-0.1.0.zip)。解压后进入含有 `package.json` 的目录，执行以下命令。Magpie 从该目录加载插件，安装后请保留目录。

   ```sh
   magpie plugin add .
   ```

3. 打开 Magpie 桌面端，在 **Agent → 本机** 搜索 **Dora SSR**。首次未显示时，点击搜索框旁的 **重新检测本机的 Agent**。
4. 打开 **将 Dora SSR 接入 magpie**，在旁边的模型列表勾选要显示的模型。Dora 支持聊天和工具调用，建议选择支持工具调用的模型。
5. 等待几秒，刷新 Dora 网页编辑器。打开项目，在输入框右下角的 **下一轮使用的模型配置** 中选择 `Magpie · 服务商/模型`。修改可见列表后，刷新页面可重新读取配置。

![在 Dora 中切换两个本地测试模型后的对话](docs/dora-models.png)

截图中的 `fixture/cedar` 和 `fixture/maple` 是本地测试模型。实际列表由 Magpie 决定。

## 命令行操作

保持 Magpie 桌面端或 `magpie serve` 运行。也可用命令行控制接入开关。

| 操作 | 命令 |
| --- | --- |
| 查看插件和接入状态 | `magpie plugin list` 和 `magpie dora` |
| 连接 | `magpie dora provider magpie` |
| 断开 | `magpie dora disconnect` |

断开或卸载前，先在运行中的 Magpie 里关掉 Dora 的接入开关。刷新 Dora，确认未手改的插件配置已消失，再移除插件。若进程异常退出，重新启动 Magpie 并让插件运行一次，再检查配置。

## 数据与限制

- 仅连接同机 HTTP 回环网关。模型请求通过 Magpie 转发给你选择的服务商。插件不接收服务商的原始密钥。
- Magpie 把本地网关地址、网关访问密钥和可见模型写入 `~/.config/magpie-dora/connection.json`。Dora 需要在本机数据库中保存网关密钥。请保护这两个文件，不要分享数据库、连接文件或包含密钥的截图。
- 插件在 Dora 的 `LLMConfig` 表为每个模型新建一行，另用 `MagpieDoraV1` 表记录行号和内容摘要。同名用户配置始终优先。移除可见模型或断开时，仅清理内容未变的托管行。断开后空的记录表会保留。
- **在 Dora 里手动编辑托管行会让该行脱离管理**，其中的网关密钥可能继续保留。建议在 Magpie 里调整可见模型。需要保留自定义参数时，请另建一份配置，使用独立名称。
- 第一次没有模型时，请确认 Magpie 已启动、Dora 已初始化大模型配置、可见列表非空，并检查是否有同名配置。数据库忙时，插件会在下次轮询重试。
- 目标是桌面版 Dora 的内置 Agent。在线 Studio、手机与跨设备网关暂不支持。macOS 和 Linux 的路径有测试覆盖，尚未在这两个系统实机联调。

## 开发与许可

使用 Bun 运行 `bun test`。安装 Magpie 后，`bun run test:magpie` 会在临时目录创建独立配置、测试数据库和本地模型服务，验证安装、请求路由和断开恢复。详见[开发与发布检查](docs/development.md)。

本插件为独立社区项目，采用 [MIT 许可](LICENSE)。Dora 图标来自 [Dora SSR](https://github.com/IppClub/Dora-SSR/blob/7cfddd247b991a051cf315f2eaf98de9f38f491c/Docs/static/img/site/logo.svg)，许可见 [LICENSE-Dora.txt](LICENSE-Dora.txt)。
