import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Button, ErrorText, Field, Input, Page, TextArea } from '../../components/ui'
import { resizePhoto } from '../../lib/photo'
import { useData } from '../../store/data'
import type { Friend } from '../../types'
import { Avatar } from './Avatar'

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

  if (id && !existing) return <Page title="Not found"><p>That friend doesn't exist.</p></Page>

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
    <Page title={existing ? 'Edit friend' : 'New friend'}>
      <form onSubmit={save}>
        <div className="mb-4 flex items-center gap-3">
          <Avatar name={name} photo={photo} size={72} />
          <div className="space-y-1">
            <input type="file" accept="image/*" aria-label="Photo" onChange={(e) => onPhoto(e.target.files?.[0])} className="block text-sm" />
            {photo && <Button type="button" variant="ghost" onClick={() => setPhoto(undefined)}>Remove photo</Button>}
          </div>
        </div>
        <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} autoFocus={!existing} /></Field>
        <Field label="Nickname"><Input value={nickname} onChange={(e) => setNickname(e.target.value)} /></Field>
        <Field label="Birthday">
          <Input type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} />
        </Field>
        <label className="-mt-1 mb-3 flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4" checked={yearUnknown} onChange={(e) => setYearUnknown(e.target.checked)} />
          I don't know the year
        </label>
        <Field label="How we met"><TextArea value={howWeMet} onChange={(e) => setHowWeMet(e.target.value)} /></Field>

        <h2 className="mb-2 text-sm font-medium">Custom fields</h2>
        {fields.map((f, i) => (
          <div key={i} className="mb-2 flex gap-2">
            <Input placeholder="Label" aria-label={`Field ${i + 1} label`} value={f.label} onChange={(e) => setFields(fields.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
            <Input placeholder="Value" aria-label={`Field ${i + 1} value`} value={f.value} onChange={(e) => setFields(fields.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
            <Button type="button" variant="ghost" aria-label={`Remove field ${i + 1}`} onClick={() => setFields(fields.filter((_, j) => j !== i))}>✕</Button>
          </div>
        ))}
        <Button type="button" variant="ghost" onClick={() => setFields([...fields, { label: '', value: '' }])}>+ Add field</Button>

        <ErrorText>{error}</ErrorText>
        <div className="mt-4 flex gap-2">
          <Button type="submit" disabled={busy}>Save</Button>
          <Button type="button" variant="secondary" onClick={() => nav(-1)}>Cancel</Button>
        </div>
      </form>
    </Page>
  )
}
