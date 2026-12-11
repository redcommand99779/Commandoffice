// Erzeugt resources/icon.png und resources/icon.ico aus resources/icon.svg.
// Aufruf: npx electron scripts/make-icons.mjs
import { app, BrowserWindow } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..', 'resources')
const svg = readFileSync(join(root, 'icon.svg'), 'utf8')
const sizes = [16, 32, 48, 64, 128, 256]

app.setPath('userData', join(tmpdir(), 'commandoffice-icons'))

// Gezeichnet wird auf einer Leinwand im Hintergrundfenster. Das braucht keinen sichtbaren Bildschirm.
async function render(window, size) {
  const url = await window.webContents.executeJavaScript(`new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = ${size}
      canvas.getContext('2d').drawImage(image, 0, 0, ${size}, ${size})
      resolve(canvas.toDataURL('image/png'))
    }
    image.onerror = reject
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(${JSON.stringify(svg)})
  })`)
  return Buffer.from(url.split(',')[1], 'base64')
}

// ICO: Kopf, ein Eintrag je Größe, danach die PNG-Daten
function toIco(pngs) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(pngs.length, 4)
  const entries = Buffer.alloc(16 * pngs.length)
  let offset = 6 + entries.length
  pngs.forEach(({ size, data }, i) => {
    const at = i * 16
    entries.writeUInt8(size === 256 ? 0 : size, at)
    entries.writeUInt8(size === 256 ? 0 : size, at + 1)
    entries.writeUInt16LE(1, at + 4)
    entries.writeUInt16LE(32, at + 6)
    entries.writeUInt32LE(data.length, at + 8)
    entries.writeUInt32LE(offset, at + 12)
    offset += data.length
  })
  return Buffer.concat([header, entries, ...pngs.map((p) => p.data)])
}

async function main() {
  const window = new BrowserWindow({ show: false })
  await window.loadURL('about:blank')
  const pngs = []
  for (const size of sizes) pngs.push({ size, data: await render(window, size) })
  window.destroy()
  writeFileSync(join(root, 'icon.png'), pngs.at(-1).data)
  writeFileSync(join(root, 'icon.ico'), toIco(pngs))
  console.log('Symbole geschrieben:', sizes.join(', '))
}

// Nicht mit await auf "ready" warten: Electron meldet "ready" erst, wenn das Hauptmodul durchgelaufen ist
app.whenReady().then(main).catch((error) => console.error(error)).finally(() => app.quit())
