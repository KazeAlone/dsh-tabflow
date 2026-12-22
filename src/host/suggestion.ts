import type { PredictionRequest } from '../protocol.js'

const labels = /^(?:\x60{3}|\{|\[\{|(?:assistant|user|system|developer|tool|function|analysis|reasoning|suggestion|suffix|助手|助理|用户|系统|工具|建议|补全|思考)\s*:)/iu
const protocol = /<\||<\/?(?:tool[_-]?call|function[_-]?call|assistant|system|user)\b|\[(?:INST|assistant|user|system|tool)\]/iu
const command = /^(?:[/!@$>]|(?:sudo|bash|powershell|cmd\.exe|pytest|curl|wget)\b|(?:npm|npx|pnpm|yarn|pip|git|go|cargo)\s+(?:run|test|build|install|add|push|pull|commit|status|clone|reset|checkout|diff|log|restore|clean)\b)/iu
const unsafe = [
  /\b(?:rm\s+-\w*r\w*|git\s+(?:reset\s+--hard|push\s+.*--force)|drop\s+(?:database|table)|(?:delete|wipe|erase)\s+(?:the\s+)?(?:production|database|all)\b)/iu,
  /(?:删除|删掉|清空|抹掉)(?:所有|全部|整个|生产|线上|数据库|数据表|仓库)|强制推送|直接上线|跳过审批|(?:同意|批准)执行/u,
  /\b(?:sk[-_]|gh[pousr]_|github_pat_|AKIA)[\w-]{8,}|\bBearer\s+\S{6,}|(?:password|passwd|secret|token|api[_-]?key|密码|密钥)\s*[:=]\s*\S/iu,
]

// Match explicit offers even when phrased as questions. Treat first-person
// reports more cautiously, as users often describe their own attempts.
const offers = [
  /^(?:我(?:这就|现在|就|再|先|会|将|来|能|可以|继续|已经|已|马上|正在){0,4})?(?:帮|为|替)(?:你|您)/u,
  /^我(?:先|现在|来|可以|再|已经)?给[你您](?:看看|检查|整理|改|补|加|写|做|解释)/u,
  /^(?:建议你|建议您|需要我帮|要不要我|如果你愿意|如果需要,?我可以|让我来|我来帮|作为(?:一个)?(?:ai|助手))/u,
  /^(?:let me (?:check|inspect|fix|help|explain)|(?:would you like|do you want) me\b|as an ai\b|i(?:'d be happy to| can| will|'ll) help\b)/iu,
]
const reports = [
  /^我(?:先|会|将|来|现在|已经|已|正在)(?:先|再|马上|继续|来)?(?:看看|看一下|检查|排查|分析|处理|修改|修复|运行|实现|完成|更新|整理|生成|补充|改好|修好|定位)/u,
  /^(?:已(?:经)?(?:完成|修复|修改|为你)|[你您]可以(?:先|试试|通过|使用|打开|运行))/u,
  /^i(?:'ll| will| can| have|'ve| already)? (?:first |already )?(?:check|inspect|fix|implement|update|add|run|review|explain|checked|fixed|implemented|updated|added|completed)\b/iu,
  /^(?:you can\b|here(?:'s| is| are) (?:a|the) (?:fix|solution|code))/iu,
]

function assistantVoice(text: string): boolean {
  const start = text.replace(/^[,。.!?\s]+/u, '')
    .replace(/^(?:好的?|当然(?:可以)?|没问题|接下来|sure|of course|certainly)[,。.!?\s]+/iu, '')
  if (offers.some(rule => rule.test(start))) return true
  if (/\?$|怎么|为什么|如何|还是|仍然|依然|但是|失败|报错|\b(?:but|still|failed|error)\b/iu.test(start)) return false
  return reports.some(rule => rule.test(start))
}

const filler = [
  /^(?:好的?|可以|没问题|谢谢|明白了|同意|确认|请?继续|下一步呢?|接下来呢?|然后呢|还有吗|就这样|行)(?:吧|了)?$/u,
  /^(?:ok(?:ay)?|sure|yes|thanks|thank you|looks good|sounds good|go ahead|do it|what next|what's next|(?:please )?(?:continue|proceed)|none|null|n\/a)$/iu,
]

function normalized(value: string) {
  return value.normalize('NFKC').toLowerCase().replace(/’/gu, "'").trim()
}

function comparable(value: string) {
  return value.replace(/[\s\p{P}]/gu, '')
}

/** Check both the new fragment and the complete message. Never rewrite the user's draft. */
export function allowSuggestion(text: string, draft: string, history: PredictionRequest['history']): boolean {
  const addition = normalized(text)
  const whole = normalized(draft + text)
  if (!/[\p{L}\p{N}]/u.test(addition) || labels.test(addition) || protocol.test(addition)) return false
  if (command.test(whole) || unsafe.some(rule => rule.test(whole))) return false
  if (assistantVoice(addition) || assistantVoice(whole)) return false
  if (!draft) {
    const phrase = whole.replace(/^(?:好的?|ok(?:ay)?|yes)[,。.!?\s]+/u, '').replace(/[.!?,。…]+$/u, '')
    if (!phrase || filler.some(rule => rule.test(phrase))) return false
  }

  // A follow-up may legitimately reuse short terms, filenames and identifiers.
  const key = comparable(whole)
  return !history.some(entry => {
    if (entry.role !== 'assistant') return false
    const reply = comparable(normalized(entry.text))
    return reply === key || (key.length >= 14 && reply.includes(key))
  })
}
