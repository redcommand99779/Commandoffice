import { Extension, type Editor } from '@tiptap/react'
import { Plugin } from '@tiptap/pm/state'

const imageFiles = (data: DataTransfer | null) =>
  [...(data?.files ?? [])].filter((file) => file.type.startsWith('image/'))

function insertFiles(editor: Editor, files: File[], position?: number) {
  for (const file of files) {
    const reader = new FileReader()
    reader.onload = () => {
      const image = { type: 'image', attrs: { src: reader.result } }
      if (position === undefined) editor.commands.insertContent(image)
      else editor.commands.insertContentAt(position, image)
    }
    reader.readAsDataURL(file)
  }
}

/** Bilder aus der Zwischenablage oder per Ziehen einfügen, Links mit Strg+Klick öffnen. */
export const MediaEvents = Extension.create({
  name: 'mediaEvents',
  addProseMirrorPlugins() {
    const { editor } = this
    return [
      new Plugin({
        props: {
          handlePaste: (_view, event) => {
            const files = imageFiles(event.clipboardData)
            // Kommt auch Text mit (z. B. aus Word), wird ganz normal eingefügt
            if (!files.length || event.clipboardData?.getData('text/plain')) return false
            insertFiles(editor, files)
            return true
          },
          handleDrop: (view, event) => {
            const files = imageFiles(event.dataTransfer)
            if (!files.length) return false
            event.preventDefault()
            insertFiles(editor, files, view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos)
            return true
          },
          handleDOMEvents: {
            click: (_view, event) => {
              const link = event.ctrlKey && (event.target as HTMLElement).closest('a')
              if (!link) return false
              event.preventDefault()
              void window.api.openLink(link.href)
              return true
            }
          }
        }
      })
    ]
  }
})

/** Fragt nach einer Bilddatei und fügt sie an der Schreibmarke ein */
export async function insertImage(editor: Editor) {
  try {
    const src = await window.api.pickImage()
    if (src) editor.chain().focus().setImage({ src }).run()
  } catch {
    await window.api.showError('Das Bild konnte nicht eingefügt werden. Es darf höchstens 10 MB groß sein.')
  }
}
