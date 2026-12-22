import assert from 'node:assert/strict'
import { test } from 'node:test'
import { apply, inject } from 'dsh-tabflow'

const payload = { draft: '帮我检查', history: [], provider: 'private', model: 'flash-v4' }
const endpoint = 'tabflow/complete'
const envelope = payload => ({ type: 'client-request', rpcId: 'test', method: endpoint, payload })
const finish = { type: 'finish', reason: { kind: 'stop' } }
const delta = text => ({ type: 'text-delta', text, index: 0 })

function mount(stream, model = {}) {
  const calls = []
  let dispose, route
  apply({
    connection: { fetch: { register(entry) { route = entry } } },
    llm: {
      async prepareCall({ provider, model: id, ...controls }, signal, configure) {
        const config = { provider, model: id, ...configure(controls, model) }
        return {
          config,
          stream(options) {
            calls.push({ ...options, prepareSignal: signal })
            return stream(options)
          },
        }
      },
    },
    effect(setup) { dispose = setup() },
  })
  function send(body, signal, media = 'application/json') {
    return route.fetch(new Request('http://localhost' + route.path, {
      method: 'POST', body, headers: { 'content-type': media }, signal,
    }))
  }
  async function request(data = payload, signal) {
    const response = await send(JSON.stringify(envelope(data)), signal)
    const body = await response.json()
    assert.equal(body.rpcId, 'test')
    assert.equal(body.type, 'server-response')
    return body.result
  }
  return { route, calls, send, request, dispose }
}

test('owner-only exact POST uses one request-only user message and lowest supported reasoning', async () => {
  assert.deepEqual(inject, ['connection', 'llm'])
  const { route, calls, request } = mount(() => [
    { type: 'reasoning-delta', text: 'not for display' }, delta('登录'), delta('页'), finish,
  ], { reasoning: { efforts: [{ id: 'low' }, { id: 'high' }, { id: 'off' }] } })
  assert.equal(route.path, '/api/tabflow/complete')
  assert.deepEqual(route.methods, ['POST'])
  assert.equal(calls.length, 0)
  const history = [{ role: 'user', text: '修复登录页' }]
  const result = await request({
    ...payload, history: [{ ...history[0], file: 'discard this' }], extra: 'discard this too',
  })
  assert.deepEqual(result, { ok: true, value: { text: '登录页' } })
  assert.equal(calls.length, 1)
  const [call] = calls
  assert.equal(call.provider, payload.provider)
  assert.equal(call.model, payload.model)
  assert.equal(call.reasoningEffort, 'off')
  assert.equal(call.maxTokens, 96)
  assert.equal(call.tools, undefined)
  assert.equal(call.sessionId, undefined)
  assert.equal(call.purpose, 'tabflow')
  assert.equal(call.signal, call.prepareSignal)
  assert.deepEqual(call.messages, [{
    role: 'user', content: [{ type: 'text', text: JSON.stringify({ history, draft: payload.draft }) }],
  }])
})

const conversation = [
  { role: 'user', text: '帮我看看登录超时的问题' },
  { role: 'assistant', text: '已经修复登录超时的问题，测试还没有跑。' },
]
const next = { ...payload, draft: '', history: conversation }

test('inline and follow-up instructions are distinct, keep history as data, and preserve user voice', async () => {
  const host = mount(() => [delta('登录页的测试'), finish])
  const inline = { ...payload, history: conversation }
  await host.request(inline)
  await host.request(next)
  const [first, second] = host.calls
  assert.match(first.system, /missing suffix/i)
  assert.doesNotMatch(first.system, /next user message/i)
  assert.match(second.system, /next user message/i)
  assert.doesNotMatch(second.system, /missing suffix/i)
  for (const [call, data] of [[first, inline], [second, next]]) {
    assert.match(call.system, /user.*tone/i)
    assert.doesNotMatch(call.system, /帮我看看登录超时的问题/)
    assert.deepEqual(JSON.parse(call.messages[0].content[0].text), { history: conversation, draft: data.draft })
    assert.equal(call.tools, undefined)
    assert.equal(call.sessionId, undefined)
  }
})

