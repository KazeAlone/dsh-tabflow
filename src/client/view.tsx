import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { attach, type Actions, type Predict, type State, type Status } from './engine.js'
import { readSettings, storageKey, parseSettings, type Model, type Settings } from './settings.js'
import { Panel } from './panel.js'

export interface Directory {
  current: Model | null
  groups: { id: string; name: string; models: { id: string; name: string }[] }[]
}
export interface Snapshot<T> {
  subscribe(change: () => void): () => void
  getSnapshot(): T
}
export interface Services {
  tabflow: {
    id: string
    menu: Snapshot<{ open: boolean }>
    directory: Snapshot<Directory>
    load(): void
    events: State['events']
    predict: Predict
  }
}
interface Input {
  draft: string
  draftRev: number
  phase: string
  occurrences: unknown[]
  attachmentIds: unknown[]
  queue: unknown[]
}
interface Session {
  openState: string
  running: boolean
  removed: boolean
  subagent: unknown
  pendingSubmissions: unknown[]
  awaitingFirstTurn: boolean
}
type Hook<T> = <R>(select: (value: T) => R) => R
interface Props extends Services {
  useInput: Hook<Input>
  useSession: Hook<Session>
  inputActions: Actions
}

function useSnapshot<T>(store: Snapshot<T>) {
  return useSyncExternalStore(changed => store.subscribe(changed), () => store.getSnapshot())
}

const changed = 'dsh-tabflow:settings'
function usePreferences() {
  const [options, set] = useState(readSettings)
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) set(parseSettings(event.newValue))
    }
    const update = (event: Event) => set((event as CustomEvent<Settings>).detail)
    window.addEventListener('storage', sync)
    window.addEventListener(changed, update)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener(changed, update)
    }
  }, [])
  function change(patch: Partial<Settings>) {
    const next = { ...options, ...patch }
    try { localStorage.setItem(storageKey, JSON.stringify(next)) } catch { /* ephemeral settings */ }
    window.dispatchEvent(new CustomEvent(changed, { detail: next }))
  }
  return { options, change }
}

export function Composer({ tabflow: services, inputActions, useInput, useSession }: Props) {
  const input = useInput(s => s)
  const historyReady = useSession(s => s.openState === 'open')
  const running = useSession(s => s.running || s.awaitingFirstTurn || s.pendingSubmissions.length > 0)
  const unavailable = useSession(s => s.removed || s.subagent != null)
  const menu = useSnapshot(services.menu).open
  const directory = useSnapshot(services.directory)
  const { options, change } = usePreferences()
  const [status, setStatus] = useState<Status>({})
  const button = useRef<HTMLButtonElement>(null)
  const runtime = useRef<ReturnType<typeof attach> | undefined>(undefined)
  const current = useRef<State | undefined>(undefined)
  const previewFor = useRef<string | undefined>(undefined)
  const [open, setOpen] = useState(false)
  const state: State = {
    options, menu, running, draft: input.draft, revision: input.draftRev,
    panelOpen: open,
    blocked: unavailable || input.phase !== 'plain' || input.occurrences.length > 0 ||
      input.attachmentIds.length > 0 || input.queue.length > 0,
    model: options.model ?? directory.current,
    events: services.events,
  }
  useLayoutEffect(() => {
    setOpen(false)
    previewFor.current = undefined
  }, [services.id])
  useLayoutEffect(() => { setStatus({}) }, [services.id, options.enabled, state.model?.provider, state.model?.model])
  useLayoutEffect(() => {
    current.current = state
    runtime.current?.update()
    if (!open && previewFor.current !== undefined) {
      const requested = previewFor.current
      previewFor.current = undefined
      if (requested === services.id) runtime.current?.testDisplay()
    }
  })
  useLayoutEffect(() => {
    // Wait for the durable history page, which can arrive after the editor.
    if (!options.enabled || unavailable || !historyReady) return
    const editor = button.current?.closest('[data-composer-card]')?.querySelector<HTMLElement>('[data-composer-input]')
    if (!editor) {
      setStatus({ feedback: { title: '没有找到 DSH 输入框，请检查桌面版版本', warning: true } })
      return
    }
    const instance = attach(editor, services.id, inputActions, () => current.current!, services.predict, delta => {
      setStatus(last => ({ ...last, ...delta, accepted: (last.accepted ?? 0) + (delta.accepted ?? 0) }))
    })
    runtime.current = instance
    return () => {
      instance.destroy()
      runtime.current = undefined
    }
  }, [services.id, inputActions, options.enabled, unavailable, historyReady])
  if (unavailable) return null
  return <Panel key={services.id} {...{ button, options, change, status, directory, open, setOpen, load: services.load }}
    predict={services.predict} canTestDisplay={!state.blocked && !state.running && !state.menu && !state.draft}
    testDisplay={() => { previewFor.current = services.id }} />
}
