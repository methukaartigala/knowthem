import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Camera, Plus, X } from 'lucide-react'
import { BottomActions, Button, ErrorText, Field, Input, Page, Screen, TopBar } from '../../components/ui'
import { resizePhoto } from '../../lib/photo'
import { useData } from '../../store/data'
import type { Friend } from '../../types'

export function FriendForm() {
  const { id } = useParams()
  const nav = useNavigate()
  const existing = useData((s) => s.friends.find((f) => f.id === id))
  const put = useData((s) => s.put)

  const [name, setName] = useState(existing?.name ?? '')
  const [nickname, setNickname] = useState(existing?.nickname ?? '')
  const [howWeMet, setHowWeMet] = useState(existing?.howWeMet ?? '')
  const [photo, setPhoto] = useState(existing?.photo)
  const [yearUnknown, setYearUnknown] = useState(existing?.birthday?.startsWith('--') ?? false)
  const [birthday, setBirthday] = useState(existing?.birthday?.replace(/^--/, '2000-') ?? '')
  const [fields, setFields] = useState(existing?.customFields ?? [])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (id && !existing) return <Page title="Not found"><p className="text-ink-muted">That friend doesn't exist.</p></Page>

  async function onPhoto(file?: File) {
    if (!file) return
    setError('')
    try { setPhoto(await resizePhoto(file)) } catch (e) { setError(e instanceof Error ? e.message : 'Could not use that photo.') }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError('Please enter a name.')
    setBusy(true)
    const friend: Friend = {
      id: existing?.id ?? crypto.randomUUID(),
      createdAt: existing?.createdAt ?? Date.now(),
      name: name.trim(),
      nickname: nickname.trim() || undefined,
      howWeMet: howWeMet.trim() || undefined,
      photo,
      birthday: birthday ? (yearUnknown ? `--${birthday.slice(5)}` : birthday) : undefined,
      customFields: fields.filter((f) => f.label.trim() || f.value.trim()),
    }
    await put('friend', friend)
    nav(`/friends/${friend.id}`, { replace: true })
  }

  return (
    <Screen as="form" onSubmit={save}>
      <TopBar onBack={() => nav(-1)} back="close" backLabel="Cancel" right={<span className="w-6" />}>
        <h1 className="text-center text-heading">{existing ? 'Edit friend' : 'New friend'}</h1>
      </TopBar>

      <div className="mt-6 flex flex-col items-center text-center">
        <label className="press relative flex size-26 cursor-pointer items-center justify-center overflow-hidden rounded-pill border-[1.5px] border-dashed border-border bg-surface-warm text-ink-muted focus-within:border-primary">
          {photo ? <img src={photo} alt="" className="size-full object-cover" /> : <Camera size={32} aria-hidden />}
          <input type="file" accept="image/*" aria-label="Photo" onChange={(e) => onPhoto(e.target.files?.[0])} className="absolute inset-0 cursor-pointer opacity-0" />
        </label>
        {photo ? (
          <Button variant="link" onClick={() => setPhoto(undefined)}>Remove photo</Button>
        ) : (
          <span className="mt-2.5 text-label text-primary-dark" aria-hidden>Add a photo</span>
        )}
        <p className="mt-1.5 text-caption text-ink-muted">Resized and encrypted on your phone</p>
      </div>

      <div className="mt-6 space-y-4">
        <Field label="Name"><Input value={name} placeholder="Kasun Perera" onChange={(e) => setName(e.target.value)} autoFocus={!existing} /></Field>
        <Field label="Nickname"><Input value={nickname} placeholder="Kasa" onChange={(e) => setNickname(e.target.value)} /></Field>
        <div>
          <Field label="Birthday">
            <Input type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} />
          </Field>
          <label className="mt-2 flex items-center gap-2 text-caption text-ink-muted">
            <input type="checkbox" className="size-4 accent-primary" checked={yearUnknown} onChange={(e) => setYearUnknown(e.target.checked)} />
            I don't know the year
          </label>
        </div>
        <Field label="How you met"><Input value={howWeMet} placeholder="University, first year" onChange={(e) => setHowWeMet(e.target.value)} /></Field>

        {fields.map((f, i) => (
          <div key={i} className="flex items-center gap-2">
            <Input placeholder="Label" aria-label={`Field ${i + 1} label`} className="flex-[2]" value={f.label} onChange={(e) => setFields(fields.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
            <Input placeholder="Value" aria-label={`Field ${i + 1} value`} className="flex-[3]" value={f.value} onChange={(e) => setFields(fields.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
            <button type="button" aria-label={`Remove field ${i + 1}`} onClick={() => setFields(fields.filter((_, j) => j !== i))} className="flex size-11 shrink-0 items-center justify-center text-ink-faint">
              <X size={20} />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => setFields([...fields, { label: '', value: '' }])}
          className="press flex h-12.75 w-full items-center gap-2.5 rounded-sm border-[1.5px] border-dashed border-border px-4.5 text-label text-primary-dark"
        >
          <Plus size={20} aria-hidden /> Add a field — e.g. “coffee order”
        </button>
      </div>

      <BottomActions>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy}>{existing ? 'Save changes' : 'Save friend'}</Button>
      </BottomActions>
    </Screen>
  )
}
