# TabFlow

**Type less. Tab more.**

TabFlow 是一个面向 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的开源输入补全插件项目。目标是在聊天框里续写你正在输入的句子，或在一轮对话结束后建议下一条消息。

> **开发初期**　当前仅包含 TypeScript 工程、宿主和客户端入口，以及按键处理规则和测试。尚未接入 DSH 输入框或模型，未发布到 npm。

## 交互设计

输入「帮我检查」后，输入框可以在光标后显示灰字「这个函数的边界条件」。按 <kbd>Tab</kbd> 后，整句进入草稿，仍可继续编辑。是否发送由你决定。

| 场景 | 预期行为 |
| --- | --- |
| 光标位于草稿末尾，有有效建议 | <kbd>Tab</kbd> 接受，<kbd>Esc</kbd> 忽略 |
| 中文输入法正在组词、菜单已展开或文字被选中 | 按键交给输入法或 DSH 处理 |
| 切换会话或草稿与预测时不同 | 忽略旧建议 |
| 没有建议 | 保留原来的键盘操作 |

## 本地开发

使用 Node.js 24.22.3+（24.x）或 26.13.1+ 和 npm。以下命令只在本地构建、检查和测试，无需模型密钥。

```sh
npm ci
npm run typecheck
npm test
```

运行 `npm run build` 将 TypeScript 编译到 `lib/`。使用 `npm pack --dry-run` 检查包内容。开发阶段设置了 `private: true` 以防误发 npm，GitHub 仓库公开可读。

## 开发路线

- [x] [补全按键规则](src/client/completion.ts)与[单元测试](test/completion.test.mjs)
- [ ] 在 DSH 0.3.x 输入框中渲染灰字，用固定建议验证光标、换行和中文输入法
- [ ] 接入可选的模型请求，支持防抖、取消旧请求和独立的补全模型
- [ ] 验证 Web 和 Windows 桌面端，再提供安装说明

宿主入口位于 [src/index.ts](src/index.ts)，客户端入口位于 [src/client/index.ts](src/client/index.ts)。当前代码不会读取真实会话、发送草稿或请求模型。

## License

[MIT](LICENSE) © KazeAlone
