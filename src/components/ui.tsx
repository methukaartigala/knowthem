import type {
  ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes,
} from 'react'
import { ChevronLeft, X } from 'lucide-react'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

// ── Button ──────────────────────────────────────────────────────────────────

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'google' | 'danger' | 'link'

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: 'md' | 'sm' }) {
  return (
    <button
      type="button"
      {...p}
      className={cx(
        'press inline-flex items-center justify-center gap-2.5 text-body font-semibold disabled:opacity-45',
        variant !== 'link' && (size === 'md' ? 'h-13 w-full rounded-md px-4' : 'h-9.5 rounded-sm px-3.5 text-label'),
        variant === 'primary' && 'bg-primary text-on-primary',
        variant === 'secondary' && 'bg-primary-soft text-primary-dark',
        variant === 'ghost' && 'border-[1.5px] border-border bg-transparent text-ink',
        variant === 'google' && 'border-[1.5px] border-border bg-surface text-ink',
        variant === 'danger' && 'bg-primary-dark text-on-primary',
        variant === 'link' && 'min-h-11 px-1 text-label whitespace-nowrap text-primary-dark',
        className,
      )}
    >
      {variant === 'google' && <GoogleLogo />}
      {children}
    </button>
  )
}

/** Google's "G" mark, as required on "Continue with Google" buttons. */
function GoogleLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

// ── Input ───────────────────────────────────────────────────────────────────

const fieldCls =
  'w-full rounded-sm border-[1.5px] border-border bg-surface px-4 text-body text-ink outline-none transition-colors focus:border-primary aria-invalid:border-primary-dark'

/** Label · 8 · field · 8 · helper. Wraps the field in a <label> so it is named by the label text. */
export function Field({ label, children, hint, error, className }: {
  label: ReactNode; children: ReactNode; hint?: ReactNode; error?: boolean; className?: string
}) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-2 block text-label text-ink">{label}</span>
      {children}
      {hint && <span className={cx('mt-2 block text-caption', error ? 'text-primary-dark' : 'text-ink-muted')}>{hint}</span>}
    </label>
  )
}

export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => (
  <input {...p} className={cx(fieldCls, 'h-13', className)} />
)
export const TextArea = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea rows={3} {...p} className={cx(fieldCls, 'py-3.5', className)} />
)
export const Select = ({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => (
  <select {...p} className={cx(fieldCls, 'h-13', className)} />
)

// ── Chip ────────────────────────────────────────────────────────────────────

export type Tone = 'primary' | 'sage' | 'honey' | 'lavender' | 'neutral'

export const toneCls: Record<Tone, string> = {
  primary: 'bg-primary-soft text-primary-dark',
  sage: 'bg-sage-soft text-sage',
  honey: 'bg-honey-soft text-honey',
  lavender: 'bg-lavender-soft text-lavender',
  neutral: 'bg-surface-warm text-ink-muted',
}

export const Chip = ({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) => (
  <span className={cx('inline-flex items-center rounded-pill px-3 py-1.5 text-label whitespace-nowrap', toneCls[tone], className)}>
    {children}
  </span>
)

/** A tappable chip for single-choice pickers. Unselected: white with a border; selected: sage. */
export function ChoiceChip({ selected, children, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { selected: boolean }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      {...p}
      className={cx(
        'press rounded-pill border-[1.5px] px-3.5 py-2 text-label',
        selected ? 'border-sage bg-sage text-white' : 'border-border bg-surface text-ink-muted',
        className,
      )}
    >
      {children}
    </button>
  )
}

// ── Surfaces ────────────────────────────────────────────────────────────────

export const Card = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cx('rounded-md bg-surface p-4 shadow-card', className)}>{children}</div>
)

export const ErrorText = ({ children }: { children?: ReactNode }) =>
  children ? <p role="alert" className="my-3 rounded-sm bg-primary-soft px-3.5 py-2.5 text-label text-primary-dark">{children}</p> : null

export const Notice = ({ tone, icon, children, className }: { tone: Tone; icon?: ReactNode; children: ReactNode; className?: string }) => (
  <div className={cx('flex items-start gap-2.5 rounded-sm px-3.5 py-3 text-caption', toneCls[tone], className)}>
    {icon && <span className="mt-px shrink-0">{icon}</span>}
    <div className="text-label font-normal">{children}</div>
  </div>
)

export const IconBadge = ({ children, round }: { children: ReactNode; round?: boolean }) => (
  <span className={cx('flex items-center justify-center bg-primary-soft text-primary-dark', round ? 'size-22 rounded-pill' : 'size-14 rounded-md')}>
    {children}
  </span>
)

export function ProgressTrack({ value, className, fill = 'bg-primary' }: { value: number; className?: string; fill?: string }) {
  return (
    <span className={cx('block h-1.5 overflow-hidden rounded-pill bg-surface-warm', className)}>
      <span className={cx('block h-full rounded-pill', fill)} style={{ width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` }} />
    </span>
  )
}

export function Segmented<T extends string>({ value, options, onChange }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void
}) {
  return (
    <div role="tablist" className="flex rounded-md bg-surface-warm p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'h-8.5 flex-1 rounded-sm text-label transition-colors',
            value === o.value ? 'bg-surface text-ink shadow-card' : 'text-ink-muted',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

// ── Layout ──────────────────────────────────────────────────────────────────

/** Full-height mobile column with the design's 24px side / 56px top padding. */
export const Screen = ({ children, className, as: Tag = 'main', ...p }: {
  children: ReactNode; className?: string; as?: 'main' | 'form' | 'section'; onSubmit?: (e: React.FormEvent<HTMLFormElement>) => void
}) => (
  <Tag {...p} className={cx('mx-auto flex min-h-dvh w-full max-w-md flex-col px-gutter pt-top pb-8.5', className)}>
    {children}
  </Tag>
)

/** Keeps the main action pinned to the bottom of the screen, even when the content scrolls. */
export const BottomActions = ({ children }: { children: ReactNode }) => (
  <div className="sticky bottom-0 -mx-gutter mt-auto bg-gradient-to-t from-bg from-80% px-gutter pt-4 pb-8.5 -mb-8.5">
    {children}
  </div>
)

export function TopBar({ onBack, back = 'back', backLabel = 'Back', children, right }: {
  onBack?: () => void; back?: 'back' | 'close'; backLabel?: string; children?: ReactNode; right?: ReactNode
}) {
  return (
    <div className="flex h-6 items-center gap-2">
      {onBack && (
        <button type="button" onClick={onBack} aria-label={backLabel} className="-m-2.5 flex size-11 shrink-0 items-center justify-center text-ink">
          {back === 'close' ? <X size={24} /> : <ChevronLeft size={24} />}
        </button>
      )}
      <div className="min-w-0 flex-1">{children}</div>
      {right}
    </div>
  )
}

/** Simple titled page used by the less-designed screens (settings, not-found). */
export const Page = ({ title, children, actions, eyebrow }: { title: string; children: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) => (
  <section className="mx-auto w-full max-w-md px-gutter pt-top pb-8">
    <div className="mb-5 flex items-end justify-between gap-2">
      <div>
        {eyebrow && <p className="text-label text-ink-muted">{eyebrow}</p>}
        <h1 className="font-serif text-title">{title}</h1>
      </div>
      {actions}
    </div>
    {children}
  </section>
)
