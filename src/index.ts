import { predictionRoute } from './host/route.js'
import type { TabFlowHost } from './host/service.js'

export const name = 'dsh-tabflow'
export const inject = ['connection', 'llm']

export function apply(ctx: TabFlowHost): void {
  const lifetime = new AbortController()
  ctx.effect(() => () => lifetime.abort(), 'TabFlow: cancel predictions on unload')
  // Connection binds this exact, owner-only route to the calling plugin's lifetime.
  ctx.connection.fetch.register(predictionRoute(ctx.llm, lifetime.signal))
}
