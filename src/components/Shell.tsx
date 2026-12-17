import { NavLink, Outlet } from 'react-router-dom'
import { useEffect } from 'react'
import { useData } from '../store/data'
import { useSession } from '../store/session'
import { useAutoLock } from './useAutoLock'

const tabs = [
  { to: '/', label: 'Friends', end: true },
  { to: '/today', label: 'Today' },
  { to: '/settings', label: 'Settings' },
]

export function Shell() {
  const { settings, syncError, undecryptable, resync } = useData()
  const lock = useSession((s) => s.lock)
  useAutoLock(settings.autoLockMinutes)

  useEffect(() => {
    const dark = settings.theme === 'dark' || (settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.classList.toggle('dark', dark)
  }, [settings.theme])

  useEffect(() => {
    window.addEventListener('online', resync)
    return () => window.removeEventListener('online', resync)
  }, [resync])

  return (
    <div className="flex min-h-dvh flex-col pb-16">
      {syncError && (
        <p className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900" role="status">
          Offline or can't sync — your changes are saved on this device and will upload later.
        </p>
      )}
      {undecryptable > 0 && (
        <p className="bg-red-100 px-4 py-2 text-center text-sm text-red-900" role="alert">
          {undecryptable} item(s) could not be decrypted and were skipped.
        </p>
      )}
      <div className="flex-1"><Outlet /></div>
      <nav className="fixed inset-x-0 bottom-0 flex border-t border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        {tabs.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.end}
            className={({ isActive }) =>
              `flex-1 py-3 text-center text-sm ${isActive ? 'font-semibold text-indigo-600 dark:text-indigo-300' : 'text-slate-500'}`
            }
          >
            {t.label}
          </NavLink>
        ))}
        <button onClick={lock} className="flex-1 py-3 text-center text-sm text-slate-500">Lock</button>
      </nav>
    </div>
  )
}
