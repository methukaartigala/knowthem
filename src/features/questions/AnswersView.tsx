import { useState } from 'react'
import { Button, Chip } from '../../components/ui'
import { ageLabel, isStale } from '../../lib/dates'
import { categories, questionById } from '../../lib/questions'
import { useData } from '../../store/data'
import type { Answer } from '../../types'
import { AnswerForm, sourceLabels, sourceTones } from './AnswerForm'

export function AnswersView({ friendId }: { friendId: string }) {
  const answers = useData((s) => s.answers)
  const { put, remove } = useData()
  const [editing, setEditing] = useState<string | null>(null)
  // What the friend said themselves replaces my earlier answer or guess here (the comparison view keeps both).
  const theirs = new Set(answers.filter((a) => a.friendId === friendId && a.source === 'quiz').map((a) => a.questionId))
  const mine = answers.filter((a) => a.friendId === friendId && questionById.has(a.questionId) && (a.source === 'quiz' || !theirs.has(a.questionId)))

  if (!mine.length) return <p className="py-4 text-center text-ink-muted">No answers yet. Answer today's questions to start building a picture.</p>

  return (
    <div className="space-y-4">
      {categories.map((cat) => {
        const list = mine.filter((a) => questionById.get(a.questionId)!.category === cat)
        if (!list.length) return null
        return (
          <section key={cat}>
            <h3 className="mb-2 text-caption text-ink-faint uppercase">{cat}</h3>
            <div className="space-y-2">
              {list.map((a) => {
                const q = questionById.get(a.questionId)!
                const stale = isStale(a.lastConfirmedAt)
                return (
                  <div key={a.id} className="rounded-sm bg-surface p-3.5 shadow-card">
                    <div className="flex items-start justify-between gap-2">
                      <p className="pt-1.5 text-caption text-ink-muted">{q.text}</p>
                      <Chip tone={sourceTones[a.source]} className="shrink-0">{sourceLabels[a.source]}</Chip>
                    </div>
                    {editing === a.id ? (
                      <AnswerForm
                        question={q}
                        initial={a.source === 'quiz' ? { value: a.value } : { value: a.value, source: a.source, confidence: a.confidence }}
                        onCancel={() => setEditing(null)}
                        onSubmit={async (d) => {
                          const now = Date.now()
                          await put('answer', { ...a, ...d, recordedAt: now, lastConfirmedAt: now })
                          setEditing(null)
                        }}
                      />
                    ) : (
                      <>
                        <p className="mt-1.5 text-body font-semibold">{a.value}</p>
                        <p className="mt-1.5 text-caption text-ink-faint">
                          Sure {a.confidence}/5 · {a.lastConfirmedAt > a.recordedAt ? 'Confirmed' : 'Added'} {ageLabel(a.lastConfirmedAt)}
                          {stale && <> · <span>may be out of date</span></>}
                        </p>
                        <div className="-mb-2 mt-1 flex flex-wrap gap-3">
                          <Button variant="link" onClick={() => put('answer', { ...a, lastConfirmedAt: Date.now() } satisfies Answer)}>Still true</Button>
                          <Button variant="link" onClick={() => setEditing(a.id)}>Change</Button>
                          <Button variant="link" className="text-ink-muted!" onClick={() => confirm('Delete this answer?') && remove('answer', a.id)}>Delete</Button>
                        </div>
                      </>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}
