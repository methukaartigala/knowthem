import { useState, type ReactNode } from 'react'
import { BottomActions, Button, ChoiceChip, type Tone, cx } from '../../components/ui'
import type { Answer, AnswerSource, Question } from '../../types'

export const sourceLabels: Record<AnswerSource, string> = {
  they_told_me: 'They told me',
  i_observed: 'I saw it',
  my_guess: 'My guess',
  quiz: 'From their quiz',
}

export const sourceTones: Record<AnswerSource, Tone> = {
  they_told_me: 'sage',
  i_observed: 'lavender',
  my_guess: 'honey',
  quiz: 'primary',
}

/** Wording on the picker (the stored value and the label elsewhere stay "My guess"). */
const pickerLabels: Record<Exclude<AnswerSource, 'quiz'>, string> = {
  they_told_me: 'They told me',
  i_observed: 'I saw it',
  my_guess: 'Just guessing',
}

export interface AnswerDraft { value: string; source: Exclude<AnswerSource, 'quiz'>; confidence: Answer['confidence'] }

/**
 * `inline`: compact, used when changing an answer on a profile.
 * `daily`: the daily-question card — `header` goes inside the white card, `extra` + submit are pinned at the bottom.
 */
export function AnswerForm({
  question, initial, onSubmit, onCancel, extra, header, variant = 'inline', submitLabel = 'Save',
}: {
  question: Question
  initial?: Partial<AnswerDraft>
  onSubmit: (d: AnswerDraft) => void
  onCancel?: () => void
  extra?: ReactNode
  header?: ReactNode
  variant?: 'inline' | 'daily'
  submitLabel?: string
}) {
  const [value, setValue] = useState(initial?.value ?? '')
  const [source, setSource] = useState<AnswerDraft['source']>(initial?.source ?? 'my_guess')
  const [confidence, setConfidence] = useState<Answer['confidence']>(initial?.confidence ?? 3)
  const daily = variant === 'daily'

  const options =
    question.answerType === 'yes_no' ? ['Yes', 'No']
    : question.answerType === 'scale' ? ['1', '2', '3', '4', '5']
    : question.answerType === 'choice' ? question.options ?? []
    : null

  const input = options ? (
    <div role="radiogroup" aria-label="Answer" className="flex flex-wrap gap-2">
      {options.map((o) => <ChoiceChip key={o} selected={value === o} onClick={() => setValue(o)}>{o}</ChoiceChip>)}
    </div>
  ) : (
    <input
      aria-label="Answer"
      placeholder="Type your answer"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      className="h-14 w-full rounded-md border-[1.5px] border-border bg-bg px-4 text-body text-ink outline-none transition-colors focus:border-primary"
    />
  )

  const fields = (
    <>
      {question.answerType === 'scale' && <p className="mb-2 text-caption text-ink-muted">1 = not at all, 5 = very much</p>}
      {input}
      <p className="mt-4.5 mb-3 text-label">How do you know?</p>
      <div role="radiogroup" aria-label="Where this comes from" className="flex flex-wrap gap-2">
        {(['they_told_me', 'i_observed', 'my_guess'] as const).map((s) => (
          <ChoiceChip key={s} selected={source === s} onClick={() => setSource(s)}>{pickerLabels[s]}</ChoiceChip>
        ))}
      </div>
      <div className="mt-4.5 flex items-center justify-between gap-3">
        <span id={`conf-${question.id}`} className="text-label">Confidence</span>
        <div role="radiogroup" aria-labelledby={`conf-${question.id}`} className="flex">
          {([1, 2, 3, 4, 5] as const).map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={confidence === n}
              aria-label={`${n} of 5`}
              onClick={() => setConfidence(n)}
              className="flex size-6 items-center justify-center"
            >
              <span className={cx('size-3.5 rounded-pill transition-colors', n <= confidence ? 'bg-primary' : 'bg-surface-warm')} />
            </button>
          ))}
        </div>
      </div>
    </>
  )

  return (
    <form
      className={daily ? 'flex flex-1 flex-col' : undefined}
      onSubmit={(e) => {
        e.preventDefault()
        if (value.trim()) onSubmit({ value: value.trim(), source, confidence })
      }}
    >
      {daily ? (
        <>
          <div className="animate-slide-in rounded-lg bg-surface px-5 py-5.5 shadow-card">
            {header}
            {fields}
          </div>
          <BottomActions>
            {extra && <div className="mb-3 grid grid-cols-2 gap-2.5">{extra}</div>}
            <Button type="submit" disabled={!value.trim()}>{submitLabel}</Button>
          </BottomActions>
        </>
      ) : (
        <>
          <div className="mt-2">{fields}</div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={!value.trim()}>{submitLabel}</Button>
            {onCancel && <Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>}
            {extra}
          </div>
        </>
      )}
    </form>
  )
}
