import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'

// Sicherheitsrichtlinie der Oberfläche: Skripte nur aus dem Programm selbst.
// Bilder aus eingefügten Webseiten (https) bleiben sichtbar, blob: braucht die Druckvorschau.
export function contentSecurityPolicy(): Plugin {
  return {
    name: 'content-security-policy',
    transformIndexHtml(_html, context) {
      // Nur der Entwicklungsserver braucht ein eingebettetes Skript (für das Neuladen bei Änderungen)
      const scripts = context.server ? "'self' 'unsafe-inline'" : "'self'"
      const policy = [
        "default-src 'self'",
        `script-src ${scripts}`,
        // Schriftfarben, Formen und die Seiteneinrichtung stehen als Stil direkt im Dokument
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob: https:",
        "frame-src blob:",
        "object-src 'self' blob:",
        "base-uri 'none'",
        "form-action 'none'"
      ].join('; ')
      return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' }]
    }
  }
}

export default defineConfig({
  main: {},
  preload: {
    // Das abgeschottete Fenster kann nur CommonJS-Preloads laden
    build: {
      rollupOptions: {
        output: { format: 'cjs', entryFileNames: '[name].cjs' }
      }
    }
  },
  renderer: {
    plugins: [react(), contentSecurityPolicy()]
  }
})
