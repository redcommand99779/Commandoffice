import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { tr, unsavedQuestion } from './language'

// Je Programm ein eigenes Dateiformat und eine eigene Sicherungskopie
const kinds = {
  script: { format: 'commandoffice-document', version: 2, extension: 'codoc', name: 'Commandoffice-Dokument', file: 'Dokument', draft: 'draft.json' },
  matrix: { format: 'commandoffice-matrix', version: 1, extension: 'comatrix', name: 'Commandoffice-Tabelle', file: 'Tabelle', draft: 'draft-matrix.json' }
}
type Kind = keyof typeof kinds
const kindOf = (value: unknown): Kind => (value === 'matrix' ? 'matrix' : 'script')
const kindOfPath = (path: string): Kind => (/\.comatrix$/i.test(path) ? 'matrix' : 'script')
const filtersFor = (list: Kind[]) => [
  ...(list.length > 1 ? [{ name: 'Commandoffice', extensions: list.map((kind) => kinds[kind].extension) }] : []),
  ...list.map((kind) => ({ name: tr(kinds[kind].name), extensions: [kinds[kind].extension] }))
]

// Die Oberfläche darf nur Dateien lesen und überschreiben, die du selbst gewählt hast.
const allowed = new Set<string>()

const recentPath = () => join(app.getPath('userData'), 'recent.json')
const draftPath = (kind: Kind) => join(app.getPath('userData'), kinds[kind].draft)

// Schreibzugriffe laufen nacheinander, damit sie sich nicht überholen
let queue: Promise<unknown> = Promise.resolve()
function inOrder<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task)
  queue = result.catch(() => {})
  return result
}

// Erst in eine Nebendatei schreiben, damit ein Absturz das Dokument nicht zerstört
async function writeSafe(path: string, text: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true })
  const temp = `${path}.tmp`
  await writeFile(temp, text, 'utf8')
  try {
    await rename(temp, path)
  } catch {
    // Kann passieren, wenn z. B. OneDrive die Datei gerade festhält
    await writeFile(path, text, 'utf8')
    await rm(temp, { force: true })
  }
}

async function readJson(path: string): Promise<any> {
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  } catch {
    return null
  }
}

async function readRecent(): Promise<string[]> {
  const list = await readJson(recentPath())
  return Array.isArray(list) ? list.filter((entry) => typeof entry === 'string') : []
}

async function addRecent(path: string): Promise<void> {
  const list = [path, ...(await readRecent()).filter((entry) => entry !== path)]
  await writeSafe(recentPath(), JSON.stringify(list.slice(0, 8)))
}

// Eine per Doppelklick gewählte Datei wartet hier, bis die Oberfläche sie abholt
let requested: string | null = null

/** Sucht im Programmaufruf nach einem Dokument, das Windows zum Öffnen übergeben hat */
export function requestOpen(argv: string[], directory: string): void {
  const file = argv.slice(1).find((arg) => !arg.startsWith('-') && /\.(codoc|comatrix)$/i.test(arg))
  if (!file) return
  const path = resolve(directory, file)
  if (!existsSync(path)) return
  requested = path
  allowed.add(path)
  BrowserWindow.getAllWindows()[0]?.webContents.send('file:open-requested')
}

export function registerFileHandlers(): void {
  const windowOf = (event: Electron.IpcMainInvokeEvent) => BrowserWindow.fromWebContents(event.sender)!

  ipcMain.handle('file:pick', async (event, kind?: string) => {
    const filters = filtersFor(kind ? [kindOf(kind)] : ['script', 'matrix'])
    const result = await dialog.showOpenDialog(windowOf(event), { filters, properties: ['openFile'] })
    if (result.canceled) return null
    allowed.add(result.filePaths[0])
    return result.filePaths[0]
  })

  ipcMain.handle('file:open-request', () => {
    const path = requested
    requested = null
    return path
  })

  ipcMain.handle('file:read', (_event, path: string) =>
    inOrder(async () => {
      if (!allowed.has(path)) throw new Error('Kein Zugriff')
      const data = JSON.parse(await readFile(path, 'utf8'))
      if (data?.format !== kinds[kindOfPath(path)].format) throw new Error('Keine Commandoffice-Datei')
      await addRecent(path)
      return { content: data.content, page: data.page ?? null }
    })
  )

  ipcMain.handle('file:save', async (event, path: string | null, doc: { content: unknown; page: unknown; kind?: string }, saveAs: boolean) => {
    const kind = kindOf(doc.kind)
    const { format, version, extension, file: defaultName } = kinds[kind]
    // Nie ein Dokument mit einer Tabelle überschreiben oder umgekehrt
    let target = !saveAs && path && allowed.has(path) && kindOfPath(path) === kind ? path : null
    if (!target) {
      const result = await dialog.showSaveDialog(windowOf(event), {
        filters: filtersFor([kind]),
        defaultPath: path ?? join(app.getPath('documents'), `${tr(defaultName)}.${extension}`)
      })
      if (result.canceled || !result.filePath) return null
      target = result.filePath
      allowed.add(target)
    }
    const file = target
    await inOrder(async () => {
      await writeSafe(file, JSON.stringify({ format, version, content: doc.content, page: doc.page }))
      await addRecent(file)
    })
    return file
  })

  ipcMain.handle('file:recent', () =>
    inOrder(async () => {
      const list = (await readRecent()).filter((path) => existsSync(path))
      list.forEach((path) => allowed.add(path))
      return list
    })
  )

  // Größe und Änderungsdatum für die Seite „Info“. Nur für Dateien, die du selbst gewählt hast.
  ipcMain.handle('file:info', async (_event, path: string) => {
    if (typeof path !== 'string' || !allowed.has(path)) return null
    try {
      const info = await stat(path)
      return { size: info.size, modified: info.mtimeMs }
    } catch {
      return null
    }
  })

  ipcMain.handle('file:reveal', (_event, path: string) => {
    if (typeof path === 'string' && allowed.has(path) && existsSync(path)) shell.showItemInFolder(path)
  })

  // Sicherungskopie für ungespeicherte Änderungen
  ipcMain.handle('draft:write', (_event, path: string | null, doc: { content: unknown; page: unknown; kind?: string }) =>
    inOrder(() =>
      writeSafe(draftPath(kindOf(doc.kind)), JSON.stringify({ path: path && allowed.has(path) ? path : null, content: doc.content, page: doc.page }))
    )
  )

  ipcMain.handle('draft:read', (_event, kind?: string) =>
    inOrder(async () => {
      const draft = await readJson(draftPath(kindOf(kind)))
      if (!draft?.content) return null
      if (typeof draft.path === 'string') allowed.add(draft.path)
      return draft as { path: string | null; content: object; page: object | null }
    })
  )

  ipcMain.handle('draft:delete', (_event, kind?: string) => inOrder(() => rm(draftPath(kindOf(kind)), { force: true })))

  ipcMain.handle('dialog:unsaved', async (event, name: string) => {
    const { response } = await dialog.showMessageBox(windowOf(event), {
      type: 'warning',
      message: unsavedQuestion(name),
      buttons: [tr('Speichern'), tr('Nicht speichern'), tr('Abbrechen')],
      defaultId: 0,
      cancelId: 2,
      noLink: true
    })
    return (['save', 'discard', 'cancel'] as const)[response]
  })

  ipcMain.handle('dialog:error', async (event, message: string) => {
    await dialog.showMessageBox(windowOf(event), { type: 'error', message })
  })

  ipcMain.handle('dialog:info', async (event, message: string) => {
    await dialog.showMessageBox(windowOf(event), { type: 'info', message })
  })
}
