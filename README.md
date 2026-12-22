<p align="center">
  <strong>简体中文</strong> &nbsp;·&nbsp; <a href="./README.en.md">English</a>
</p>

<p align="center">
  <img src="./docs/tabflow-banner.svg" width="100%" alt="TabFlow · Type less. Tab more.">
</p>

<p align="center">
  <strong>回到旧会话，按 <kbd>Tab</kbd> 接着问。</strong><br>
  打开已有会话或收到新回复时，TabFlow 会在 DeepSeek Harness 的空白输入框里建议下一句。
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
    <img src="./docs/tabflow.gif" width="756" alt="助手回复后，空白输入框出现灰字。按 Tab 采纳，再补充自己的要求。">
  </picture>
  <br>
  <sub>DSH Web 实录 · 本地模拟模型 · 为方便阅读调整了动图节奏</sub>
</p>

## 安装

**TabFlow 0.2.1** 适配 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) **0.3.0-rc.4**。先在 DSH 里配置好一个可用的模型。

### 1. 准备安装包

如果已经有 `dsh-tabflow-0.2.1.tgz`，无需解压，直接[选择安装平台](#2-选择安装平台)。

从旧版升级时，用新版安装包再执行一次下方对应平台的安装命令即可。重新打开 DSH 后，确认 TabFlow → 高级设置顶部显示 **v0.2.1**。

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
& $cli plugin --profile desktop add "$HOME\Downloads\dsh-tabflow-0.2.1.tgz"
& $cli plugin --profile desktop list
```

重新打开桌面版。只有桌面版自带的 CLI 能管理 `desktop` 配置。以上步骤依据 [DSH 官方说明](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.4/apps/desktop/README.zh.md#bundled-command-runtime)，尚未在 Windows 实机验证。

**卸载**时完全退出应用，在同一 PowerShell 窗口运行 `& $cli plugin --profile desktop remove dsh-tabflow`。

</details>

<details>
<summary><strong>DSH Web</strong> · 已在 Linux 和 Chromium 上验证</summary>

停止正在运行的 DSH Web 服务，在安装包所在目录执行以下命令。

```sh
dsh plugin --profile web add ./dsh-tabflow-0.2.1.tgz
dsh web
```

**卸载**前先停止服务，再运行 `dsh plugin --profile web remove dsh-tabflow`。

</details>

### 3. 开启预测

点击模型名称左边的 **TabFlow** 图标，打开右上角的开关。打开一个助手已回复的会话，让空白输入框获得焦点。停留半秒后，TabFlow 会尝试预测下一句，无需再发一条消息。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/settings-dark.png">
    <img src="./docs/settings-light.png" width="382" alt="只有一个开关的默认面板">
  </picture>
</p>

**按 <kbd>Tab</kbd> 只会填入草稿。** 你可以修改后再发送，也可以直接开始打字，整句建议会消失。TabFlow 不会给每条回复都配一句追问。

切回同一个会话时，已有建议会直接恢复。按 <kbd>Esc</kbd> 忽略、采纳建议或自己开始输入后，切回来也不会再次提示这条回复。想再试一次，可以按 <kbd>Alt</kbd> + <kbd>/</kbd>。

> [!NOTE]
> 首次安装时总开关关闭。开启后，默认只预测下一句，使用最近两条对话消息，可能产生模型费用。默认不会向补全模型发送未提交的草稿。
>
> 从 0.2.0 升级保留原有设置。已开启自动预测时，打开旧会话也可能调用模型。从 0.1.x 升级会额外关闭「输入时续写」。选择了「仅当前草稿」的用户，需要先允许使用对话上下文，才能预测下一句。

## 快捷键

| 按键 | 作用 |
| :--- | :--- |
| <kbd>Tab</kbd> | 接受完整建议，保留在输入框 |
| <kbd>→</kbd> | 采纳下一个词或标点，保留剩余灰字 |
| <kbd>Esc</kbd> | 忽略建议或取消正在等待的补全 |
| <kbd>Alt</kbd> + <kbd>/</kbd> | 在空输入框手动预测下一句。只有开启续写时才能对草稿使用 |
| <kbd>Ctrl</kbd> + <kbd>Z</kbd> 或 <kbd>⌘</kbd> + <kbd>Z</kbd> | 用 DSH 的撤销功能恢复草稿 |

切换会话、编辑草稿或离开输入框会取消当前请求。中文输入法组词、助手运行中、选中文字、输入框有附件或命令菜单打开时会暂停预测。连续按快捷键会复用同一请求。

## 设置

主面板只保留一个开关。打开 **高级设置** 可以调整以下选项。

| 选项 | 默认行为 |
| :--- | :--- |
| 自动预测下一句 | 打开已有会话等待 500 ms，新回复结束等待 250 ms。输入框须为空并获得焦点。快速切走不发请求 |
| 输入时续写 | 默认关闭。打开会话时不会续写已有草稿。开启后，编辑草稿至至少两个字符并停顿 350 ms，才会自动请求续写。停顿可选 200、350、600 或 900 ms |
| 参考上下文 | 最近 2 条消息，可改为 4 条。选择「仅当前草稿」会停用下一句预测 |
| 补全模型 | 跟随当前会话，也可单独选择模型，不改变主聊天设置 |
| 灰字深浅与 Tab 提示 | 可预览效果。行尾空间不足时，完整建议会移到输入框上方 |

<details>
<summary><strong>查看高级设置</strong></summary>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/settings-advanced-dark.png">
    <img src="./docs/settings-advanced-light.png" width="382" alt="高级设置中的续写、模型、上下文和外观选项">
  </picture>
</p>

</details>

<details>
<summary><strong>没有出现灰字？</strong></summary>

先确认最近一轮对话已正常结束，再点击空白输入框。若你已经开始输入，需在高级设置中打开「输入时续写」。没有合适的建议、请求被取消、模型超时或返回内容像助手的回答时，TabFlow 会安静跳过。按 <kbd>Alt</kbd> + <kbd>/</kbd> 可以手动重试。

打开 **高级设置 → 补全检测** 可以查看上次结果和耗时。**测试灰字** 在空输入框显示本地示例，不调用模型。**测试模型** 只发送页面里的固定示例，不带你的对话和草稿，可能产生费用。

</details>

## 数据与费用

- TabFlow 只在本地持久保存偏好。默认通过 DSH 将当前会话最近的用户与助手消息正文交给补全模型。**只有开启输入时续写后，才会发送未提交的草稿。** 选择其他模型前，请确认它可以接收项目内容。
- 当前窗口在内存中为最近 128 个会话各保留一条建议或处理记录。缓存有效且模型和上下文设置不变时，每条回复最多自动请求一次，取消或失败也不自动重试。刷新、重启、切换模型或调整上下文后可能重新请求。
- 请求不带工具。历史不含工具结果、推理块、图片和系统消息。常见密钥格式会在本地拦截，无法覆盖所有敏感信息。DSH 与模型服务各自的数据保留规则仍然适用。
- 补全优先请求关闭思考，否则使用适配器声明的最低档。自部署服务是否执行该设置取决于适配器和网关。每次补全最多调用一次模型，取消后上游仍可能计费。

<details>
<summary>查看请求限制</summary>

| 项目 | 限制 |
| :--- | :--- |
| 输入 | 超过 1024 个 UTF-16 单元的草稿会跳过。每条历史消息最多取末尾 1200 个单元 |
| 生成预算 | 适配器声明可关闭思考时，下一句最多 128 tokens，续写 96。其他情况分别为 384 和 256。适配器默认上限更低时按较低值请求 |
| 显示 | 单行，最多 120 个 UTF-16 单元。过滤明显的助手口吻、重复内容和未完成的输出 |
| 权限与频率 | 仅限主机所有者。所有窗口合计最多 2 个并发请求，每分钟最多 30 次 |
| 超时 | 主机等待上限为 8 秒 |

</details>

## 开发

在仓库根目录安装依赖后，运行以下检查。无需模型密钥。

```sh
npm run typecheck
npm test
```

可选的浏览器测试需要 Python Playwright 和 Chromium。完成构建后运行 `python test/ghost.py`、`python test/engine.py` 和 `python test/next.py`。

TabFlow 独立实现，使用 DSH 的草稿版本检查和原生插入接口。灰字定位依赖当前版本的输入框 DOM，升级 DSH 后建议复测。

[宿主入口](https://github.com/KazeAlone/dsh-tabflow/blob/main/src/index.ts) · [客户端入口](https://github.com/KazeAlone/dsh-tabflow/blob/main/src/client/index.ts) · [补全逻辑](https://github.com/KazeAlone/dsh-tabflow/blob/main/src/client/engine.ts) · [测试](https://github.com/KazeAlone/dsh-tabflow/tree/main/test/)

---

<p align="center">
  <a href="./README.en.md">Read in English</a> &nbsp;·&nbsp; <a href="./LICENSE">MIT</a> © KazeAlone
</p>
