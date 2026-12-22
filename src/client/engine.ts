import type { PredictionRequest, Prediction } from '../protocol.js'
import { decideCompletion, type Suggestion } from './completion.js'
import { canPredict, recent, type Entry } from './context.js'
import { createGhost } from './ghost.js'
import { disconnected, displayFailure, modelFailure, noModel, noSuggestion, timeout, type Feedback } from './feedback.js'
import type { Model, Settings } from './settings.js'

export interface Span { start: number; end: number; draftRev: number }
export interface Actions {
  captureInsertion(): Span
  insertText(text: string, span: Span): boolean
}
export type Result = { ok: true; value: Prediction } | { ok: false; error: { code: string; message: string } }
export type Predict = (request: PredictionRequest, signal: AbortSignal) => Promise<Result>
export interface Status {
  loading?: boolean
  feedback?: Feedback
  notice?: 'manual' | 'auto'
  accepted?: number
  latency?: number
}
type Preview = Suggestion & { revision: number; local: boolean }
export interface State {
  draft: string
  revision: number
  blocked: boolean
  panelOpen?: boolean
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
  let flight: { controller: AbortController; manual: boolean } | undefined
  let transient: { timer: ReturnType<typeof setTimeout>; manual: boolean } | undefined
  let active: Preview | undefined
  let parked: Preview | undefined
  let expiry: ReturnType<typeof setTimeout> | undefined
  let composing = false
  let previous = read()
  let pendingNext = previous.running
  let beforeTurn: number | undefined
  let suppressed: number | undefined
  let acceptedDraft: string | undefined
  let undo: { from: string; to: string } | undefined
  let frame = 0

  function forget() {
    clearTimeout(expiry)
    parked = undefined
  }

  // The toolbar alert is short-lived. Keep the explanation in settings even
  // after the alert expires, so it can be read at the user's own pace.
  function dismissNotice() {
    if (!transient) return
    clearTimeout(transient.timer)
    transient = undefined
    report({ notice: undefined })
  }

  function explain(feedback: Feedback, manual: boolean, latency?: number) {
    dismissNotice()
    const notice = manual ? 'manual' : feedback.warning ? 'auto' : undefined
    report({ feedback, latency, notice })
    if (notice) transient = { timer: setTimeout(dismissNotice, 3000), manual }
  }

  function clear(keepPreview = false) {
    dismissNotice()
    if (!keepPreview) forget()
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    clearTimeout(timer)
    timer = undefined
    if (flight) {
      flight.controller.abort()
      flight = undefined
      report({ loading: false, feedback: undefined, latency: undefined, notice: undefined })
    }
    active = undefined
    ghost.hide()
  }

  // Opening settings blurs the editor. Retain only a preview that was already
  // shown, for one unchanged draft, so refocusing costs no extra model call.
  function pause() {
    if (active && !active.local && ghost.visible) {
      forget()
      parked = active
      expiry = setTimeout(forget, 30_000)
    }
    clear(true)
  }

  function eligible(state: State, span: Span) {
    return !signal.aborted && state.options.enabled && !state.blocked && !state.panelOpen && !state.menu && !composing
      && !state.running && state.revision === span.draftRev && !doc.hidden && doc.activeElement === editor
      && !editor.matches('[aria-disabled=true],[aria-haspopup],[data-composer-composing],[data-composer-chip-selected]')
      && !editor.style.getPropertyValue('--dsh-composer-hint')
      && editor.isContentEditable && atEnd(editor, state.draft, span)
      && canPredict(state.draft)
  }

  function show(state: State, suffix: string, local = false, manual = false, latency?: number) {
    if (!ghost.show(suffix, state.options)) {
      active = undefined
      ghost.hide()
      explain(displayFailure, manual || local, latency)
      return
    }
    active = { sessionId, prefix: state.draft, suffix, revision: state.revision, local }
    report({ feedback: { title: local ? '本地测试灰字已显示' : '上次已显示灰字' },
      notice: undefined, ...(latency == null ? {} : { latency }) })
  }

