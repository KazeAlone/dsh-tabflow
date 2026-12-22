import type { Model } from './settings.js'

export interface Reply {
  seq: number
  route?: string
  text?: string
}

function route(model: Model, context: number) {
  return JSON.stringify([model.provider, model.model, context])
}

/** One latest reply per chat, in window memory only. Never keep drafts or history. */
export class ReplyCache {
  private readonly entries = new Map<string, Reply>()

  constructor(private readonly capacity = 128) {}

  has(id: string) {
    return this.entries.has(id)
  }

  private put(id: string, reply: Reply) {
    this.entries.delete(id)
    this.entries.set(id, reply)
    if (this.entries.size > this.capacity) this.entries.delete(this.entries.keys().next().value!)
    return reply
  }

  /** A hit without text means this reply was already attempted or dismissed. */
  find(id: string, seq: number, model: Model, context: number) {
    const reply = this.entries.get(id)
    if (reply?.seq !== seq || (reply.route && reply.route !== route(model, context))) return
    return this.put(id, reply)
  }

  // Reserve before dispatch. A cancelled request can still incur a charge.
  // A superseded request can write only to its own detached record.
  begin(id: string, seq: number, model: Model, context: number) {
    return this.put(id, { seq, route: route(model, context) })
  }

  dismiss(id: string, seq: number) {
    this.put(id, { seq })
  }
}
