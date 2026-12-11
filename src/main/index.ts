import { app, BrowserWindow, Menu } from 'electron'
import { join } from 'node:path'
import { registerExtraHandlers } from './extras'
import { registerFileHandlers } from './files'

function createWindow(): void {
  const window = new BrowserWindow({
    title: 'Commandoffice',
    icon: join(import.meta.dirname, '../../resources/icon.png'),
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 560,
    show: false,
    // Weiß, sonst färbt die Fensterfarbe beim Drucken die Seitenränder
    backgroundColor: '#ffffff',
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs')
    }
  })

  window.once('ready-to-show', () => window.show())

  // Rechtschreibung: Die Windows-Prüfung arbeitet ohne Internet. Eine zweite Sprache würde ein Wörterbuch aus dem Netz laden.
  window.webContents.session.setSpellCheckerLanguages(['de-DE'])

  // Das Rechtsklick-Menü zeichnet die Oberfläche selbst. Sie bekommt Ort und Rechtschreibvorschläge von hier.
  window.webContents.on('context-menu', (_event, params) =>
    window.webContents.send('context-menu', {
      x: params.x,
      y: params.y,
      word: params.misspelledWord,
      suggestions: params.dictionarySuggestions
    })
  )

  // Die App zeigt nur ihre eigene Oberfläche: keine neuen Fenster, keine Weiterleitungen.
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())

  // Bei ungespeicherten Änderungen fragt die Oberfläche nach, bevor das Fenster schließt
  let dirty = false
  window.webContents.ipc.on('window:dirty', (_event, value: boolean) => (dirty = value))
  window.webContents.ipc.on('window:close', () => {
    dirty = false
    window.close()
  })
  window.webContents.on('render-process-gone', () => (dirty = false))
  window.on('close', (event) => {
    if (!dirty) return
    event.preventDefault()
    window.webContents.send('window:close-requested')
  })

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) {
    window.loadURL(devUrl)
  } else {
    window.loadFile(join(import.meta.dirname, '../renderer/index.html'))
  }
}

// Nur eine laufende App, sonst würden sich zwei Fenster die Sicherungskopie überschreiben
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const window = BrowserWindow.getAllWindows()[0]
    if (window?.isMinimized()) window.restore()
    window?.focus()
  })

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
    registerFileHandlers()
    registerExtraHandlers()
    createWindow()
  })
}

app.on('window-all-closed', () => app.quit())
