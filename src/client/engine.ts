import type { PredictionRequest, Prediction } from '../protocol.js'
import { decideCompletion, type Suggestion } from './completion.js'
import { canPredict, recent, type Entry } from './context.js'
import { createGhost } from './ghost.js'
import type { Model, Settings } from './settings.js'

export interface Span { start: number; end: number; draftRev: number }
export interface Actions {
  captureInsertion(): Span
  insertText(text: string, span: Span): boolean
}
export type Result = { ok: true; value: Prediction } | { ok: false; error: { code: string; message: string } }
export type Predict = (request: PredictionRequest, signal: AbortSignal) => Promise<Result>
export interface Status { loading?: boolean; hint?: string; accepted?: number; latency?: number }
export interface State {
  draft: string
  revision: number
  blocked: boolean
  running: boolean
  menu: boolean
  model: Model | null
  options: Settings
  events(): readonly Entry[]
}

function atEnd(editor: HTMLElement, draft: string, span: Span): boolean {
  const selection = editor.ownerDocument.getSelection()
  if (!selection?.isCollapsed || !editor.contains(selection.focusNode) ||
      span.start !== draft.length || span.end !== draft.length) return false
  // A native selection change can precede the next Lexical update.
  const tail = selection.getRangeAt(0).cloneRange()
  tail.setEnd(editor, editor.childNodes.length)
  return tail.toString() === ''
}

