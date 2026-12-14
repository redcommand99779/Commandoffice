import { app, BrowserWindow, Menu } from 'electron'
import { join } from 'node:path'
import { registerExtraHandlers } from './extras'
import { registerFileHandlers, requestOpen } from './files'
import { installUpdate, registerUpdates, restartForUpdate } from './update'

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
      // Bei vergrößerter Oberfläche zählt die Seite in größeren Pixeln
      x: params.x / window.webContents.getZoomFactor(),
      y: params.y / window.webContents.getZoomFactor(),
      word: params.misspelledWord,
      suggestions: params.dictionarySuggestions
    })
  )

  // Die App zeigt nur ihre eigene Oberfläche: keine neuen Fenster, keine Weiterleitungen.
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  // Dieselbe Seite neu laden bleibt erlaubt: Der Entwicklungsserver tut das beim ersten Start.
  window.webContents.on('will-navigate', (event) => {
    if (event.url !== window.webContents.getURL()) event.preventDefault()
  })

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
    // Beim Entwickeln stehen Fehler aus dem Fenster auch im Terminal
    window.webContents.on('console-message', ({ level, message, sourceId, lineNumber }) => {
      if (level === 'error') console.log(`Fehler im Fenster: ${message} (${sourceId}:${lineNumber})`)
    })
    window.loadURL(devUrl)
  } else {
    window.loadFile(join(import.meta.dirname, '../renderer/index.html'))
  }
}

// Nur eine laufende App, sonst würden sich zwei Fenster die Sicherungskopie überschreiben
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', (_event, argv, directory) => {
    const window = BrowserWindow.getAllWindows()[0]
    if (window?.isMinimized()) window.restore()
    window?.focus()
    requestOpen(argv, directory)
  })

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
    registerFileHandlers()
    registerExtraHandlers()
    requestOpen(process.argv, process.cwd())
    createWindow()
    registerUpdates()
  })
}

app.on('window-all-closed', () => (restartForUpdate() ? installUpdate() : app.quit()))