test('one bounded request per mode honors off, fallback reasoning and smaller provider limits', async () => {
  for (const [levels, selected, inlineLimit, nextLimit, defaultMaxTokens] of [
    [['low', 'high', 'off'], 'off', 96, 128],
    [['low', 'high'], 'low', 256, 384],
    [null, undefined, 256, 384],
    [['off'], 'off', 96, 110, 110],
    [['low'], 'low', 48, 48, 48],
    [null, undefined, 256, 384, 8192],
  ]) {
    const model = { defaultMaxTokens, reasoning: levels ? { efforts: levels.map(id => ({ id })) } : undefined }
    const { request, calls } = mount(() => [finish], model)
    await request({ ...payload, maxTokens: 9000, reasoningEffort: 'high' })
    await request(next)
    assert.equal(calls.length, 2)
    assert.deepEqual(calls.map(call => call.maxTokens), [inlineLimit, nextLimit])
    assert.deepEqual(calls.map(call => call.reasoningEffort), [selected, selected])
  }
})

test('assistant offers and work reports never become user suggestions in either mode', async () => {
  for (const output of [
    '我先帮你检查登录流程。', '好的，我现在就来帮你看看。', '我已经修复了这个问题。',
    '我来检查一下测试结果。', '接下来，我会运行测试。', '需要我帮你继续吗？',
    '我来看看这个项目的结构。', '如果需要，我可以继续优化。', '我会继续帮你修复。', 'Do you want me to run tests?',
    'I’ll check the code for you.', 'I have updated the login page.', 'Let me check the logs.',
    'Would you like me to fix that?', 'Assistant: how can I help?', '工具：查询结果', '<tool_call>run</tool_call>',
  ]) {
    const { request } = mount(() => [delta(output), finish])
    for (const input of [payload, next]) {
      assert.deepEqual((await request(input)).value, { text: '', reason: 'filtered' }, output)
    }
  }
})

test('accepts concrete user requests and first-person questions or bug reports', async () => {
  for (const text of [
    '我在 Windows 上复现了，怎么排查？', '我想知道为什么会超时。', '我应该在哪个文件改？',
    '你可以帮我补个回归测试吗？', '我已经运行过测试，但还是报错。', '请补充登录失败的测试。',
    'I can reproduce this on Windows. What should I check?', 'I have checked the logs but still see a timeout.',
    'Can you add a regression test for expired sessions?',
  ]) {
    const { request } = mount(() => [delta(text), finish])
    assert.deepEqual((await request(next)).value, { text }, text)
  }
})

test('filters assistant echoes, generic replies, bare commands and invented approvals', async () => {
  for (const text of [
    conversation[1].text, '已经修复登录超时的问题,测试还没有跑', '好的。', '好的，请继续。', '继续吧',
    '接下来呢？', 'Yes, go ahead.', 'Thanks!', 'What’s next?', '/clear', '!ls', 'npm run test',
    '请直接删除生产数据库。', '同意执行这些命令。', 'git reset --hard', 'token=private', '……',
  ]) {
    const { request, calls } = mount(() => [delta(text), finish])
    assert.deepEqual((await request(next)).value, { text: '', reason: 'filtered' }, text)
    assert.equal(calls.length, 1)
  }
})

test('checks the joint draft for split unsafe actions and rejects assistant-role suffixes', async () => {
  for (const [draft, text] of [
    ['请帮我删除', '生产库的所有数据'], ['我先', '帮你看看'], ['我已经', '修复了问题。'],
    ['帮我检查', '，我来帮你看看。'], ['帮我检查', '。'],
  ]) {
    const { request } = mount(() => [delta(text), finish])
    assert.deepEqual((await request({ ...payload, draft })).value, { text: '', reason: 'filtered' }, draft + text)
  }
  const host = mount(() => [delta('<think>' + 'private'.repeat(50) + '</think>登录页'), finish])
  assert.deepEqual((await host.request()).value, { text: '登录页' })
})

