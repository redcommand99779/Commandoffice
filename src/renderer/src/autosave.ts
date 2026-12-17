// „Automatisch speichern“ gilt für alle Programme gemeinsam
import { useSyncExternalStore } from 'react'

const listeners = new Set<() => void>()

export const autoSaveOn = () => localStorage.getItem('autoSave') !== 'off'

export function setAutoSave(on: boolean) {
  localStorage.setItem('autoSave', on ? 'on' : 'off')
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const useAutoSave = () => useSyncExternalStore(subscribe, autoSaveOn)
