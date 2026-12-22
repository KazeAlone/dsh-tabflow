import { limits, type Prediction, type PredictionRequest } from '../protocol.js'
import { predict } from './model.js'
import type { ModelService, PredictionRoute } from './service.js'

const endpoint = 'tabflow/complete'
const messages = {
  invalid: '补全请求无效，请检查模型名称或草稿长度。',
  busy: '补全请求较频繁，请稍后再试。',
  timeout: '补全超时，可尝试更快的模型。',
  cancelled: '已取消补全。',
  model: '补全模型不可用，请检查 DSH 中的服务商和模型名称。',
  auth: '补全模型认证失败，请检查 DSH 登录或密钥配置。',
  'rate-limit': '补全模型限流或额度不足，请稍后再试。',
  unavailable: '补全服务暂时不可用，请检查模型连接。',
}

function failure(code: keyof typeof messages) {
  return { ok: false, error: { code: 'tabflow/' + code, message: messages[code], details: {} } }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function modelFailure(error: unknown) {
  // Never forward a provider's message, which may contain credentials or request text.
  switch (isRecord(error) ? error.code : undefined) {
    case 'NO_ADAPTER': case 'MODEL_UNSUPPORTED': case 'UNKNOWN_MODEL':
      return failure('model')
    case 'AUTH': case 'ACCOUNT_SIGN_IN_REQUIRED': case 'ACCOUNT_TOKEN_INVALID':
    case 'INVALID_CREDENTIAL': case 'MISSING_CREDENTIAL': case 'HTTP_401': case 'HTTP_403':
      return failure('auth')
    case 'ACCOUNT_QUOTA': case 'QUOTA': case 'RATE_LIMIT': case 'HTTP_429':
      return failure('rate-limit')
    case 'ABORTED': return failure('cancelled')
    case 'TIMEOUT': return failure('timeout')
    default: return failure('unavailable')
  }
}

function validId(id: unknown): id is string {
  return typeof id === 'string' && id.length > 0 && id.length <= limits.model &&
    id.trim() === id && !/[\p{Cc}\p{Cs}]/u.test(id)
}

function readInput(value: unknown): PredictionRequest | undefined {
  if (!isRecord(value)) return
  const { draft, provider, model, history } = value
  if (!validId(provider) || !validId(model)) return
  if (typeof draft !== 'string' || draft.length > limits.draft || (draft && !draft.trim())) return
  if (!Array.isArray(history) || history.length > limits.history) return
  const recent: PredictionRequest['history'] = []
  for (const item of history) {
    if (!isRecord(item) || (item.role !== 'user' && item.role !== 'assistant')) return
    if (typeof item.text !== 'string' || item.text.length > limits.text || !item.text.trim()) return
    recent.push({ role: item.role, text: item.text })
  }
  if (!draft && recent.at(-1)?.role !== 'assistant') return
  return { draft, provider, model, history: recent }
}

async function complete(llm: ModelService, input: PredictionRequest, signal: AbortSignal) {
  // The signal reaches DSH directly. Also stop waiting if a third-party adapter ignores it.
  let abort!: () => void
  const cancelled = new Promise<never>((_, reject) => {
    abort = () => reject(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
  })
  try {
    const text = await Promise.race([predict(llm, input, signal), cancelled])
    const value: Prediction = { text }
    return { ok: true, value }
  } catch (error) {
    if (signal.aborted) return failure(signal.reason?.name === 'TimeoutError' ? 'timeout' : 'cancelled')
    return modelFailure(error)
  } finally {
    signal.removeEventListener('abort', abort)
  }
}

export function predictionRoute(llm: ModelService, lifetime: AbortSignal): PredictionRoute {
  let active = 0
  const started: number[] = []
  return {
    path: '/api/' + endpoint,
    methods: ['POST'],
    requestBody: 'buffered',
    async fetch(request) {
      if (request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
        return new Response(null, { status: 415 })
      }
      // Fit even fully escaped UTF-16 in the bounded Connection envelope.
      const raw = await request.text()
      if (raw.length > 48 * 1024) return new Response(null, { status: 413 })
      let envelope: unknown
      try { envelope = JSON.parse(raw) } catch { return new Response(null, { status: 400 }) }
      if (!isRecord(envelope) || envelope.type !== 'client-request' ||
        envelope.method !== endpoint || !validId(envelope.rpcId)) {
        return new Response(null, { status: 400 })
      }
      const rpcId = envelope.rpcId
      const reply = (result: unknown) => Response.json({ type: 'server-response', rpcId, result })
      const input = readInput(envelope.payload)
      if (!input) return reply(failure('invalid'))
      const signal = AbortSignal.any([request.signal, lifetime, AbortSignal.timeout(8000)])
      if (signal.aborted) return reply(failure('cancelled'))

      // Shared across windows. Bound parallel calls and keep only timestamps for the last minute.
      const now = Date.now()
      while (started.length && started[0]! <= now - 60_000) started.shift()
      if (active >= 2 || started.length >= 30) return reply(failure('busy'))
      started.push(now)
      active++
      try {
        return reply(await complete(llm, input, signal))
      } finally {
        active--
      }
    },
  }
}
