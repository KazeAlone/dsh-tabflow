import assert from 'node:assert/strict'
import { test } from 'node:test'
import { canPredict, recent, replySequence } from '../lib/client/context.js'
import { parseSettings, readSettings, storageKey, defaults } from '../lib/client/settings.js'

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
  const result = recent([user('old'), row('session/end-seed', { inherited: true }), user(long)], 4)
  assert.deepEqual(result.history, [{ role: 'user', text: 'x'.repeat(1199) }])
  assert.equal(recent([user('old'), user('password=demo'), reply(text('ok'))], 4).history.length, 1)
})

test('a resumed chat keeps its last complete exchange, a fork excludes inherited history', () => {
  const resume = row('session/end-seed', {}, 19)
  const fork = row('session/end-seed', { inherited: true }, 20)
  const chat = [row('turn/start', {}), user('Review'), reply(text('Done')), end('completed')]
  const resumed = recent([...chat, resume, row('session/title', {}), resume], 2)
  assert.deepEqual(resumed, recent(chat, 2))
  assert.equal(replySequence(resumed), 17)
  assert.deepEqual(recent([...chat, fork, resume], 4).history, [])
  assert.equal(replySequence(recent([...chat, fork, reply(text('Orphan')), end('completed')], 4)), undefined)
  for (const more of [[row('turn/start', {})], [end('completed')], [user('Next')], [end('aborted')]]) {
    assert.equal(replySequence(recent([...chat, resume, ...more, resume], 2)), undefined)
  }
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

test('a long tool run leaves room for the actual user and final response', () => {
  const entries = [
    user('检查登录流程'), reply(text('正在查找入口')), row('tool/result', { content: 'hidden' }),
    reply(text('正在运行测试')), reply(text('超时分支缺少测试')), end('completed'),
  ]
  assert.deepEqual(recent(entries, 2).history, [
    { role: 'user', text: '检查登录流程' }, { role: 'assistant', text: '超时分支缺少测试' },
  ])
})

test('new installs opt in to next messages only and upgrades never expand sharing', () => {
  const data = new Map()
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem(key) { return data.get(key) ?? null } },
  })
  try {
    assert.deepEqual(readSettings(), defaults)
    assert.equal(defaults.enabled, false)
    assert.equal(defaults.inline, false)
    assert.equal(defaults.next, true)
    const original = {
      ...defaults, enabled: true, inline: true, next: false, context: 0, delay: 900,
      opacity: 0.6, model: { provider: 'intranet', model: 'flash' },
    }
    data.set('dsh-tabflow.v1', JSON.stringify(original))
    assert.deepEqual(readSettings(), { ...original, inline: false })
    data.set(storageKey, JSON.stringify(original))
    assert.deepEqual(readSettings(), original)
    data.set(storageKey, 'malformed')
    assert.equal(readSettings().enabled, false)
  } finally {
    if (prior) Object.defineProperty(globalThis, 'localStorage', prior)
    else delete globalThis.localStorage
  }
})
