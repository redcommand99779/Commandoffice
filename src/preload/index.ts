import { contextBridge, ipcRenderer } from 'electron'

// Text und Seiteneinstellungen eines Dokuments. Die Seiteneinstellungen fehlen in älteren Dateien.
export type StoredDocument = { content: object; page: object | null; kind?: Kind }
export type Kind = 'script' | 'matrix'

// Ort des Rechtsklicks und, bei einem falsch geschriebenen Wort, das Wort mit Vorschlägen
export type ContextInfo = { x: number; y: number; word: string; suggestions: string[] }

// Das ist alles, was die Oberfläche vom Computer benutzen darf
const api = {
  pickFile: (kind?: Kind): Promise<string | null> => ipcRenderer.invoke('file:pick', kind),
  readFile: (path: string): Promise<StoredDocument> => ipcRenderer.invoke('file:read', path),
  saveFile: (path: string | null, doc: StoredDocument, saveAs: boolean): Promise<string | null> =>
    ipcRenderer.invoke('file:save', path, doc, saveAs),
  takeOpenRequest: (): Promise<string | null> => ipcRenderer.invoke('file:open-request'),
  onOpenRequest: (callback: () => void): (() => void) => {
    const listener = () => callback()
    ipcRenderer.on('file:open-requested', listener)
    return () => ipcRenderer.removeListener('file:open-requested', listener)
  },
  recentFiles: (): Promise<string[]> => ipcRenderer.invoke('file:recent'),
  fileInfo: (path: string): Promise<{ size: number; modified: number } | null> => ipcRenderer.invoke('file:info', path),
  revealFile: (path: string): Promise<void> => ipcRenderer.invoke('file:reveal', path),
  exportFile: (kind: 'txt' | 'html' | 'csv', name: string, data: string): Promise<string | null> =>
    ipcRenderer.invoke('file:export', kind, name, data),

  writeDraft: (path: string | null, doc: StoredDocument): Promise<void> =>
    ipcRenderer.invoke('draft:write', path, doc),
  readDraft: (kind?: Kind): Promise<(StoredDocument & { path: string | null }) | null> => ipcRenderer.invoke('draft:read', kind),
  deleteDraft: (kind?: Kind): Promise<void> => ipcRenderer.invoke('draft:delete', kind),

  askUnsaved: (name: string): Promise<'save' | 'discard' | 'cancel'> => ipcRenderer.invoke('dialog:unsaved', name),
  showError: (message: string): Promise<void> => ipcRenderer.invoke('dialog:error', message),
  showInfo: (message: string): Promise<void> => ipcRenderer.invoke('dialog:info', message),

  pickImage: (): Promise<string | null> => ipcRenderer.invoke('image:pick'),
  edit: (action: 'cut' | 'copy' | 'paste' | 'pasteText'): Promise<void> => ipcRenderer.invoke('edit:do', action),
  addToDictionary: (word: string): Promise<void> => ipcRenderer.invoke('spell:add', word),
  onContextMenu: (callback: (info: ContextInfo) => void): (() => void) => {
    const listener = (_event: unknown, info: ContextInfo) => callback(info)
    ipcRenderer.on('context-menu', listener)
    return () => ipcRenderer.removeListener('context-menu', listener)
  },
  setSpellLanguage: (code: string): Promise<void> => ipcRenderer.invoke('spell:language', code),
  setUiLanguage: (code: 'de' | 'en'): Promise<void> => ipcRenderer.invoke('ui:language', code),
  setUiZoom: (factor: number): Promise<void> => ipcRenderer.invoke('ui:zoom', factor),
  appVersion: (): Promise<string> => ipcRenderer.invoke('app:version'),
  checkUpdate: (): Promise<{ status: 'development' | 'current' | 'loading' | 'ready' | 'failed'; version?: string }> => ipcRenderer.invoke('update:check'),
  keepWindow: (): void => ipcRenderer.send('update:keep'),
  openLink: (url: string): Promise<void> => ipcRenderer.invoke('link:open', url),
  print: (): Promise<void> => ipcRenderer.invoke('print:paper'),
  printPreview: (): Promise<Uint8Array> => ipcRenderer.invoke('print:preview'),
  exportPdf: (name: string): Promise<void> => ipcRenderer.invoke('print:pdf', name),

  setDirty: (dirty: boolean): void => ipcRenderer.send('window:dirty', dirty),
  closeWindow: (): void => ipcRenderer.send('window:close'),
  onCloseRequest: (callback: () => void): (() => void) => {
    const listener = () => callback()
    ipcRenderer.on('window:close-requested', listener)
    return () => ipcRenderer.removeListener('window:close-requested', listener)
  }
}

export type Api = typeof api

contextBridge.exposeInMainWorld('api', api)
