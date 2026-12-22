import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import * as host from 'dsh-tabflow'
import * as client from 'dsh-tabflow/client'
import pkg from 'dsh-tabflow/package.json' with { type: 'json' }

test('the package exposes both entry points and the bundle patch', async () => {
  assert.equal(typeof host.apply, 'function')
  assert.equal(typeof client.apply, 'function')
  assert.equal(host.name, pkg.name)
  assert.equal(client.name, pkg.name)
  const patch = await readFile(new URL('../' + pkg.dsh.bundle.patch, import.meta.url), 'utf8')
  assert.ok(patch.includes('name: ' + pkg.name))
})
