import { Composer, type Services, type Snapshot, type Directory } from './view.js'
import type { Predict } from './engine.js'
import type { Entry } from './context.js'

export const name = 'dsh-tabflow'
export const inject = ['slots', 'sessions', 'connection', 'inputTriggers', 'modelDirectories']

// Only the client contracts used by TabFlow. DSH owns the instances and React runtime.
interface Client {
  slots: {
    inject(slot: string, install: () => unknown): void
    register(config: { name: string; id: string; inject(id: string): Services }, view: typeof Composer): unknown
  }
  sessions: { binding(id: string): { ctx: unknown; eventSource: Snapshot<{ entries: Entry[] }> } }
  inputTriggers: { sessionOf(ctx: unknown): { menu: Snapshot<{ open: boolean }> } }
  connection: { rpc: { call(channel: string, method: string, ...args: Parameters<Predict>): ReturnType<Predict> } }
  modelDirectories: { directoryFor(id: string): { store: Snapshot<Directory>; load(): Promise<unknown> } }
}

export function apply(ctx: Client) {
  const slot = 'conversation.input.right'
  ctx.slots.inject(slot, () => ctx.slots.register({
    id: name, name: slot,
    inject(id) {
      const binding = ctx.sessions.binding(id)
      const directory = ctx.modelDirectories.directoryFor(id)
      return {
        tabflow: {
          id,
          menu: ctx.inputTriggers.sessionOf(binding.ctx).menu,
          directory: directory.store,
          load: () => { void directory.load().catch(() => {}) },
          events: () => binding.eventSource.getSnapshot().entries,
          predict: (request, signal) => ctx.connection.rpc.call('/api', 'tabflow/complete', request, signal),
        },
      }
    },
  }, Composer))
}
