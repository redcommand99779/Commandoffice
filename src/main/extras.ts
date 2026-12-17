import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { readFile, stat, writeFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { setUiLanguage, tr } from './language'

const imageTypes: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp'
}

// Gedruckt wird immer in 100 %, auch wenn die Oberfläche größer oder kleiner gestellt ist
async function unzoomed<T>(contents: Electron.WebContents, action: () => Promise<T>): Promise<T> {
  const zoom = contents.getZoomFactor()
  if (zoom === 1) return action()
  contents.setZoomFactor(1)
  try {
    return await action()
  } finally {
    contents.setZoomFactor(zoom)
  }
}

const toPdf = (contents: Electron.WebContents) =>
  unzoomed(contents, () => contents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true }))

export function registerExtraHandlers(): void {
  const windowOf = (event: Electron.IpcMainInvokeEvent) => BrowserWindow.fromWebContents(event.sender)!

  // Bilder werden direkt ins Dokument eingebettet, damit die Datei alles enthält
  ipcMain.handle('image:pick', async (event) => {
    const result = await dialog.showOpenDialog(windowOf(event), {
      filters: [{ name: tr('Bilder'), extensions: Object.keys(imageTypes).map((ext) => ext.slice(1)) }],
      properties: ['openFile']
    })
    if (result.canceled) return null

    const path = result.filePaths[0]
    const type = imageTypes[extname(path).toLowerCase()]
    if (!type) throw new Error('Kein Bild')
    if ((await stat(path)).size > 10 * 1024 * 1024) throw new Error('Bild zu groß')
    return `data:${type};base64,${(await readFile(path)).toString('base64')}`
  })

  // Ausschneiden, Kopieren und Einfügen laufen über das Fenster, damit der Editor sie wie Strg+X/C/V behandelt
  ipcMain.handle('edit:do', (event, action: 'cut' | 'copy' | 'paste' | 'pasteText') => {
    const contents = event.sender
    if (action === 'cut') contents.cut()
    else if (action === 'copy') contents.copy()
    else if (action === 'paste') contents.paste()
    else if (action === 'pasteText') contents.pasteAndMatchStyle()
  })

  ipcMain.handle('spell:add', (event, word: string) => {
    if (typeof word === 'string' && word.length > 0 && word.length < 100) {
      event.sender.session.addWordToSpellCheckerDictionary(word)
    }
  })

  ipcMain.handle('spell:language', (event, code: string) => {
    if (['de-DE', 'en-US', 'en-GB', 'fr', 'es-ES', 'it-IT'].includes(code)) event.sender.session.setSpellCheckerLanguages([code])
  })

  ipcMain.handle('ui:language', (_event, code: string) => void setUiLanguage(code))

  ipcMain.handle('ui:zoom', (event, factor: number) => {
    if (factor >= 0.5 && factor <= 2) event.sender.setZoomFactor(factor)
  })

  ipcMain.handle('link:open', async (_event, url: string) => {
    if (/^(https?:|mailto:)/i.test(url)) await shell.openExternal(url)
  })

  ipcMain.handle(
    'print:paper',
    (event) => unzoomed(event.sender, () => new Promise<void>((resolve) => event.sender.print({ printBackground: true }, () => resolve())))
  )

  // Die Druckvorschau ist genau das PDF, das auch gedruckt würde
  ipcMain.handle('print:preview', (event) => toPdf(event.sender))

  const exportTypes = {
    txt: { name: 'Textdatei', extension: 'txt' },
    html: { name: 'Webseite', extension: 'html' },
    csv: { name: 'CSV-Datei', extension: 'csv' }
  } as const

  ipcMain.handle('file:export', async (event, kind: 'txt' | 'html' | 'csv', name: string, data: string) => {
    const type = exportTypes[kind]
    if (!type || typeof data !== 'string' || data.length > 50_000_000) return null
    const result = await dialog.showSaveDialog(windowOf(event), {
      filters: [{ name: tr(type.name), extensions: [type.extension] }],
      defaultPath: join(app.getPath('documents'), `${String(name).slice(0, 100)}.${type.extension}`)
    })
    if (result.canceled || !result.filePath) return null
    await writeFile(result.filePath, data, 'utf8')
    return result.filePath
  })

  ipcMain.handle('print:pdf', async (event, name: string) => {
    const result = await dialog.showSaveDialog(windowOf(event), {
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
      defaultPath: join(app.getPath('documents'), `${name}.pdf`)
    })
    if (result.canceled || !result.filePath) return

    const data = await toPdf(event.sender)
    await writeFile(result.filePath, data)
    await shell.openPath(result.filePath)
  })
}
