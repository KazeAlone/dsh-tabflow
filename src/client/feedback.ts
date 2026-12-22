import type { EmptyReason } from '../protocol.js'

/** Safe explanations only. Never display raw provider errors or rejected model text. */
export interface Feedback {
  title: string
  detail?: string
  warning?: boolean
}

const empty: Record<EmptyReason, Feedback> = {
  declined: { title: '模型本次没有给出建议', detail: '试着多写几个字，或按 Alt + / 重试。' },
  echo: { title: '模型只重复了已有内容', detail: '换个开头，或切换补全模型。' },
  filtered: { title: '返回内容不适合直接补全', detail: '模型返回了多行、过长或格式不符的内容。' },
  empty: { title: '模型未返回正文', detail: '请测试模型，检查服务是否返回可见文本。', warning: true },
  reasoning: { title: '模型只返回了思考内容', detail: '请在模型服务端关闭思考，或改用非推理模型。', warning: true },
  truncated: { title: '模型输出被截断', detail: '请检查模型的思考设置，或换用更快的非推理模型。', warning: true },
}

export function noSuggestion(reason?: EmptyReason): Feedback {
  return reason && Object.hasOwn(empty, reason) ? empty[reason] : empty.empty
}

export const displayFailure: Feedback = {
  title: '灰字未能完整显示',
  detail: '请将光标移到草稿末尾并滚动到可见位置，或在空白输入框测试灰字。',
  warning: true,
}
export const disconnected: Feedback = { title: '未能连接到 TabFlow，请检查插件状态', warning: true }
export const timeout: Feedback = { title: '补全超时，试试更快的模型', warning: true }
export const noModel: Feedback = { title: '请先在 DSH 中选择模型', warning: true }

export function modelFailure(error: { code: string; message: string }): Feedback {
  return { title: error.code.startsWith('tabflow/') ? error.message : '补全服务不可用，请检查连接和权限', warning: true }
}
