import { useEffect, useState } from 'react'

export function useRecentFiles() {
  const [files, setFiles] = useState<string[]>([])

  useEffect(() => {
    void window.api.recentFiles().then(setFiles)
  }, [])

  return files
}
