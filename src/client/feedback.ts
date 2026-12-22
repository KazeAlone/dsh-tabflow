import type { EmptyReason } from '../protocol.js'

/** Safe explanations only. Never display raw provider errors or rejected model text. */
export interface Feedback {
  title: string
  detail?: string
  warning?: boolean
}

const empty: Record<EmptyReason, Feedback> = {
  declined: { title: '模型本次没有给出建议', detail: '并非每次回复都需要追问。' },
  echo: { title: '模型只重复了已有内容', detail: '已跳过重复的建议。' },
  filtered: { title: '返回内容不适合直接补全', detail: '可能是助手口吻、多行文本或过长的内容。' },
  empty: { title: '模型未返回正文', detail: '请测试模型，检查服务是否返回可见文本。', warning: true },
  reasoning: { title: '未能提取思考之外的正文', detail: '若反复出现，请检查模型服务是否支持关闭思考。', warning: true },
  truncated: { title: '模型输出被截断', detail: '已达到本次生成上限，跳过未完成的建议。', warning: true },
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
