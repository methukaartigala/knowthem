import { House, Plus, Sparkle, User } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { cx } from './ui'

const tabs = [
  { to: '/', label: 'Friends', icon: House, end: true },
  { to: '/today', label: 'Today', icon: Sparkle },
  { to: '/friends/new', label: 'Add', icon: Plus },
  { to: '/settings', label: 'Me', icon: User },
]

/** Fixed bottom navigation, 84px tall including the 20px safe-area padding. */
export function TabBar() {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-surface pb-[max(20px,env(safe-area-inset-bottom))]"
    >
      <div className="mx-auto flex h-16 max-w-md items-center">
        {tabs.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cx('flex flex-1 flex-col items-center gap-1 text-caption transition-colors', isActive ? 'text-primary' : 'text-ink-faint')
            }
          >
            <Icon size={24} aria-hidden />
            {label}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
