import { Outlet, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import { importQuizResponses } from '../features/quiz/importResponses'
import { useData } from '../store/data'
import { TabBar } from './TabBar'
import { useAutoLock } from './useAutoLock'

/** Routes that show the bottom tab bar. Full-screen flows (add/edit friend, profile, daily question) have their own top bar. */
const tabRoutes = new Set(['/', '/settings'])

export function Shell() {
  const { settings, syncError, undecryptable, resync } = useData()
  const { pathname } = useLocation()
  useAutoLock(settings.autoLockMinutes)

  useEffect(() => {
    const dark = settings.theme === 'dark' || (settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.classList.toggle('dark', dark)
  }, [settings.theme])

  useEffect(() => {
    // New quiz answers are picked up when the app opens and when the connection comes back. Offline just means later.
    const check = () => { void importQuizResponses().catch(() => {}) }
    const back = () => { void resync(); check() }
    check()
    window.addEventListener('online', back)
    return () => window.removeEventListener('online', back)
  }, [resync])

  const withTabs = tabRoutes.has(pathname)

  return (
    <div className={withTabs ? 'flex min-h-dvh flex-col pb-[84px]' : 'flex min-h-dvh flex-col'}>
      {syncError && (
        <p className="bg-honey-soft px-gutter py-2 text-center text-label font-normal text-ink" role="status">
          Offline or can't sync — your changes are saved on this device and will upload later.
        </p>
      )}
      {undecryptable > 0 && (
        <p className="bg-primary-soft px-gutter py-2 text-center text-label font-normal text-primary-dark" role="alert">
          {undecryptable} item(s) could not be decrypted and were skipped.
        </p>
      )}
      <div className="flex flex-1 flex-col"><Outlet /></div>
      {withTabs && <TabBar />}
    </div>
  )
}