/** All timers, drafts and key listeners belong to this one mounted session. */
export function attach(
  editor: HTMLElement, sessionId: string, actions: Actions, read: () => State,
  predict: Predict, report: (status: Status) => void,
) {
  const doc = editor.ownerDocument
  const ghost = createGhost(editor)
  const listeners = new AbortController()
  const { signal } = listeners
  let timer: ReturnType<typeof setTimeout> | undefined
  let flight: AbortController | undefined
  let active: (Suggestion & { revision: number }) | undefined
  let composing = false
  let previous = read()
  let pendingNext = previous.running
  let beforeTurn: number | undefined
  let suppressed: number | undefined
  let acceptedDraft: string | undefined
  let undo: { from: string; to: string } | undefined
  let frame = 0

  function clear() {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    clearTimeout(timer)
    timer = undefined
    if (flight) {
      flight.abort()
      flight = undefined
      report({ loading: false })
    }
    active = undefined
    ghost.hide()
  }

  function eligible(state: State, span: Span) {
    return !signal.aborted && state.options.enabled && !state.blocked && !state.menu && !composing
      && !state.running && state.revision === span.draftRev && !doc.hidden && doc.activeElement === editor
      && !editor.matches('[aria-disabled=true],[aria-haspopup],[data-composer-composing],[data-composer-chip-selected]')
      && !editor.style.getPropertyValue('--dsh-composer-hint')
      && editor.isContentEditable && atEnd(editor, state.draft, span)
      && canPredict(state.draft)
  }

  function show(state: State, suffix: string) {
    active = { sessionId, prefix: state.draft, suffix, revision: state.revision }
    ghost.show(suffix, state.options)
  }

  async function request(manual: boolean) {
    timer = undefined
    const state = read()
    const { draft, model, options } = state
    if (!eligible(state, actions.captureInsertion())) return
    if (!model) return report({ hint: '请先在 DSH 中选择模型' })
    const { history, latest, completed } = options.context
      ? recent(state.events(), options.context)
      : { history: [], latest: undefined, completed: false }
    if (!draft) pendingNext = false
    if (!draft && !manual && (!completed || latest === undefined || latest <= (beforeTurn ?? -1))) return
    if (!draft && history.at(-1)?.role !== 'assistant') {
      if (manual) report({ hint: '下一句需要最近的对话内容' })
      return
    }
    // A selection or focus change alone should never pay twice for the same draft.
    suppressed = state.revision
    const controller = new AbortController()
    flight = controller
    const started = performance.now()
    const timeout = setTimeout(() => {
      if (flight !== controller) return
      clear()
      report({ hint: '响应超时，试试更快的补全模型' })
    }, 9000)
    report({ loading: true, hint: '' })
    try {
      const result = await predict({ ...model, draft, history }, controller.signal)
      if (controller.signal.aborted || state.revision !== read().revision || !eligible(read(), actions.captureInsertion())) return
      if (!result.ok) {
        report({ hint: result.error.code.startsWith('tabflow/') ? result.error.message : '补全服务不可用，请检查连接和权限' })
        return
      }
      report({ latency: Math.round(performance.now() - started) })
      if (result.value.text) show(state, result.value.text)
      else if (manual) report({ hint: '暂时没有合适的建议' })
    } catch {
      if (!controller.signal.aborted) report({ hint: '未能连接到 TabFlow，请检查插件状态' })
    } finally {
      clearTimeout(timeout)
      if (flight === controller) {
        flight = undefined
        report({ loading: false })
      }
    }
  }

  function schedule(manual = false) {
    const state = read()
    const { draft, options } = state
    if (!eligible(state, actions.captureInsertion())) return
    if (!manual) {
      if (active || flight || timer || suppressed === state.revision) return
      if (draft ? !options.inline || draft.trim().length < 2 : !options.next || !options.context || !pendingNext) return
    }
    if (draft && !draft.trim()) return
    if (manual) {
      clear()
      void request(true)
    } else {
      timer = setTimeout(() => void request(false), draft ? options.delay : Math.max(options.delay, 450))
    }
  }

  function afterSelection() {
    if (signal.aborted || frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      if (!eligible(read(), actions.captureInsertion())) clear()
      else schedule()
    })
  }

  function update() {
    const state = read()
    const old = previous
    previous = state
    if (state.running && !old.running) {
      pendingNext = true
      beforeTurn = state.options.context && state.options.next
        ? state.events().findLast(entry => entry.type === 'event')?.event.seq
        : undefined
    }
    if ((old.running && !state.running) || state.model?.model !== old.model?.model ||
        state.model?.provider !== old.model?.provider) suppressed = undefined
    if (state.draft && !state.running) pendingNext = false
    const stable = state.model?.model === old.model?.model && state.model?.provider === old.model?.provider
      && state.options === old.options && !state.blocked && !state.running && !state.menu
    if (stable && state.revision === old.revision && !old.running && !old.blocked && !old.menu) return

    const candidate = stable && active && state.draft.length > active.prefix.length
      ? active.prefix + active.suffix : undefined
    clear()
    if (!stable && (state.blocked || state.running || state.menu)) return
    // An undo is an explicit return to the user's text. Don't immediately
    // buy and display the same suggestion again.
    if (state.draft === acceptedDraft || (old.draft === undo?.from && state.draft === undo.to)) {
      suppressed = state.revision
    }
    if (state.draft !== undo?.from) undo = undefined
    acceptedDraft = undefined
    if (candidate?.startsWith(state.draft) && !composing && doc.activeElement === editor && canPredict(state.draft)) {
      const rest = candidate.slice(state.draft.length)
      if (rest.trim()) show(state, rest)
      else suppressed = state.revision
    }
    afterSelection()
  }

  function onKey(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || composing) return
    if (!['Tab', 'Escape', 'ArrowRight'].includes(event.key) && event.code !== 'Slash') return
    const state = read()
    const span = actions.captureInsertion()
    if (!eligible(state, span)) return
    if (event.altKey && !event.shiftKey && !event.ctrlKey && !event.metaKey && event.code === 'Slash') {
      if (!event.repeat) schedule(true)
    } else if (event.key === 'Escape' && !event.altKey && !event.shiftKey && !event.ctrlKey && !event.metaKey && (timer || flight)) {
      suppressed = state.revision
      clear()
      return // Nothing visible. Leave DSH's own Escape handling available.
    } else {
      if (!active || active.revision !== state.revision || !ghost.visible) return
      const decision = decideCompletion(event, {
        sessionId, draft: state.draft, selectionStart: span.start, selectionEnd: span.end, composing, menuOpen: state.menu,
      }, active)
      if (decision.action === 'pass') return
      if (decision.action === 'dismiss') {
        suppressed = state.revision
        clear()
      } else {
        const added = decision.draft.slice(state.draft.length)
        acceptedDraft = decision.draft === active.prefix + active.suffix ? decision.draft : undefined
        undo = { from: decision.draft, to: state.draft }
        if (!actions.insertText(added, span)) {
          acceptedDraft = undefined
          undo = undefined
          clear()
          return
        }
        report({ accepted: Array.from(added).length })
      }
    }
    event.preventDefault()
    event.stopImmediatePropagation()
  }

  editor.addEventListener('keydown', onKey, { capture: true, signal })
  editor.addEventListener('compositionstart', () => { composing = true; clear() }, { signal })
  editor.addEventListener('compositionend', () => { composing = false; afterSelection() }, { signal })
  editor.addEventListener('focus', afterSelection, { signal })
  editor.addEventListener('blur', clear, { signal })
  doc.addEventListener('selectionchange', () => {
    if (doc.activeElement === editor) afterSelection()
  }, { signal })
  doc.addEventListener('visibilitychange', () => doc.hidden ? clear() : afterSelection(), { signal })
  afterSelection()
  return { update, destroy() { listeners.abort(); clear(); ghost.destroy() } }
}
