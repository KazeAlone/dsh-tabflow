import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ReplyCache } from '../lib/client/replies.js'

const model = { provider: 'local', model: 'small' }

test('cache separates chats, replies, models and context sizes', () => {
  const cache = new ReplyCache()
  const request = cache.begin('alpha', 12, model, 2)
  assert.equal(cache.find('alpha', 12, model, 2), request)
  request.text = 'Add tests'
  assert.equal(cache.find('alpha', 12, { ...model }, 2).text, 'Add tests')
  assert.equal(cache.find('beta', 12, model, 2), undefined)
  assert.equal(cache.find('alpha', 13, model, 2), undefined)
  assert.equal(cache.find('alpha', 12, { ...model, model: 'other' }, 2), undefined)
  assert.equal(cache.find('alpha', 12, { ...model, provider: 'other' }, 2), undefined)
  assert.equal(cache.find('alpha', 12, model, 4), undefined)
})

test('late results cannot overwrite dismissal, a manual refresh or the next reply', () => {
  const cache = new ReplyCache()
  const old = cache.begin('alpha', 12, model, 2)
  cache.dismiss('alpha', 12)
  old.text = 'Late'
  assert.equal(cache.find('alpha', 12, model, 2).text, undefined)
  assert.equal(cache.find('alpha', 12, model, 4).text, undefined)
  const refresh = cache.begin('alpha', 12, model, 2)
  refresh.text = 'Updated'
  assert.equal(cache.find('alpha', 12, model, 2).text, 'Updated')
  const next = cache.begin('alpha', 17, model, 2)
  refresh.text = 'Stale'
  assert.equal(cache.find('alpha', 12, model, 2), undefined)
  assert.equal(cache.find('alpha', 17, model, 2), next)
  assert.equal(next.text, undefined)
})

test('only the most recently used chats stay in memory', () => {
  const cache = new ReplyCache(2)
  cache.begin('alpha', 12, model, 2).text = 'One'
  cache.dismiss('beta', 12)
  cache.find('alpha', 12, model, 2)
  cache.begin('gamma', 12, model, 2)
  assert.equal(cache.find('beta', 12, model, 2), undefined)
  assert.equal(cache.find('alpha', 12, model, 2).text, 'One')
  assert.ok(cache.find('gamma', 12, model, 2))
})
