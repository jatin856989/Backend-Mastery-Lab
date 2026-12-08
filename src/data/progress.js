import { useEffect, useState } from 'react'
const KEY = 'bml-progress-v1'
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') } catch { return {} } }
const listeners = new Set()
export function useProgress() {
  const [p, setP] = useState(read)
  useEffect(() => { const f = () => setP(read()); listeners.add(f); return () => listeners.delete(f) }, [])
  const set = (id, status) => {
    const cur = read()
    if (!status) delete cur[id]; else cur[id] = status
    try { localStorage.setItem(KEY, JSON.stringify(cur)) } catch { /* ignore */ }
    listeners.forEach((f) => f())
  }
  return [p, set]
}
export const qid = (key, i) => `${key}-${i}`
