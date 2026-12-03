/**
 * The updater's lazy import of the real package. The fake update flow never loads it, so
 * without this a wrong import shape only shows up in a packaged build.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { importElectronUpdater } from '../src/main/updater-import.ts'

test('the lazily imported electron-updater exposes autoUpdater', async () => {
  const exports = await importElectronUpdater()
  // Reading the property builds the updater, which needs a running Electron; its presence does not.
  assert.ok(Object.getOwnPropertyDescriptor(exports, 'autoUpdater'))
})
