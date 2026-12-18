import { FlaskConical, Heart, ShieldCheck } from 'lucide-react'
import { Button, ErrorText, Notice, Screen } from '../../components/ui'
import { useSession } from '../../store/session'

/** Decorative only: made-up initials, not real friends. */
const heroAvatars = [
  { initials: 'KP', size: 96, left: 40, top: 60, tint: 'bg-honey-soft text-honey' },
  { initials: 'NS', size: 84, left: 206, top: 46, tint: 'bg-sage-soft text-sage' },
  { initials: 'DF', size: 72, left: 60, top: 190, tint: 'bg-lavender-soft text-lavender' },
  { initials: 'AJ', size: 104, left: 180, top: 168, tint: 'bg-primary-soft text-primary-dark' },
]

export function SignIn() {
  const { signIn, error } = useSession()
  return (
    <Screen>
      <div aria-hidden className="relative mx-auto h-75 w-[342px] max-w-full">
        <span className="absolute top-5 left-1/2 size-65 -translate-x-1/2 rounded-pill bg-primary-soft" />
        {heroAvatars.map((a) => (
          <span
            key={a.initials}
            style={{ width: a.size, height: a.size, left: a.left, top: a.top, fontSize: Math.round(a.size / 2.8) }}
            className={`absolute flex items-center justify-center rounded-pill border-4 border-surface font-semibold shadow-card ${a.tint}`}
          >
            {a.initials}
          </span>
        ))}
        <span className="absolute top-31 left-1/2 flex size-13 -translate-x-1/2 items-center justify-center rounded-pill bg-primary text-on-primary shadow-card">
          <Heart size={24} />
        </span>
      </div>

      <p className="mt-7 text-label text-primary-dark">KnowThem</p>
      <h1 className="mt-1 font-serif text-display">Know the people <span className="whitespace-nowrap">you love</span></h1>
      <p className="mt-3 text-ink-muted">
        Keep the little things about your friends, learn more each day, and see how well you really know them.
      </p>

      <div className="mt-auto pt-8">
        <Notice tone="honey" icon={<FlaskConical size={20} />} className="mb-4 [&_div]:text-ink">
          <strong className="font-semibold">Demo</strong> — please don't store real personal data.
        </Notice>
        <ErrorText>{error}</ErrorText>
        <Button variant="google" onClick={signIn}>Continue with Google</Button>
        <Notice tone="sage" icon={<ShieldCheck size={20} />} className="mt-4">
          Everything is encrypted on your device. We can't read it — not even Google.
        </Notice>
      </div>
    </Screen>
  )
}