  function testDisplay() {
    clear()
    const state = read()
    if (state.draft || state.blocked || state.running || state.menu || state.panelOpen || !state.options.enabled) {
      explain({ title: '请在空白、可编辑的输入框中测试' }, true)
      return
    }
    pendingNext = false
    suppressed = state.revision
    report({ feedback: undefined, latency: undefined })
    editor.focus({ preventScroll: true })
    // Give DSH one frame to restore the native selection after the popover closes.
    if (frame) cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      frame = 0
      const now = read()
      if (now.revision !== state.revision || now.draft) return
      if (!eligible(now, actions.captureInsertion())) {
        explain({ title: '无法定位输入光标，请点击空白输入框后再试', warning: true }, true)
        return
      }
      show(now, '这是一条本地补全测试。', true)
    })
  }

  async function request(manual: boolean) {
    timer = undefined
    const state = read()
    const { draft, model, options } = state
    if (!eligible(state, actions.captureInsertion())) return
    if (!model) return explain(noModel, manual)
    const { history, latest, completed } = options.context
      ? recent(state.events(), options.context)
      : { history: [], latest: undefined, completed: false }
    if (!draft) pendingNext = false
    if (!draft && !manual && (!completed || latest === undefined || latest <= (beforeTurn ?? -1))) return
    if (!draft && history.at(-1)?.role !== 'assistant') {
      if (manual) explain({ title: '请先输入几个字，或在助手回复后再试' }, true)
      return
    }
    // A selection or focus change alone should never pay twice for the same draft.
    suppressed = state.revision
    const controller = new AbortController()
    const pending = { controller, manual }
    flight = pending
    const started = performance.now()
    const elapsed = () => Math.round(performance.now() - started)
    const slow = setTimeout(() => {
      if (flight === pending && pending.manual) report({ notice: 'manual' })
    }, 600)
    const deadline = setTimeout(() => {
      if (flight !== pending) return
      clear()
      explain(timeout, pending.manual, elapsed())
    }, 9000)
    controller.signal.addEventListener('abort', () => {
      clearTimeout(slow)
      clearTimeout(deadline)
    }, { once: true })
    report({ loading: true, feedback: undefined, latency: undefined, notice: undefined })
    try {
      const result = await predict({ provider: model.provider, model: model.model, draft, history }, controller.signal)
      if (controller.signal.aborted || state.revision !== read().revision || !eligible(read(), actions.captureInsertion())) return
      if (!result.ok) {
        explain(modelFailure(result.error), pending.manual, elapsed())
        return
      }
      if (result.value.text?.trim()) show(state, result.value.text, false, pending.manual, elapsed())
      else explain(noSuggestion(result.value.reason), pending.manual, elapsed())
    } catch {
      if (!controller.signal.aborted) explain(disconnected, pending.manual, elapsed())
    } finally {
      clearTimeout(slow)
      clearTimeout(deadline)
      if (flight === pending) {
        flight = undefined
        report(transient ? { loading: false } : { loading: false, notice: undefined })
      }
    }
  }

  function schedule(manual = false) {
    const state = read()
    const { draft, options } = state
    if (!eligible(state, actions.captureInsertion())) return
    // A draft or model change already cancels the old request in update().
    // Repeated Alt+/ should reuse the current one, including its deadline.
    if (flight) {
      if (manual) {
        flight.manual = true
        report({ notice: 'manual' })
      }
      return
    }
    if (!manual) {
      if (active || timer || suppressed === state.revision) return
      if (draft ? !options.inline || draft.trim().length < 2 : !options.next || !options.context || !pendingNext) return
    }
    if (draft && !draft.trim()) {
      if (manual) explain({ title: '请先输入几个字再补全' }, true)
      return
    }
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
      const state = read()
      if (doc.activeElement !== editor || state.panelOpen) return pause()
      if (!eligible(state, actions.captureInsertion())) clear()
      else if (parked && parked.revision === state.revision && parked.prefix === state.draft) {
        const suffix = parked.suffix
        forget()
        show(state, suffix)
      }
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
    if (stable && state.revision === old.revision && !old.running && !old.blocked && !old.menu) {
      if (state.panelOpen && !old.panelOpen) pause()
      else if (!state.panelOpen && old.panelOpen) afterSelection()
      return
    }

    const local = active?.local
    const candidate = stable && active && state.draft.length > active.prefix.length
      ? active.prefix + active.suffix : undefined
    clear()
    if (state.blocked || state.running || state.menu || state.panelOpen) return
    // An undo is an explicit return to the user's text. Don't immediately
    // buy and display the same suggestion again.
    if (state.draft === acceptedDraft || (old.draft === undo?.from && state.draft === undo.to)) {
      suppressed = state.revision
    }
    if (state.draft !== undo?.from) undo = undefined
    acceptedDraft = undefined
    if (candidate?.startsWith(state.draft) && !composing && doc.activeElement === editor && canPredict(state.draft)) {
      const rest = candidate.slice(state.draft.length)
      if (rest.trim()) show(state, rest, local)
      else suppressed = state.revision
    }
    afterSelection()
  }

  function onKey(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || composing) return
    const shortcut = event.altKey && !event.shiftKey && !event.ctrlKey && !event.metaKey &&
      (event.code === 'Slash' || event.code === 'NumpadDivide' || event.key === '/')
    if (!['Tab', 'Escape', 'ArrowRight'].includes(event.key) && !shortcut) return
    const state = read()
    const escape = event.key === 'Escape' && !event.altKey && !event.shiftKey && !event.ctrlKey && !event.metaKey
    if (escape && transient && !state.panelOpen && !state.menu) {
      if (transient.manual) {
        event.preventDefault()
        event.stopImmediatePropagation()
      }
      dismissNotice()
      return
    }
    const span = actions.captureInsertion()
    if (!eligible(state, span)) {
      if (shortcut && !event.repeat && !state.menu && !state.panelOpen && !state.running &&
          !state.blocked && doc.activeElement === editor && !flight) {
        explain({ title: canPredict(state.draft) ? '请将光标移到草稿末尾再试' : '已跳过当前内容，请换一段简短的普通文本' }, true)
      }
      return
    }
    if (shortcut) {
      if (!event.repeat) schedule(true)
    } else if (escape && (timer || flight)) {
      suppressed = state.revision
      const handled = flight?.manual
      clear()
      if (!handled) return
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
        const local = active.local
        const added = decision.draft.slice(state.draft.length)
        acceptedDraft = decision.draft === active.prefix + active.suffix ? decision.draft : undefined
        undo = { from: decision.draft, to: state.draft }
        if (!actions.insertText(added, span)) {
          acceptedDraft = undefined
          undo = undefined
          clear()
          return
        }
        if (!local) report({ accepted: Array.from(added).length, feedback: undefined })
      }
    }
    event.preventDefault()
    event.stopImmediatePropagation()
  }

  editor.addEventListener('keydown', onKey, { capture: true, signal })
  editor.addEventListener('compositionstart', () => { composing = true; clear() }, { signal })
  editor.addEventListener('compositionend', () => { composing = false; afterSelection() }, { signal })
  editor.addEventListener('focus', afterSelection, { signal })
  editor.addEventListener('blur', pause, { signal })
  doc.addEventListener('selectionchange', () => {
    if (doc.activeElement === editor) afterSelection()
  }, { signal })
  doc.addEventListener('visibilitychange', () => doc.hidden ? pause() : afterSelection(), { signal })
  afterSelection()
  return { update, testDisplay, destroy() { listeners.abort(); clear(); ghost.destroy() } }
}
