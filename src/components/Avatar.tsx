import { cx } from './ui'

/** honey, sage, coral, lavender — chosen by a stable hash of the friend id so a friend keeps their colour. */
const tints = [
  'bg-honey-soft text-honey',
  'bg-sage-soft text-sage',
  'bg-primary-soft text-primary-dark',
  'bg-lavender-soft text-lavender',
]

export function tintFor(key: string) {
  let h = 0
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0
  return tints[Math.abs(h) % tints.length]!
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  const first = [...parts[0]!][0] ?? ''
  const last = parts.length > 1 ? [...parts[parts.length - 1]!][0] ?? '' : ''
  return (first + last).toUpperCase()
}

/** Friend avatar: photo if present, otherwise initials on a soft tint. `ring` = white 4px ring + card shadow. */
export function Avatar({ id, name, photo, size = 48, ring, className }: {
  id?: string; name: string; photo?: string; size?: number; ring?: boolean; className?: string
}) {
  const style = { width: size, height: size }
  const base = cx('shrink-0 rounded-pill', ring && 'border-4 border-surface shadow-card', className)
  if (photo) return <img src={photo} alt="" style={style} className={cx(base, 'object-cover')} />
  return (
    <span
      aria-hidden
      style={{ ...style, fontSize: Math.round(size / 2.8) }}
      className={cx(base, 'flex items-center justify-center font-semibold', tintFor(id || name))}
    >
      {initials(name)}
    </span>
  )
}
