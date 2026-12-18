import { useEffect } from 'react'
import { useSession } from '../store/session'

const ACTIVITY = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const

/**
 * Locks the vault after `minutes` without interaction, and when the page is closed (pagehide).
 *
 * Uses wall-clock time, not just a timer: phones suspend background tabs and their timers, so a tab
 * left alone for an hour must lock as soon as it becomes visible again, before anything is shown.
 */
export function useAutoLock(minutes: number) {
  const lock = useSession((s) => s.lock)
  useEffect(() => {
    const limit = Math.max(1, minutes) * 60_000
    let last = Date.now()
    let timer: ReturnType<typeof setTimeout>

    const check = () => {
      clearTimeout(timer)
      const idle = Date.now() - last
      if (idle >= limit) lock()
      else timer = setTimeout(check, limit - idle)
    }
    const onActivity = () => {
      last = Date.now()
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') check()
    }

    ACTIVITY.forEach((e) => window.addEventListener(e, onActivity, { passive: true }))
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', check)
    window.addEventListener('pagehide', lock)
    check()
    return () => {
      clearTimeout(timer)
      ACTIVITY.forEach((e) => window.removeEventListener(e, onActivity))
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', check)
      window.removeEventListener('pagehide', lock)
    }
  }, [minutes, lock])
}
