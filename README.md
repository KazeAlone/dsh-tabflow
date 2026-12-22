# TabFlow

**在 DeepSeek Harness 的聊天框里，按 Tab 把灰字变成草稿。**

输入「请帮我」，TabFlow 会在光标后建议剩下的半句话。你可以接着打、逐词采纳，或一次补完。对话结束后，它还可以根据刚才的交流建议下一句。所有建议都需要你确认，采纳后仍可编辑和撤销。

![DSH 原生聊天框中的逐词采纳、整句补全和下一句建议](docs/tabflow.gif)

*录制于 DSH Web 0.3.0-rc.4，使用本地模拟模型，动图调整了停留时间。*

## 安装 0.1.0

需要 DSH 0.3.0-rc.4 和一个已配置、可用的模型。已在 Linux 的 DSH Web 和 Chromium 上验证。Windows 桌面端的安装方法依据 [DSH 官方说明](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.4/apps/desktop/README.zh.md#bundled-command-runtime)，尚未在 Windows 实机验证。

已有 `dsh-tabflow-0.1.0.tgz` 可直接安装，无需解压。也可以从本仓库构建，使用 Node.js 24.22.3+（24.x）或 26.13.1+ 和 npm。

```sh
git clone https://github.com/KazeAlone/dsh-tabflow.git
cd dsh-tabflow
npm ci
npm pack
```

### Windows 桌面端

1. 至少启动过一次 DeepSeek Harness，随后完全退出，包括托盘进程。
2. 将安装包放在下载目录。打开包含 `DeepSeek Harness.exe` 的安装目录，在该目录打开 PowerShell，使用桌面端自带的命令。若下载目录不同，请替换包路径。

```powershell
$cli = ".\resources\runtime\cli\bin\dsh.cmd"
& $cli plugin --profile desktop add "$HOME\Downloads\dsh-tabflow-0.1.0.tgz"
& $cli plugin --profile desktop list
```

3. 重新启动应用，打开工作区中的会话，点击输入框内模型名称左边的 **TabFlow** 图标，打开右上角开关。

只有桌面端自带的 CLI 可以管理 desktop 配置。卸载时完全退出应用，在同一 PowerShell 窗口运行 `& $cli plugin --profile desktop remove dsh-tabflow`。

### Web

停止当前 Web 服务，在安装包所在目录执行以下命令。

```sh
dsh plugin --profile web add ./dsh-tabflow-0.1.0.tgz
dsh web
```

打开会话，点击模型选择器左边的 **TabFlow** 图标并开启。卸载前先停止服务，再运行 `dsh plugin --profile web remove dsh-tabflow`。

## 上手

| 操作 | 效果 |
| --- | --- |
| 输入至少两个字符，在末尾停顿 | 默认 350 ms 后请求续写 |
| <kbd>Tab</kbd> | 采纳整条灰字，保留为草稿 |
| <kbd>→</kbd> | 采纳一个词，剩余部分继续显示 |
| <kbd>Esc</kbd> | 忽略建议 |
| <kbd>Alt</kbd> + <kbd>/</kbd> | 手动请求，空草稿时根据最近的回复建议下一句 |
| 继续输入 | 和建议相符的文字会直接从灰字中扣除，内容不一致时取消旧建议 |

- 中文组词、文字选区、光标不在末尾、命令或引用菜单、附件和会话运行期间，TabFlow 会让出输入框。没有可见建议时，Tab 和方向键保留原有行为。
- 位置不足时，完整建议显示在输入框上方。看不到完整建议时无法采纳。支持浅色、深色和减少动态效果偏好。
- 可单独开关续写和下一句建议。想控制调用次数，可保留总开关，关闭这两项，仅用快捷键触发。
- 默认跟随当前会话模型，也可从 DSH 模型列表中单独选择低延迟模型。设置里能看到上一次请求耗时和本次采纳的字符数。停顿时间和模型耗时分别计算。
- 在「更多设置」里可以调节灰字深浅、Tab 提示和上下文。选「仅当前草稿」会同时停用下一句建议。

## 数据和费用

**默认关闭。** 开启后，未发送的草稿和可选的最近 2 条（默认）或 4 条消息正文会经 DSH 发给所选模型，可能产生费用。选择独立模型时，请确认它可以接收当前项目的内容。TabFlow 只在本机保存偏好设置，不保存草稿、建议或密钥。DSH 和模型服务本身的数据留存取决于各自配置。

- 只提取用户和助手的文本，不提取工具输出、推理块、图片或系统消息。跳过超过 1024 个 UTF-16 单元的草稿，每条历史消息最多 1200 个单元。常见密钥格式会在本地拦截，无法覆盖所有敏感内容。
- 请求复用 DSH 的模型服务，独立于主对话，不附带工具，也不更改对话的思考设置。优先使用模型支持的 `off`，否则使用适配器列出的最低档。每次最多生成 64 tokens。
- 主机仅接受所有者的请求，最多同时处理 2 个，每分钟最多 30 个，8 秒超时。改写、失焦、切换会话时取消等待。上游服务可能仍对已经开始的推理计费。

## 验证与开发

```sh
npm run typecheck
npm test
```

以上检查无需模型密钥。另有两组可选的 Chromium 测试，需要 Python Playwright 和 Chromium。在构建后运行 `python test/ghost.py` 和 `python test/engine.py`。

代码独立实现。宿主入口在 [src/index.ts](src/index.ts)，浏览器入口在 [src/client/index.ts](src/client/index.ts)。采纳建议通过 DSH 的草稿版本检查和原生插入接口完成。灰字定位依赖当前版本的输入框 DOM，升级 DSH 后建议复测。

[MIT](LICENSE) © KazeAlone
