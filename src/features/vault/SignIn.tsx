import { Button, ErrorText } from '../../components/ui'
import { useSession } from '../../store/session'

export function SignIn() {
  const { signIn, error } = useSession()
  return (
    <main className="mx-auto max-w-md p-6 pt-16">
      <h1 className="mb-2 text-3xl font-semibold">Circle</h1>
      <p className="mb-6 text-slate-600 dark:text-slate-300">
        A private place for what you know about your friends. Everything is encrypted on your device before it is
        saved — not even the server can read it.
      </p>
      <ErrorText>{error}</ErrorText>
      <Button onClick={signIn} className="w-full">Sign in with Google</Button>
      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
        Google only tells us who you are. Your data is locked with a separate passphrase that Google never sees.
      </p>
    </main>
  )
}
