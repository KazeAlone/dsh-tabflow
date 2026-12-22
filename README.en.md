<p align="center">
  <a href="./README.md">简体中文</a> &nbsp;·&nbsp; <strong>English</strong>
</p>

<p align="center">
  <img src="./docs/tabflow-banner.svg" width="100%" alt="TabFlow · Type less. Tab more.">
</p>

<p align="center">
  <strong>Start a prompt in DeepSeek Harness. Press <kbd>Tab</kbd> to finish it.</strong><br>
  See a suggestion as you type, or get an idea for your next message after a reply.
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#shortcuts">Shortcuts</a> ·
  <a href="#settings">Settings</a> ·
  <a href="#privacy-and-costs">Privacy</a> ·
  <a href="#development">Dev</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/tabflow-en-dark.gif">
    <img src="./docs/tabflow-en.gif" width="756" alt="In DSH, the user accepts one word with Right Arrow, completes the draft with Tab and sees a follow-up suggestion after the reply.">
  </picture>
  <br>
  <sub>Recorded in DSH Web with a local mock model. Timing adjusted for readability.</sub>
</p>

## Install

**TabFlow 0.1.2** targets [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) **0.3.0-rc.4**. Set up a working model in DSH before you start.

### 1. Get the package

If you have `dsh-tabflow-0.1.2.tgz`, leave it intact and [choose your platform](#2-choose-your-platform).

To upgrade, run the same installation command with the new package. Reopen DSH and check for **v0.1.2** at the top of the TabFlow panel.

To build the package from source, use Git, npm and Node.js (24.x starting at 24.22.3, or 26.13.1 and later). The commands below create the archive in the repository root.

```sh
git clone https://github.com/KazeAlone/dsh-tabflow.git
cd dsh-tabflow
npm ci
npm pack
```

### 2. Choose your platform

<details>
<summary><strong>Windows desktop</strong> · Run the bundled CLI from PowerShell</summary>

Launch DSH Desktop once to initialize its profile, then quit completely, including the tray app. Put the package in your Downloads folder. Open PowerShell in the directory containing `DeepSeek Harness.exe` and adjust the package path if needed.

```powershell
$cli = ".\resources\runtime\cli\bin\dsh.cmd"
& $cli plugin --profile desktop add "$HOME\Downloads\dsh-tabflow-0.1.2.tgz"
& $cli plugin --profile desktop list
```

Reopen DSH Desktop. Only the CLI bundled with Desktop can manage the `desktop` profile. These steps follow the [official DSH instructions](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.4/apps/desktop/README.md#bundled-command-runtime). Windows testing is still pending.

**To uninstall**, quit Desktop completely and run `& $cli plugin --profile desktop remove dsh-tabflow` in the same PowerShell window.

</details>

<details>
<summary><strong>DSH Web</strong> · Tested on Linux with Chromium</summary>

Stop the running DSH Web server. From the directory containing the package, run the following commands.

```sh
dsh plugin --profile web add ./dsh-tabflow-0.1.2.tgz
dsh web
```

**To uninstall**, stop the server and run `dsh plugin --profile web remove dsh-tabflow`.

</details>

### 3. Enable TabFlow

Open a chat in a workspace. Click the **TabFlow** icon to the left of the model selector and turn on the switch at the top right. The settings panel is currently in Chinese.

Try typing “Review the login flow” and pause. Press <kbd>Tab</kbd> to add the gray text to your draft. **You decide when to send it.**

> [!NOTE]
> TabFlow starts disabled. Once enabled, DSH sends your unsent draft and, by default, the last two messages to the selected model. Usage charges may apply. To send only the draft, choose **更多设置** (More settings) → **参考上下文** (Context) → **仅当前草稿** (Draft only).

### No gray text?

The time in milliseconds is the duration of the last request. Read the result beside it, then open **补全检测** (Diagnostics).

1. **测试灰字** (Test display) works in an empty, editable composer. The panel closes and a local sample appears in gray. Press <kbd>Esc</kbd> to clear it. This test makes no model request.
2. **测试模型** (Test model) sends only the fixed example shown in the panel, excluding your draft and history. Usage charges may apply. A successful completion appears in color at the end of the example. If the model returns only reasoning or hits the output limit, check whether your server supports disabling reasoning or select a separate non-reasoning model.
3. Return to the composer and type “Check the login flow, especially”. With the cursor at the end, press <kbd>Alt</kbd> + <kbd>/</kbd> to request a suggestion. The model may skip some prompts.

## Shortcuts

| Key | Action |
| :--- | :--- |
| <kbd>Tab</kbd> | Accept the full suggestion and keep editing |
| <kbd>→</kbd> | Accept the next word or punctuation and keep the rest visible |
| <kbd>Esc</kbd> | Dismiss the suggestion, cancel a manual request or close its notice |
| <kbd>Alt</kbd> + <kbd>/</kbd> | Request a suggestion now. With an empty draft, suggest a follow-up based on the last reply |
| <kbd>Ctrl</kbd> + <kbd>Z</kbd> or <kbd>⌘</kbd> + <kbd>Z</kbd> | Undo the last insertion using DSH's native undo history |

**Manual requests** show a progress message above the composer after 600 ms. Pressing <kbd>Alt</kbd> + <kbd>/</kbd> again while a request is pending reuses that request. Both the main keyboard and the number pad work.

If a manual request produces no suggestion, a brief message explains why. An orange dot marks a warning from the last attempt for up to three seconds. Open TabFlow to review the last result and its duration.

**You can also keep typing.** If TabFlow suggests “and add regression tests” and you type “and add”, the preview shrinks to “regression tests”. Type something different and the suggestion disappears.

Suggestions pause during IME composition, while text is selected, when the caret leaves the end of the draft, when a command or reference menu is open, when attachments are present, or while the assistant is working. Tab and arrow keys retain their usual behavior when no suggestion is visible.

## Settings

| Goal | What to change in TabFlow |
| :--- | :--- |
| See suggestions sooner | After two characters, TabFlow waits 350 ms by default. Choose 200, 350, 600 or 900 ms under **停顿时间** |
| Use a faster model for suggestions | **补全模型** follows the chat model by default. Pick a separate model from the DSH catalog |
| Request suggestions manually | Leave TabFlow enabled, turn off **输入时续写** and **回复后建议下一句**, then use <kbd>Alt</kbd> + <kbd>/</kbd> |
| Limit context | Under **参考上下文**, choose the last 2 or 4 messages, or **仅当前草稿** for draft only. Draft-only mode disables follow-ups |
| Adjust the preview | Open **更多设置** to preview the text opacity or hide the Tab hint |

Automatic follow-ups require a newly completed reply and an empty, focused composer. The wait is at least 450 ms. The panel shows the number of characters accepted so far and how long the last request took, excluding the typing delay.

<details>
<summary><strong>View the settings panel</strong></summary>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/settings-dark.png">
    <img src="./docs/settings-light.png" width="382" alt="TabFlow settings for model selection, typing delay, message context and preview opacity">
  </picture>
</p>

Preferences apply across chats on the same DSH site in this browser. TabFlow follows the light or dark theme and respects reduced motion. When a suggestion won't fit at the end of a line, the full preview moves above the composer.

</details>

## Privacy and costs

TabFlow stores preferences locally. It does not persist drafts, suggestions or API keys. If you choose a separate model, make sure it can receive the project's content. DSH and your model provider have their own data retention settings.

- The model receives **your draft and the selected message history**. TabFlow excludes tool outputs, reasoning blocks, images and system messages. Local filters catch some common credential formats but can miss sensitive information.
- TabFlow uses the DSH model service **without tools**. It turns reasoning off when supported or uses the adapter's lowest setting. Your main chat settings stay the same.
- Editing the draft, leaving the composer or switching chats **cancels the pending request**. Your provider may still charge for work already started.

<details>
<summary>View request limits</summary>

| Item | Limit |
| :--- | :--- |
| Draft and history | Drafts over 1,024 UTF-16 code units are skipped. Each past message contributes at most its last 1,200 units |
| Output | Up to 64 tokens per request |
| Access and rate | Host owner only. Up to 2 concurrent requests and 30 per minute across all windows |
| Timeout | 8 seconds on the host |

</details>

## Development

After installing dependencies, run these checks from the repository root. No model key is required.

```sh
npm run typecheck
npm test
```

The optional browser tests require Python Playwright and Chromium. After building, run `python test/ghost.py` and `python test/engine.py`.

TabFlow is independently implemented. It uses DSH's draft revision checks and native insertion API. Preview positioning depends on the composer's DOM, so retest it after DSH upgrades.

[Host entry point](https://github.com/KazeAlone/dsh-tabflow/blob/main/src/index.ts) · [Client entry point](https://github.com/KazeAlone/dsh-tabflow/blob/main/src/client/index.ts) · [Completion logic](https://github.com/KazeAlone/dsh-tabflow/blob/main/src/client/engine.ts) · [Tests](https://github.com/KazeAlone/dsh-tabflow/tree/main/test/)

---

<p align="center">
  <a href="./README.md">切换到简体中文</a> &nbsp;·&nbsp; <a href="./LICENSE">MIT</a> © KazeAlone
</p>