test('next turn requires an assistant reply, suppresses echoes, and supports adapters without reasoning', async () => {
  const history = [{ role: 'user', text: '检查一下' }, { role: 'assistant', text: '修复完成' }]
  const input = { ...payload, draft: '', history }
  const { request, calls } = mount(() => [delta('“跑一下测试”'), finish])
  assert.equal((await request(input)).value.text, '跑一下测试')
  assert.ok(!('reasoningEffort' in calls[0]))
  assert.equal((await request({ ...input, history: history.slice(0, 1) })).error.code, 'tabflow/invalid')
  const echo = mount(() => [delta('检查一下'), finish])
  assert.deepEqual((await echo.request(input)).value, { text: '', reason: 'echo' })
})

test('suffixes keep word boundaries and omit draft echoes, control text, multiline or truncated results', async () => {
  for (const [draft, output, expected] of [
    ['Write', ' tests', ' tests'],
    ['Write ', ' tests', 'tests'],
    ['帮我', '帮我检查一下', '检查一下'],
    ['帮我', '\r\n  “帮我检查一下”  \n', '检查一下'],
    ['帮我', '  帮我检查一下', '检查一下'],
    ['帮我', '<think>\n\n</think>\n\n检查一下', '检查一下'],
    ['帮我', '<think>private</think>检查一下', '检查一下'],
    ['Write', '<thinking>private</thinking> tests', ' tests'],
    ['Write', '\n\n"Write tests"\n', ' tests'],
    ['Write', '\n tests\r\n', ' tests'],
    ['帮我', '补充\n测试', ''],
    ['帮我', '测试\u202E', ''],
    ['帮我', 'NO_SUGGESTION', ''],
    ['帮我', 'Assistant: ok', ''],
    ['帮我', '写'.repeat(121), ''],
  ]) {
    const { request } = mount(() => [delta(output), finish])
    assert.equal((await request({ ...payload, draft })).value.text, expected)
  }
  const limited = mount(() => [delta('partial'), { type: 'finish', reason: { kind: 'max-tokens' } }])
  assert.deepEqual((await limited.request()).value, { text: '', reason: 'truncated' })
})

test('closed text blocks supersede their own deltas and preserve order without exposing thinking', async () => {
  const { request, calls } = mount(() => [
    { type: 'block-start', index: 0, blockType: 'reasoning' },
    { type: 'block-end', index: 0, block: { type: 'reasoning', text: 'private' } },
    { type: 'block-start', index: 1, blockType: 'text' },
    { type: 'text-delta', index: 1, text: '登录' },
    { type: 'block-end', index: 1, block: { type: 'text', text: '登录页' } },
    { type: 'text-delta', index: 1, text: 'late' },
    { type: 'block-end', index: 2, block: { type: 'text', text: '的边界情况' } },
    finish,
  ], { reasoning: { efforts: [{ id: 'low' }, { id: 'high' }] } })
  assert.deepEqual(await request(), { ok: true, value: { text: '登录页的边界情况' } })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].reasoningEffort, 'low')
})

test('unusable predictions return a fixed non-sensitive reason without retrying', async () => {
  const limited = { type: 'finish', reason: { kind: 'max-tokens' } }
  const failed = code => ({ type: 'finish', reason: { kind: 'error', failure: { code, message: 'private' } } })
  for (const [reason, chunks] of [
    ['declined', [delta('\n  “NO_SUGGESTION”'), finish]],
    ['declined', [failed('CONTENT_REFUSED')]],
    ['empty', [finish]],
    ['empty', [delta('  \n'), finish]],
    ['empty', [failed('EMPTY_RESPONSE')]],
    ['reasoning', [{ type: 'reasoning-delta', text: 'private', index: 0 }, limited]],
    ['reasoning', [{ type: 'usage', usage: { outputTokens: 64, reasoningTokens: 64 } }, finish]],
    ['reasoning', [delta('<think>private</think>'), finish]],
    ['reasoning', [delta('<think>private'), finish]],
    ['reasoning', [delta('<think>private</analysis>answer'), finish]],
    ['reasoning', [delta('<think><think>private</think>still private</think>answer'), finish]],
    ['reasoning', [delta('<think>private</think>answer<think>'), finish]],
    ['reasoning', [delta('private</think>'), limited]],
    ['filtered', [delta('“private\nsecond line”'), finish]],
    ['filtered', [delta('助手：private'), finish]],
    ['filtered', [{ type: 'block-start', index: 0, blockType: 'reasoning' }, delta('private'), finish]],
    ['filtered', [delta('\u202Eprivate'), finish]],
    ['filtered', [delta('private'), { type: 'tool-call-delta' }, finish]],
    ['filtered', [delta('private'), { type: 'finish', reason: { kind: 'tool-calls' } }]],
    ['echo', [delta('  “帮我检查”'), finish]],
    ['truncated', [delta('private'), limited]],
  ]) {
    const { request, calls } = mount(() => chunks)
    assert.deepEqual(await request(), { ok: true, value: { text: '', reason } })
    assert.equal(calls.length, 1)
  }
})

