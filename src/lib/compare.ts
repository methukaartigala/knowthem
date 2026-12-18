import type { Outcome, Question } from '../types'

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim()

/**
 * Compare what I said about a friend with what they said themselves.
 * Choice and yes/no answers are decided here; a scale is "right" if equal and "partly" if one step off.
 * Free text is only auto-decided when the two are the same words: anything else is for me to mark (CLAUDE.md §6),
 * so this returns null and the comparison waits for me.
 */
export function compareAnswers(type: Question['answerType'], mine: string, theirs: string): Outcome | null {
  const a = norm(mine), b = norm(theirs)
  if (type === 'scale') {
    const x = Number(mine), y = Number(theirs)
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null
    const d = Math.abs(x - y)
    return d === 0 ? 'right' : d === 1 ? 'partly' : 'wrong'
  }
  if (type === 'choice' || type === 'yes_no') return a === b ? 'right' : 'wrong'
  return a && a === b ? 'right' : null
}
