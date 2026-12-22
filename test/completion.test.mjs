import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decideCompletion } from '../lib/client/completion.js'

const draft = '帮我检查'
const editor = {
  sessionId: 'a', draft, selectionStart: draft.length, selectionEnd: draft.length,
  composing: false, menuOpen: false,
}
const suggestion = { sessionId: 'a', prefix: draft, suffix: '这个函数' }
const tab = {
  key: 'Tab', altKey: false, ctrlKey: false, metaKey: false, shiftKey: false,
  isComposing: false, defaultPrevented: false,
}

test('Tab returns an editable draft and preserves whitespace', () => {
  const result = decideCompletion(tab, editor, { ...suggestion, suffix: ' README' })
  assert.deepEqual(result, { action: 'accept', draft: '帮我检查 README' })
})

test('Tab also accepts a next-message suggestion in an empty draft', () => {
  const empty = { ...editor, draft: '', selectionStart: 0, selectionEnd: 0 }
  assert.deepEqual(decideCompletion(tab, empty, { ...suggestion, prefix: '', suffix: '跑测试' }),
    { action: 'accept', draft: '跑测试' })
})

test('Escape dismisses while Enter remains available to the host', () => {
  assert.equal(decideCompletion({ ...tab, key: 'Escape' }, editor, suggestion).action, 'dismiss')
  assert.equal(decideCompletion({ ...tab, key: 'Enter' }, editor, suggestion).action, 'pass')
})

test('ignore missing, empty, stale and cross-session suggestions', () => {
  for (const item of [
    undefined, { ...suggestion, suffix: ' ' }, { ...suggestion, prefix: '帮我' },
    { ...suggestion, sessionId: 'b' },
  ]) assert.equal(decideCompletion(tab, editor, item).action, 'pass')
})

test('respect IME composition, menus, selection and caret position', () => {
  for (const change of [
    { composing: true }, { menuOpen: true }, { selectionStart: 1 },
    { selectionStart: 1, selectionEnd: 1 },
  ]) assert.equal(decideCompletion(tab, { ...editor, ...change }, suggestion).action, 'pass')
})

test('leave modified and previously handled keystrokes alone', () => {
  for (const flag of ['altKey', 'ctrlKey', 'shiftKey', 'metaKey', 'isComposing', 'defaultPrevented']) {
    assert.equal(decideCompletion({ ...tab, [flag]: true }, editor, suggestion).action, 'pass')
  }
})

test('right arrow accepts one word and keeps boundaries intact', () => {
  for (const [suffix, expected] of [
    ['检查登录流程', '检查'], [' review these', ' review'], [' fixes, then run', ' fixes,'],
    [' 👨‍👩‍👧‍👦 together', ' 👨‍👩‍👧‍👦'], ['OK。', 'OK。'],
  ]) {
    assert.deepEqual(decideCompletion({ ...tab, key: 'ArrowRight' }, editor, { ...suggestion, suffix }),
      { action: 'accept', draft: draft + expected })
  }
})
