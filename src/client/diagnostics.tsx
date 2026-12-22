import { useEffect, useRef, useState } from 'react'
import type { Predict } from './engine.js'
import { disconnected, modelFailure, noSuggestion, timeout, type Feedback } from './feedback.js'
import type { Model } from './settings.js'

const sample = '请写一个 Python 函数，判断一个数是否为'
const example = [
  { role: 'user' as const, text: '检查登录流程，看看还缺哪些测试。' },
  { role: 'assistant' as const, text: '登录超时和凭证过期还没有测试覆盖。' },
]
interface Props {
  inlineSample: boolean
  model: Model | null
  predict: Predict
  canTestDisplay: boolean
  testDisplay(): void
}

/** One opt-in check using the same prediction mode and a fixed public example. */
export function Diagnostics({ model, predict, canTestDisplay, testDisplay, inlineSample }: Props) {
  const active = useRef<AbortController | null>(null)
  const [result, setResult] = useState<{ feedback: Feedback; suffix?: string; latency?: number }>()
  const [busy, setBusy] = useState(false)
  useEffect(() => () => {
    active.current?.abort()
    active.current = null
  }, [])

  async function checkModel() {
    if (active.current || !model) return
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    setResult(undefined)
    const start = performance.now()
    const deadline = setTimeout(() => {
      if (active.current !== controller) return
      controller.abort()
      active.current = null
      setBusy(false)
      setResult({ feedback: timeout })
    }, 9000)
    try {
      const response = await predict({
        provider: model.provider, model: model.model,
        draft: inlineSample ? sample : '', history: inlineSample ? [] : example,
      }, controller.signal)
      if (controller.signal.aborted) return
      const latency = Math.round(performance.now() - start)
      if (!response.ok) {
        setResult({ feedback: modelFailure(response.error) })
      } else if (response.value.text?.trim()) {
        setResult({ feedback: { title: '模型已返回补全' }, suffix: response.value.text, latency })
      } else {
        setResult({ feedback: noSuggestion(response.value.reason), latency })
      }
    } catch {
      if (!controller.signal.aborted) setResult({ feedback: disconnected })
    } finally {
      clearTimeout(deadline)
      if (active.current === controller) {
        active.current = null
        setBusy(false)
      }
    }
  }

  return <div className="tf-checks">
    <div className="tf-row">
      <strong>输入框</strong>
      <button type="button" disabled={!canTestDisplay || busy} onClick={testDisplay}>测试灰字</button>
    </div>
    <div className="tf-note">{canTestDisplay ? '在输入框显示本地示例，不请求模型。按 Esc 清除。' : '请在空白、可编辑的输入框里测试灰字。'}</div>
    <div className="tf-row">
      <strong title={model?.provider}>{model?.model || '未选择模型'}</strong>
      <button type="button" disabled={!model || busy} onClick={checkModel}>{busy ? '测试中…' : '测试模型'}</button>
    </div>
    <div className="tf-note">仅发送下方示例，不含你的对话和草稿，可能产生费用。</div>
    <div className="tf-sample">{inlineSample ? sample : <>
      <div>你 · {example[0]!.text}</div>
      <div>助手 · {example[1]!.text}</div>
    </>}<span>{result?.suffix}</span></div>
    {result && <div role="status" className="tf-info">
      <span>{result.feedback.title}{result.feedback.detail && '。' + result.feedback.detail}</span>
      {result.latency != null && <span>{result.latency} ms</span>}
    </div>}
  </div>
}
