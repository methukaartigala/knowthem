export function ConfigMissing({ keys }: { keys: string[] }) {
  return (
    <main className="mx-auto max-w-md px-gutter pt-top">
      <h1 className="mb-2 font-serif text-title">Firebase isn't set up yet</h1>
      <p className="mb-4 text-ink-muted">
        The app can't connect to Firebase because some settings are missing. Copy{' '}
        <code>.env.example</code> to <code>.env.local</code>, fill in the values from the Firebase
        console, then restart the dev server.
      </p>
      <p className="mb-1 text-label">Missing:</p>
      <ul className="list-disc pl-6 text-label font-normal">
        {keys.map((k) => (
          <li key={k}>
            <code>{k}</code>
          </li>
        ))}
      </ul>
    </main>
  )
}
