import { useEffect } from 'react'
import { useSession } from '../store/session'

/** Locks the vault after `minutes` of no interaction, and when the page is being closed/hidden for good. */
export function useAutoLock(minutes: number) {
  const lock = useSession((s) => s.lock)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>
    const reset = () => {
      clearTimeout(t)
      t = setTimeout(lock, Math.max(1, minutes) * 60_000)
    }
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }))
    window.addEventListener('pagehide', lock)
    reset()
    return () => {
      clearTimeout(t)
      events.forEach((e) => window.removeEventListener(e, reset))
      window.removeEventListener('pagehide', lock)
    }
  }, [minutes, lock])
}
