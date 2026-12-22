<p align="center">
  <strong>简体中文</strong> &nbsp;·&nbsp; <a href="./README.en.md">English</a>
</p>

<p align="center">
  <img src="./docs/tabflow-banner.svg" width="100%" alt="TabFlow · Type less. Tab more.">
</p>

<p align="center">
  <strong>在 DeepSeek Harness 里，打个开头，按 <kbd>Tab</kbd> 补完。</strong><br>
  输入时，灰字跟在光标后。收到回复后，TabFlow 还会建议下一句。
</p>

<p align="center">
  <a href="#安装">安装</a> &nbsp;·&nbsp;
  <a href="#快捷键">快捷键</a> &nbsp;·&nbsp;
  <a href="#设置">设置</a> &nbsp;·&nbsp;
  <a href="#数据与费用">数据与费用</a> &nbsp;·&nbsp;
  <a href="#开发">开发</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/tabflow-dark.gif">
    <img src="./docs/tabflow.gif" width="756" alt="在 DSH 输入「请帮我」，按右方向键采纳「检查」，再按 Tab 补完。收到回复后，空白输入框中出现下一句建议。">
  </picture>
  <br>
  <sub>DSH Web 实录 · 本地模拟模型 · 为方便阅读调整了动图节奏</sub>
</p>

## 安装

**TabFlow 0.1.2** 适配 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) **0.3.0-rc.4**。先在 DSH 里配置好一个可用的模型。

### 1. 准备安装包

