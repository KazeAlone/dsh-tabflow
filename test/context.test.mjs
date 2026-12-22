import assert from 'node:assert/strict'
import { test } from 'node:test'
import { canPredict, recent } from '../lib/client/context.js'
import { parseSettings, defaults } from '../lib/client/settings.js'

const text = value => ({ type: 'text', text: value })
const row = (type, data, seq = 0) => ({ type: 'event', event: { type, data, seq } })
const user = (line, kind = 'user') => row('user/message', { source: { kind }, content: [text(line)] })
const reply = (...content) => row('assistant/message', { message: { content } }, 17)
const end = kind => row('turn/end', { reason: { kind } }, 18)

test('only final text from user and assistant is in context', () => {
  const entries = [
    user('old'), user('review'), user('auto', 'retry'),
    row('tool/result', { content: 'tool output' }),
    reply({ type: 'reasoning', text: 'hidden' }, { type: 'tool-call' }, text('ok')),
    { type: 'transient', event: null }, end('completed'),
  ]
  assert.deepEqual(recent(entries, 2), {
    history: [{ role: 'user', text: 'review' }, { role: 'assistant', text: 'ok' }],
    latest: 17, completed: true,
  })
  assert.equal(recent(entries, 0).history.length, 0)
  assert.equal(recent([...entries, end('aborted')], 2).completed, false)
  assert.equal(recent([...entries, reply(text('partial'))], 2).completed, false)
})

test('forget inherited or sensitive history, truncate long text without a dangling surrogate', () => {
  const long = '✔🚀' + 'x'.repeat(1199)
  const result = recent([user('old'), row('session/end-seed', {}), user(long)], 4)
  assert.deepEqual(result.history, [{ role: 'user', text: 'x'.repeat(1199) }])
  assert.equal(recent([user('old'), user('password=demo'), reply(text('ok'))], 4).history.length, 1)
})

test('bypass commands, pending references, likely credentials and oversized drafts locally', () => {
  for (const input of [' /config', 'read @some', 'api_key: ABC', 'Bearer example_token',
    '密码：输入', 'https://someone:pass@host', 'x'.repeat(1025)]) assert.equal(canPredict(input), false)
  for (const input of ['请帮我', 'Run tests', '', 'find a@b.io']) assert.equal(canPredict(input), true)
})

test('settings opt in and never silently switch away from an invalid explicit model', () => {
  assert.deepEqual(parseSettings('null'), defaults)
  assert.equal(parseSettings('garbage').enabled, false)
  assert.equal(parseSettings('{"enabled":true,"model":{"provider":"p"}}').enabled, false)
  assert.equal(parseSettings('{"context":"bad"}').context, 0)
  const local = { ...defaults, enabled: true, model: { provider: 'local', model: 'flash' }, context: 0 }
  assert.deepEqual(parseSettings(JSON.stringify(local)), local)
})
