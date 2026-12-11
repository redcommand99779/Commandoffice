// Die installierte App holt neue Versionen von den Veröffentlichungen auf GitHub.
// Geladen wird im Hintergrund, installiert erst nach Rückfrage oder beim Beenden.
import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import electronUpdater from 'electron-updater'
import { tr, updateQuestion } from './language'

const { autoUpdater } = electronUpdater

export type UpdateResult = { status: 'development' | 'current' | 'loading' | 'ready' | 'failed'; version?: string }

/** Die fertig geladene neue Version */
let ready = ''
let asking = false
let restart = false

/** Soll nach dem Schließen des Fensters gleich die neue Version starten? */
export const restartForUpdate = () => restart
export const installUpdate = () => autoUpdater.quitAndInstall()

async function offer(version: string): Promise<void> {
  const window = BrowserWindow.getAllWindows()[0]
  if (asking || !window) return
  asking = true
  const { response } = await dialog.showMessageBox(window, {
    type: 'info',
    message: updateQuestion(version),
    buttons: [tr('Jetzt neu starten'), tr('Später')],
    defaultId: 0,
    cancelId: 1,
    noLink: true
  })
  asking = false
  if (response !== 0) return
  // Über das normale Schließen, damit Ungespeichertes vorher nachgefragt wird
  restart = true
  window.close()
}

async function check(): Promise<UpdateResult> {
  if (!app.isPackaged) return { status: 'development' }
  if (ready) {
    void offer(ready)
    return { status: 'ready', version: ready }
  }
  try {
    const result = await autoUpdater.checkForUpdates()
    if (!result?.isUpdateAvailable) return { status: 'current' }
    result.downloadPromise?.catch(() => {})
    return { status: 'loading', version: result.updateInfo.version }
  } catch {
    return { status: 'failed' }
  }
}

export function registerUpdates(): void {
  ipcMain.handle('app:version', () => app.getVersion())
  ipcMain.handle('update:check', check)
  // Wer beim Schließen doch abbricht, soll später nicht überraschend neu gestartet werden
  ipcMain.on('update:keep', () => (restart = false))

  if (!app.isPackaged) return
  autoUpdater.on('update-downloaded', (info) => {
    ready = info.version
    void offer(ready)
  })
  // Ohne Internet bleibt alles, wie es ist
  autoUpdater.on('error', () => {})
  void check()
}