如果已经有 `dsh-tabflow-0.1.2.tgz`，无需解压，直接[选择安装平台](#2-选择安装平台)。

从旧版升级时，用新版安装包再执行一次下方对应平台的安装命令即可。重新打开 DSH 后，确认 TabFlow 面板顶部显示 **v0.1.2**。

从源码构建需要 Git、npm 和 Node.js（24.x 需 24.22.3 以上，或使用 26.13.1 及以上版本）。运行以下命令后，安装包会出现在仓库根目录。

```sh
git clone https://github.com/KazeAlone/dsh-tabflow.git
cd dsh-tabflow
npm ci
npm pack
```

### 2. 选择安装平台

<details>
<summary><strong>Windows 桌面端</strong> · 在 PowerShell 中运行桌面版自带的 CLI</summary>

首次使用时，先启动一次桌面版，再完全退出，包括托盘进程。把安装包放在下载目录，然后在包含 `DeepSeek Harness.exe` 的目录打开 PowerShell。若安装包在其他位置，请替换下面的路径。

```powershell
$cli = ".\resources\runtime\cli\bin\dsh.cmd"
& $cli plugin --profile desktop add "$HOME\Downloads\dsh-tabflow-0.1.2.tgz"
& $cli plugin --profile desktop list
```

重新打开桌面版。只有桌面版自带的 CLI 能管理 `desktop` 配置。以上步骤依据 [DSH 官方说明](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.4/apps/desktop/README.zh.md#bundled-command-runtime)，尚未在 Windows 实机验证。

**卸载**时完全退出应用，在同一 PowerShell 窗口运行 `& $cli plugin --profile desktop remove dsh-tabflow`。

</details>

<details>
<summary><strong>DSH Web</strong> · 已在 Linux 和 Chromium 上验证</summary>

停止正在运行的 DSH Web 服务，在安装包所在目录执行以下命令。

```sh
dsh plugin --profile web add ./dsh-tabflow-0.1.2.tgz
dsh web
```

**卸载**前先停止服务，再运行 `dsh plugin --profile web remove dsh-tabflow`。

</details>

### 3. 开启补全

在工作区会话中，点击输入框里模型名称左边的 **TabFlow** 图标，打开面板右上角的开关。

试着输入「请帮我」，停顿一下。看到灰字后按 <kbd>Tab</kbd>，建议会写入草稿，**不会自动发送**。

> [!NOTE]
> 首次安装时补全处于关闭状态。开启后，DSH 默认会将未发送的草稿和最近两条消息发给所选模型，可能产生费用。若只想发送草稿，在「更多设置」→「参考上下文」中选「仅当前草稿」。

### 没有看到灰字？

面板里的毫秒数是上一次请求的耗时。先看旁边的结果说明，再展开 **补全检测**。

1. **测试灰字**。在空白、可编辑的聊天框里测试。面板会收起，输入框里应出现「这是一条本地补全测试。」这行灰字。按 <kbd>Esc</kbd> 清除。此操作不请求模型。
2. **测试模型**。只向补全模型发送面板里的固定示例，不带草稿和历史，可能产生费用。成功时，示例末尾会出现彩色续写。若只返回思考内容或输出被截断，检查自部署服务是否支持关闭思考，或单独选择非推理模型。
3. 回到输入框，输入「帮我检查登录流程，尤其是」，确认输入法已上屏，光标在末尾。按 <kbd>Alt</kbd> + <kbd>/</kbd> 手动请求。模型可能对某个开头不给建议。

## 快捷键

| 按键 | 输入框里的变化 |
| :--- | :--- |
| <kbd>Tab</kbd> | 采纳整条建议，仍可编辑 |
| <kbd>→</kbd> | 采纳下一个词或标点，保留后面的灰字 |
| <kbd>Esc</kbd> | 忽略建议、取消本次手动补全或收起提示 |
| <kbd>Alt</kbd> + <kbd>/</kbd> | 立即请求建议。草稿为空时，根据最近的回复建议下一句 |
| <kbd>Ctrl</kbd> + <kbd>Z</kbd> 或 <kbd>⌘</kbd> + <kbd>Z</kbd> | 通过 DSH 原生撤销功能撤回刚才的补全 |

**手动补全时**，等待超过 600 ms 会在输入框上方显示「正在补全」。请求完成前，连续按 <kbd>Alt</kbd> + <kbd>/</kbd> 会沿用同一次请求。主键盘和数字键盘的 <kbd>/</kbd> 都可用。

没出现灰字时，输入框上方会短暂显示原因。橘点表示上一次补全遇到了问题，最长显示 3 秒。点开 TabFlow 面板仍可查看上次结果和耗时。

**也可以继续打字。** 如果建议是「检查登录流程」，你自己输入「检查」后，灰字就只剩「登录流程」。输入不同的内容时，旧建议会消失。

中文输入法组词、选中文字、光标离开末尾、打开命令或引用菜单、添加附件或助手正在回复时，TabFlow 会暂停。没有可见建议时，Tab 和方向键保留原有功能。

## 设置

| 想要的体验 | 在 TabFlow 面板中调整 |
| :--- | :--- |
| 更快看到灰字 | 输入至少两个字符后，默认停顿 350 ms 再请求。可选 200、350、600 或 900 ms |
| 补全和对话使用不同模型 | 「补全模型」默认跟随当前会话，也可单独选择响应更快的模型 |
| 只在需要时调用 | 保留总开关，关闭「输入时续写」和「回复后建议下一句」，用 <kbd>Alt</kbd> + <kbd>/</kbd> 触发 |
| 控制模型能看到的内容 | 「参考上下文」可选最近 2 条、4 条消息或「仅当前草稿」。仅用草稿时停用下一句建议 |
| 减少视觉干扰 | 在「更多设置」里预览灰字深浅，或隐藏 Tab 键提示 |

下一句建议只在新回复完成、输入框为空且获得焦点时自动请求，至少等待 450 ms。面板显示上一次请求耗时和本次累计采纳的字符数，耗时不含输入停顿。

<details>
<summary><strong>查看设置面板</strong></summary>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/settings-dark.png">
    <img src="./docs/settings-light.png" width="382" alt="TabFlow 的模型选择、停顿时间、上下文和灰字预览">
  </picture>
</p>

设置会在同一浏览器、同一 DSH 站点的会话之间共享。面板跟随浅色和深色主题，灰字动效遵循系统的减少动态效果偏好。行尾空间不足时，完整建议会移到输入框上方。

</details>

## 数据与费用

TabFlow 在本机只保存偏好设置，不保存草稿、建议或密钥。选择独立补全模型时，请确认该模型可以接收当前项目的内容。DSH 和模型服务各自的数据保留规则仍然适用。

- **发送内容**仅包括当前草稿和所选范围内的用户、助手消息正文。工具输出、推理块、图片和系统消息均排除在外。常见密钥格式会在本地拦截，无法识别所有敏感信息。
- **调用方式**沿用 DSH 模型服务，补全请求不带工具。优先关闭思考，否则使用适配器列出的最低档，不改变主对话的设置。
- 修改草稿、离开输入框或切换会话时，TabFlow 会**取消当前请求**。上游服务可能仍对已开始的推理收费。

<details>
<summary>查看请求限制</summary>

| 项目 | 限制 |
| :--- | :--- |
| 草稿与历史消息 | 超过 1024 个 UTF-16 单元的草稿会跳过。每条历史消息最多取末尾 1200 个单元 |
| 输出 | 每次最多 64 tokens |
| 权限与频率 | 仅限主机所有者。所有窗口合计最多 2 个并发请求，每分钟最多 30 次 |
| 超时 | 主机等待上限为 8 秒 |

</details>

## 开发

在仓库根目录安装依赖后，运行以下检查。无需模型密钥。

```sh
npm run typecheck
npm test
```

可选的浏览器测试需要 Python Playwright 和 Chromium。完成构建后运行 `python test/ghost.py` 和 `python test/engine.py`。

TabFlow 独立实现，使用 DSH 的草稿版本检查和原生插入接口。灰字定位依赖当前版本的输入框 DOM，升级 DSH 后建议复测。

[宿主入口](https://github.com/KazeAlone/dsh-tabflow/blob/main/src/index.ts) · [客户端入口](https://github.com/KazeAlone/dsh-tabflow/blob/main/src/client/index.ts) · [补全逻辑](https://github.com/KazeAlone/dsh-tabflow/blob/main/src/client/engine.ts) · [测试](https://github.com/KazeAlone/dsh-tabflow/tree/main/test/)

---

<p align="center">
  <a href="./README.en.md">Read in English</a> &nbsp;·&nbsp; <a href="./LICENSE">MIT</a> © KazeAlone
</p>
