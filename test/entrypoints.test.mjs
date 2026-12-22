import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import * as host from 'dsh-tabflow'
import pkg from 'dsh-tabflow/package.json' with { type: 'json' }

test('the package ships a host and a standalone DSH browser factory', async () => {
  const script = await readFile(new URL(import.meta.resolve('dsh-tabflow/client')), 'utf8')
  const require = createRequire(import.meta.url)
  let client
  runInNewContext(script, { window: { __ModuleLoader__: { load({ id, factory }) {
    assert.equal(id, pkg.name)
    client = factory(key => {
      assert.ok(['react', 'react/jsx-runtime'].includes(key), key)
      return require(key)
    })
  } } } })
  assert.equal(typeof host.apply, 'function')
  assert.equal(typeof client.apply, 'function')
  assert.equal(host.name, pkg.name)
  assert.equal(client.name, pkg.name)
  const patch = await readFile(new URL('../' + pkg.dsh.bundle.patch, import.meta.url), 'utf8')
  assert.ok(patch.includes('name: ' + pkg.name))
})
