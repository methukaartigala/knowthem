import { useState } from 'react'
import { Button, Input } from '../../components/ui'
import type { Answer, AnswerSource, Question } from '../../types'

export const sourceLabels: Record<AnswerSource, string> = {
  they_told_me: 'They told me',
  i_observed: 'I observed it',
  my_guess: 'My guess',
  quiz: 'From their quiz',
}

const selectCls = 'rounded-lg border border-slate-300 bg-white px-2 py-2 dark:border-slate-600 dark:bg-slate-800'

export interface AnswerDraft { value: string; source: Exclude<AnswerSource, 'quiz'>; confidence: Answer['confidence'] }

export function AnswerForm({
  question, initial, onSubmit, onCancel, extra,
}: {
  question: Question
  initial?: Partial<AnswerDraft>
  onSubmit: (d: AnswerDraft) => void
  onCancel?: () => void
  extra?: React.ReactNode
}) {
  const [value, setValue] = useState(initial?.value ?? '')
  const [source, setSource] = useState<AnswerDraft['source']>(initial?.source ?? 'my_guess')
  const [confidence, setConfidence] = useState<Answer['confidence']>(initial?.confidence ?? 3)

  const input =
    question.answerType === 'choice' || question.answerType === 'yes_no' || question.answerType === 'scale' ? (
      <select aria-label="Answer" className={`${selectCls} w-full`} value={value} onChange={(e) => setValue(e.target.value)}>
        <option value="">Choose…</option>
        {(question.answerType === 'yes_no' ? ['Yes', 'No'] : question.answerType === 'scale' ? ['1', '2', '3', '4', '5'] : question.options ?? []).map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    ) : (
      <Input aria-label="Answer" value={value} onChange={(e) => setValue(e.target.value)} />
    )

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (value.trim()) onSubmit({ value: value.trim(), source, confidence })
      }}
    >
      {question.answerType === 'scale' && <p className="mb-1 text-xs text-slate-500">1 = not at all, 5 = very much</p>}
      {input}
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        <select aria-label="Where this comes from" className={selectCls} value={source} onChange={(e) => setSource(e.target.value as AnswerDraft['source'])}>
          {(['they_told_me', 'i_observed', 'my_guess'] as const).map((s) => <option key={s} value={s}>{sourceLabels[s]}</option>)}
        </select>
        <label className="flex items-center gap-1">
          How sure am I?
          <select aria-label="Confidence" className={selectCls} value={confidence} onChange={(e) => setConfidence(Number(e.target.value) as Answer['confidence'])}>
            {[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}
          </select>
        </label>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="submit" disabled={!value.trim()}>Save</Button>
        {onCancel && <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>}
        {extra}
      </div>
    </form>
  )
}
