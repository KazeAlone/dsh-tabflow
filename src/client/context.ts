import { limits, type PredictionRequest } from '../protocol.js'

export interface Entry {
  type: string
  event: {
    type: string
    seq: number
    data: {
      inherited?: true
      source?: { kind?: string }
      reason?: { kind?: string }
      content?: unknown
      message?: { content?: unknown }
    }
  }
}

// Best-effort local protection, never a substitute for choosing a trusted model.
const secret = /(?:-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:sk[-_]|gh[pousr]_|github_pat_|AKIA)[\w-]{8,}|\bBearer\s+\S{6,}|(?:password|passwd|secret|(?:access[_-]?)?token|api[_-]?key|密码|密钥)["']?\s*[:=：]\s*\S|:\/\/[^\s/:]+:[^\s/@]+@)/i

export function canPredict(draft: string): boolean {
  return draft.length <= limits.draft && !secret.test(draft)
    && !/^\s*[/@]/.test(draft) && !/(?:^|\s)@\S*$/.test(draft)
    && !draft.includes('\u0000')
}

function plainText(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content.filter(block => block?.type === 'text' && typeof block.text === 'string')
    .map(block => block.text).join('\n')
}

/** Take only durable natural-language messages. Never include tools, reasoning, images or system events. */
export function recent(entries: readonly Entry[], count: number) {
  const history: PredictionRequest['history'] = []
  let latest: number | undefined
  let completed = false
  let ended = false
  // Avoid traversing huge transcripts full of tools or stream fragments.
  for (let i = entries.length - 1; i >= Math.max(0, entries.length - 128) && history.length < count; i--) {
    const item = entries[i]
    if (item?.type !== 'event') continue
    const { type, seq, data } = item.event
    // DSH appends {} when resuming an old chat. Only a fork's inherited
    // marker separates this session from another session's messages.
    if (type === 'session/end-seed' && data.inherited) break
    // Do not borrow an older answer for an unfinished or textless turn.
    if (type === 'turn/start' || type === 'turn/end') {
      if (latest === undefined) completed = !ended && type === 'turn/end' && data.reason?.kind === 'completed'
      ended = true
    }
    const assistant = type === 'assistant/message'
    if (!assistant && !(type === 'user/message' && data.source?.kind === 'user')) continue
    // One turn can contain several progress messages between tool calls.
    // Keep its final response and reserve space for the user's own words.
    if (assistant && history[0]?.role === 'assistant') continue
    const raw = plainText(assistant ? data.message?.content : data.content).trim()
    if (!raw) continue
    if (secret.test(raw)) break
    latest ??= seq
    const text = raw.slice(-limits.text).replace(/^[\uDC00-\uDFFF]/u, '')
    history.unshift({ role: assistant ? 'assistant' : 'user', text })
  }
  return { history, latest, completed }
}

/** Use the durable answer sequence, independent of later resume or title events. */
export function replySequence({ completed, latest, history }: ReturnType<typeof recent>) {
  if (completed && history.at(-1)?.role === 'assistant' && history.some(item => item.role === 'user')) return latest
}
