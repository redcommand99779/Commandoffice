// Das Fenster fragt beim Schließen nach, sobald eines der Programme Ungespeichertes hat
const dirty = new Set<string>()

export function reportDirty(program: 'script' | 'matrix', on: boolean) {
  if (on) dirty.add(program)
  else dirty.delete(program)
  window.api.setDirty(dirty.size > 0)
}
