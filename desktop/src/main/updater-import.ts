/**
 * `electron-updater` is CommonJS and defines `autoUpdater` with a getter, which Node does not
 * detect as a named export of a dynamic `import()`. Its exports are only whole on `default`.
 *
 * Kept apart from `updater.ts` so a unit test can load the real package without Electron.
 */
export async function importElectronUpdater(): Promise<typeof import('electron-updater')> {
  const module = await import('electron-updater')
  return module.default
}
