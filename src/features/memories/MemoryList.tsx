import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button, Card, Chip, Field, Input, TextArea } from '../../components/ui'
import { today } from '../../lib/dates'
import { useData } from '../../store/data'
import type { Memory } from '../../types'

const fmt = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

export function MemoryList({ friendId }: { friendId: string }) {
  const memories = useData((s) => s.memories)
  const { put, remove } = useData()
  const [editing, setEditing] = useState<Memory | 'new' | null>(null)
  const mine = memories.filter((m) => m.friendId === friendId).sort((a, b) => b.date.localeCompare(a.date))

  return (
    <div>
      {!editing && (
        <button
          type="button"
          onClick={() => setEditing('new')}
          className="press mb-4 flex h-12.75 w-full items-center gap-2.5 rounded-sm border-[1.5px] border-dashed border-border px-4.5 text-label text-primary-dark"
        >
          <Plus size={20} aria-hidden /> Add memory
        </button>
      )}
      {editing && (
        <MemoryForm
          key={editing === 'new' ? 'new' : editing.id}
          initial={editing === 'new' ? undefined : editing}
          onCancel={() => setEditing(null)}
          onSave={async (m) => { await put('memory', { ...m, friendId }); setEditing(null) }}
        />
      )}
      {mine.length === 0 && !editing && <p className="py-4 text-center text-ink-muted">No memories yet.</p>}
      <ol className="ml-1.5 space-y-3 border-l-2 border-border pl-4">
        {mine.map((m) => (
          <li key={m.id} className="relative">
            <span aria-hidden className="absolute top-4 -left-[23px] size-3 rounded-pill border-2 border-bg bg-primary" />
            <div className="rounded-sm bg-surface p-3.5 shadow-card">
              <p className="text-caption text-ink-muted">{fmt(m.date)}</p>
              <p className="mt-0.5 text-body font-semibold">{m.title}</p>
              {m.note && <p className="mt-1 whitespace-pre-wrap text-ink-muted">{m.note}</p>}
              {m.tags.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">{m.tags.map((t) => <Chip key={t} tone="lavender">#{t}</Chip>)}</div>
              )}
              <div className="-mb-2 mt-1 flex gap-3">
                <Button variant="link" onClick={() => setEditing(m)}>Edit</Button>
                <Button variant="link" className="text-ink-muted!" onClick={() => confirm('Delete this memory?') && remove('memory', m.id)}>Delete</Button>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}

function MemoryForm({ initial, onSave, onCancel }: { initial?: Memory; onSave: (m: Memory) => void; onCancel: () => void }) {
  const [date, setDate] = useState(initial?.date ?? today())
  const [title, setTitle] = useState(initial?.title ?? '')
  const [note, setNote] = useState(initial?.note ?? '')
  const [tags, setTags] = useState(initial?.tags.join(', ') ?? '')
  return (
    <Card className="mb-4">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (!title.trim()) return
          onSave({
            id: initial?.id ?? crypto.randomUUID(), friendId: initial?.friendId ?? '', date, title: title.trim(), note,
            tags: tags.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean),
          })
        }}
      >
        <Field label="Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Note"><TextArea value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <Field label="Tags" hint="Separate with commas"><Input value={tags} onChange={(e) => setTags(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-2.5">
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button type="submit">Save memory</Button>
        </div>
      </form>
    </Card>
  )
}
