<p align="center">
  <a href="./README.md">简体中文</a> &nbsp;·&nbsp; <strong>English</strong>
</p>

<p align="center">
  <img src="./docs/tabflow-banner.svg" width="100%" alt="TabFlow · Type less. Tab more.">
</p>

<p align="center">
  <strong>Pick up an earlier chat with <kbd>Tab</kbd>.</strong><br>
  TabFlow suggests your next message in the empty DeepSeek Harness composer.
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
    <img src="./docs/tabflow-en.gif" width="756" alt="The user sends a question in DSH, accepts a suggested follow-up with Tab, then edits it.">
  </picture>
  <br>
  <sub>Recorded in DSH Web with a local mock model. Timing adjusted for readability.</sub>
</p>

## Install

**TabFlow 0.2.1** targets [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) **0.3.0-rc.4**. Set up a working model in DSH before you start.

### 1. Get the package

If you have `dsh-tabflow-0.2.1.tgz`, leave it intact and [choose your platform](#2-choose-your-platform).

To upgrade, run the same installation command with the new package. Reopen DSH and check for **v0.2.1** under TabFlow → 高级设置 (Advanced settings).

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
& $cli plugin --profile desktop add "$HOME\Downloads\dsh-tabflow-0.2.1.tgz"
& $cli plugin --profile desktop list
```

Reopen DSH Desktop. Only the CLI bundled with Desktop can manage the `desktop` profile. These steps follow the [official DSH instructions](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.4/apps/desktop/README.md#bundled-command-runtime). Windows testing is still pending.

**To uninstall**, quit Desktop completely and run `& $cli plugin --profile desktop remove dsh-tabflow` in the same PowerShell window.

</details>

<details>
<summary><strong>DSH Web</strong> · Tested on Linux with Chromium</summary>

Stop the running DSH Web server. From the directory containing the package, run the following commands.

```sh
dsh plugin --profile web add ./dsh-tabflow-0.2.1.tgz
dsh web
```

**To uninstall**, stop the server and run `dsh plugin --profile web remove dsh-tabflow`.

</details>

### 3. Enable predictions

Click **TabFlow** just to the left of the model selector and turn on the switch. Open a chat that already has an assistant reply and leave the empty composer focused. After half a second, TabFlow will try to suggest a follow-up. You can also wait for a new reply in the current chat.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/settings-dark.png">
    <img src="./docs/settings-light.png" width="382" alt="The default panel with a single switch">
  </picture>
</p>

**Tab adds the suggestion to your draft.** You can edit it before you send it. Start typing your own message to dismiss the whole suggestion. Some replies need no follow-up.

Switch back to a chat to see its cached suggestion immediately. Once you press <kbd>Esc</kbd>, accept the suggestion or start typing, returning to the same reply stays quiet. Press <kbd>Alt</kbd> + <kbd>/</kbd> to request a fresh suggestion.

> [!NOTE]
> The main switch starts off. Once you turn it on, the default mode predicts follow-ups using the last two messages. Model charges may apply. Unsent drafts stay out of prediction requests by default.
>
> Upgrading from 0.2.0 keeps your settings. If automatic follow-ups are on, opening an old chat can now trigger a model call. Upgrading from 0.1.x also turns off inline completion. If you chose draft-only mode, allow conversation context in Advanced settings to use follow-ups.

## Shortcuts

| Key | Action |
| :--- | :--- |
| <kbd>Tab</kbd> | Accept the suggestion as editable text |
| <kbd>→</kbd> | Accept the next word or punctuation and keep the rest visible |
| <kbd>Esc</kbd> | Dismiss a suggestion or cancel the pending request |
| <kbd>Alt</kbd> + <kbd>/</kbd> | Request a follow-up in an empty composer. Completing a draft requires inline completion to be enabled |
| <kbd>Ctrl</kbd> + <kbd>Z</kbd> or <kbd>⌘</kbd> + <kbd>Z</kbd> | Undo the insertion using DSH's native undo history |

Changing the draft, leaving the composer or switching chats cancels a pending request. Suggestions pause during IME composition, active assistant turns, text selection, attachments and command menus. Repeating the shortcut reuses a pending request.

## Settings

The main panel has a single switch. Open **高级设置** (Advanced settings) to customize the following options. The plugin UI is in Chinese.

| Option | Behavior |
| :--- | :--- |
| 自动预测下一句 · Automatic follow-ups | TabFlow waits 500 ms when opening an existing chat or 250 ms after a new reply. The composer must be empty and focused. Switching away during the delay cancels the timer |
| 输入时续写 · Inline completion | Off by default. Opening a saved draft leaves it alone. Once enabled, it waits 350 ms after an edit to a draft of at least two characters. Choose 200, 350, 600 or 900 ms |
| 参考上下文 · Context | Defaults to the last 2 messages. Select 4 for more context or 仅当前草稿 for draft only. Draft-only mode disables follow-ups |
| 补全模型 · Prediction model | Follows the chat model by default. Choosing a separate model leaves your main chat unchanged |
| 灰字深浅 · Opacity and 显示 Tab 提示 · Key hint | Preview both settings here. Long suggestions move above the composer if space runs out |

<details>
<summary><strong>See Advanced settings</strong></summary>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/settings-advanced-dark.png">
    <img src="./docs/settings-advanced-light.png" width="382" alt="Advanced settings for inline completion, model choice, context and appearance">
  </picture>
</p>

</details>

<details>
<summary><strong>No suggestion?</strong></summary>

Check that the last turn finished successfully and click the empty composer. To complete a partial draft, enable 输入时续写. Automatic predictions stay quiet on cancellation, timeout, empty results and assistant-like replies. Press <kbd>Alt</kbd> + <kbd>/</kbd> to retry.

**高级设置 → 补全检测** (Advanced settings → Diagnostics) shows the last result and duration. **测试灰字** displays a local sample in the empty composer without calling a model. **测试模型** sends only the fixed example shown in the panel, excluding your draft and history. Usage charges may apply.

</details>

## Privacy and costs

- TabFlow stores only preferences locally. By default it sends recent user and assistant messages through DSH to the prediction model. **Only enabling inline completion allows TabFlow to send unsent drafts.** Choose a model you trust with your project.
- Each window keeps the latest suggestion or attempt for up to 128 recent chats in memory. While cached, each reply triggers at most one automatic request with the same model and context settings, even on cancellation or failure. Reloading, restarting or changing the model or context may trigger a new request.
- Requests use no tools. History excludes tool results, reasoning blocks, images and system messages. Local filters catch common credential formats but can miss sensitive content. DSH and the provider have their own retention policies.
- TabFlow requests reasoning off when available or uses the lowest advertised setting. Adapter and gateway behavior varies for self-hosted models. Each prediction makes at most one model call. A provider may charge for a canceled request.

<details>
<summary>Request limits</summary>

| Item | Limit |
| :--- | :--- |
| Input | Drafts over 1,024 UTF-16 code units are skipped. Each past message contributes at most its last 1,200 units |
| Generation budget | When the adapter advertises reasoning off, up to 128 tokens for follow-ups and 96 for inline completion. Otherwise, 384 and 256 respectively. A lower adapter default takes precedence |
| Display | One line of up to 120 UTF-16 units. Filters screen out obvious assistant replies, echoes and unfinished output |
| Access and rate | Host owner only. Up to 2 concurrent requests and 30 per minute across all windows |
| Timeout | 8 seconds on the host |

</details>

## Development

After installing dependencies, run these checks from the repository root. No model key is required.

```sh
npm run typecheck
npm test
```

The optional browser tests require Python Playwright and Chromium. After building, run `python test/ghost.py`, `python test/engine.py`, and `python test/next.py`.

TabFlow is independently implemented. It uses DSH's draft revision checks and native insertion API. Preview positioning depends on the composer's DOM, so retest it after DSH upgrades.

[Host entry point](https://github.com/KazeAlone/dsh-tabflow/blob/main/src/index.ts) · [Client entry point](https://github.com/KazeAlone/dsh-tabflow/blob/main/src/client/index.ts) · [Completion logic](https://github.com/KazeAlone/dsh-tabflow/blob/main/src/client/engine.ts) · [Tests](https://github.com/KazeAlone/dsh-tabflow/tree/main/test/)

---

<p align="center">
  <a href="./README.md">切换到简体中文</a> &nbsp;·&nbsp; <a href="./LICENSE">MIT</a> © KazeAlone
</p>