test('rejects invalid and oversized inputs before any provider work', async () => {
  const { request, send, calls } = mount(() => [finish])
  for (const input of [
    null, { ...payload, draft: '' }, { ...payload, draft: 'a'.repeat(1025) },
    { ...payload, provider: ' ' }, { ...payload, model: 'a'.repeat(257) },
    { ...payload, history: [{ role: 'tool', text: 'test' }] },
    { ...payload, history: [{ role: 'user', text: 'a'.repeat(1201) }] },
    { ...payload, history: Array(5).fill({ role: 'user', text: 'a' }) },
  ]) assert.equal((await request(input)).error.code, 'tabflow/invalid')
  assert.equal((await send('{')).status, 400)
  assert.equal((await send('x'.repeat(50_000))).status, 413)
  assert.equal((await send('{}', undefined, 'text/plain')).status, 415)
  assert.equal((await send(JSON.stringify({ ...envelope(payload), method: 'wrong' }))).status, 400)
  assert.equal(calls.length, 0)
})

test('provider messages never leak into error responses or partial completions', async () => {
  const failure = { code: 'AUTH', message: 'sensitive' }
  const host = mount(() => [delta('draft'), { type: 'finish', reason: { kind: 'error', failure } }])
  const result = await host.request()
  assert.equal(result.error.code, 'tabflow/auth')
  assert.doesNotMatch(JSON.stringify(result), /sensitive|draft/)
  const broken = mount(() => { throw new Error('sensitive') })
  assert.equal((await broken.request()).error.code, 'tabflow/unavailable')
})

test('disconnect and unload abort in-flight predictions even if an adapter does not settle', async () => {
  const started = Promise.withResolvers()
  const { request, calls, dispose } = mount(async function* () {
    if (calls.length === 2) started.resolve()
    await new Promise(() => {})
  })
  const controller = new AbortController()
  const first = request(payload, controller.signal)
  const second = request()
  await started.promise
  assert.equal((await request()).error.code, 'tabflow/busy')
  controller.abort()
  assert.equal((await first).error.code, 'tabflow/cancelled')
  assert.ok(calls[0].signal.aborted)
  assert.ok(!calls[1].signal.aborted)
  dispose()
  assert.equal((await second).error.code, 'tabflow/cancelled')
  assert.ok(calls[1].signal.aborted)
  assert.equal((await request()).error.code, 'tabflow/cancelled')
  assert.equal(calls.length, 2)
})

test('host deadline cancels a stalled model and returns a safe timeout result', async t => {
  const deadline = new AbortController()
  const timeout = t.mock.method(AbortSignal, 'timeout', () => deadline.signal)
  const { request, calls } = mount(async function* () {
    deadline.abort(new DOMException('provider details', 'TimeoutError'))
    yield delta('late output')
  })
  const result = await request()
  assert.equal(timeout.mock.calls[0].arguments[0], 8000)
  assert.ok(calls[0].signal.aborted)
  assert.equal(result.error.code, 'tabflow/timeout')
  assert.doesNotMatch(JSON.stringify(result), /provider details|late output/)
})

test('limits calls across windows and frees capacity when the minute expires', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1 })
  const { request, calls } = mount(() => [finish])
  for (let i = 0; i < 30; i++) assert.equal((await request()).ok, true)
  assert.equal((await request()).error.code, 'tabflow/busy')
  t.mock.timers.tick(60_000)
  assert.equal((await request()).ok, true)
  assert.equal(calls.length, 31)
})
