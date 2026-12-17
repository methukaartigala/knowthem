import { useState } from 'react'
import { Button, Card } from '../../components/ui'
import { ageLabel, isStale } from '../../lib/dates'
import { categories, questionById } from '../../lib/questions'
import { useData } from '../../store/data'
import type { Answer } from '../../types'
import { AnswerForm, sourceLabels } from './AnswerForm'

export function AnswersView({ friendId }: { friendId: string }) {
  const answers = useData((s) => s.answers)
  const { put, remove } = useData()
  const [editing, setEditing] = useState<string | null>(null)
  const mine = answers.filter((a) => a.friendId === friendId && questionById.has(a.questionId))

  if (!mine.length) return <p className="text-slate-500">No answers yet. Answer today's questions to start building a picture.</p>

  return (
    <div className="space-y-4">
      {categories.map((cat) => {
        const list = mine.filter((a) => questionById.get(a.questionId)!.category === cat)
        if (!list.length) return null
        return (
          <section key={cat}>
            <h3 className="mb-1 text-sm font-semibold capitalize text-slate-500">{cat}</h3>
            <div className="space-y-2">
              {list.map((a) => {
                const q = questionById.get(a.questionId)!
                return (
                  <Card key={a.id}>
                    <p className="text-sm text-slate-500">{q.text}</p>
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
                        <p className="font-medium">{a.value}</p>
                        <p className="text-xs text-slate-500">
                          {sourceLabels[a.source]} · sure {a.confidence}/5 · {ageLabel(a.lastConfirmedAt)}
                          {isStale(a.lastConfirmedAt) && <span className="ml-1 rounded bg-amber-100 px-1 text-amber-900">may be out of date</span>}
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          <Button variant="ghost" className="!min-h-8 !px-2" onClick={() => put('answer', { ...a, lastConfirmedAt: Date.now() } satisfies Answer)}>Still true</Button>
                          <Button variant="ghost" className="!min-h-8 !px-2" onClick={() => setEditing(a.id)}>Change</Button>
                          <Button variant="ghost" className="!min-h-8 !px-2" onClick={() => confirm('Delete this answer?') && remove('answer', a.id)}>Delete</Button>
                        </div>
                      </>
                    )}
                  </Card>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}
