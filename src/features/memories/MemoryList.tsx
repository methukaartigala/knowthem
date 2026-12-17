import { useState } from 'react'
import { Button, Card, Field, Input, TextArea } from '../../components/ui'
import { today } from '../../lib/dates'
import { useData } from '../../store/data'
import type { Memory } from '../../types'

export function MemoryList({ friendId }: { friendId: string }) {
  const memories = useData((s) => s.memories)
  const { put, remove } = useData()
  const [editing, setEditing] = useState<Memory | 'new' | null>(null)
  const mine = memories.filter((m) => m.friendId === friendId).sort((a, b) => b.date.localeCompare(a.date))

  return (
    <div>
      <div className="mb-3 flex justify-between">
        <h2 className="text-lg font-semibold">Memories</h2>
        <Button variant="secondary" onClick={() => setEditing('new')}>Add memory</Button>
      </div>
      {editing && (
        <MemoryForm
          key={editing === 'new' ? 'new' : editing.id}
          initial={editing === 'new' ? undefined : editing}
          onCancel={() => setEditing(null)}
          onSave={async (m) => { await put('memory', { ...m, friendId }); setEditing(null) }}
        />
      )}
      {mine.length === 0 && !editing && <p className="text-slate-500">No memories yet.</p>}
      <ol className="space-y-2 border-l-2 border-indigo-200 pl-4 dark:border-slate-600">
        {mine.map((m) => (
          <li key={m.id}>
            <p className="text-xs text-slate-500">{m.date}</p>
            <p className="font-medium">{m.title}</p>
            {m.note && <p className="whitespace-pre-wrap text-sm">{m.note}</p>}
            {m.tags.length > 0 && <p className="text-xs text-indigo-600 dark:text-indigo-300">{m.tags.map((t) => `#${t}`).join(' ')}</p>}
            <div className="flex gap-1">
              <Button variant="ghost" className="!min-h-8 !px-2" onClick={() => setEditing(m)}>Edit</Button>
              <Button variant="ghost" className="!min-h-8 !px-2" onClick={() => confirm('Delete this memory?') && remove('memory', m.id)}>Delete</Button>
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
        <div className="flex gap-2">
          <Button type="submit">Save memory</Button>
          <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        </div>
      </form>
    </Card>
  )
}
