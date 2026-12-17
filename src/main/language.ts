// Die Dialoge von Windows zeigt der Hauptprozess. Er übersetzt sie wie die Oberfläche.
let language = 'de'

const english: Record<string, string> = {
  'Commandoffice-Dokument': 'Commandoffice document',
  'Commandoffice-Tabelle': 'Commandoffice spreadsheet',
  Tabelle: 'Spreadsheet',
  Dokument: 'Document',
  'CSV-Datei': 'CSV file',
  Speichern: 'Save',
  'Nicht speichern': 'Do not save',
  Abbrechen: 'Cancel',
  Bilder: 'Pictures',
  Textdatei: 'Text file',
  Webseite: 'Web page',
  'Jetzt neu starten': 'Restart now',
  Später: 'Later'
}

export const setUiLanguage = (next: string) => (language = next === 'en' ? 'en' : 'de')

export const tr = (german: string) => (language === 'en' ? (english[german] ?? german) : german)

export const updateQuestion = (version: string) =>
  language === 'en' ? `Version ${version} is ready. Restart Commandoffice now?` : `Version ${version} ist bereit. Commandoffice jetzt neu starten?`

export const unsavedQuestion = (name: string) =>
  language === 'en' ? `Do you want to save the changes to “${name}”?` : `Möchtest du die Änderungen an „${name}“ speichern?`
