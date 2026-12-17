// FAKE data only. Never put real friend data in this file.
import { askableQuestions } from '../lib/questions'
import { useData } from '../store/data'
import type { Answer, Friend } from '../types'

const fakeFriends: Omit<Friend, 'id' | 'createdAt'>[] = [
  { name: 'Alex Example', nickname: 'Lex', birthday: '1992-03-14', howWeMet: 'Fake uni flatshare', customFields: [{ label: 'Fake pet', value: 'Biscuit the cat' }] },
  { name: 'Sam Sample', birthday: '--09-02', customFields: [] },
  { name: 'Robin Placeholder', birthday: '1988-12-30', customFields: [] },
]

export async function seedFakeData() {
  const { put } = useData.getState()
  for (const [i, f] of fakeFriends.entries()) {
    const friend: Friend = { ...f, id: crypto.randomUUID(), createdAt: Date.now() }
    await put('friend', friend)
    for (const q of askableQuestions.slice(i * 7, i * 7 + 6)) {
      const a: Answer = {
        id: crypto.randomUUID(), friendId: friend.id, questionId: q.id, value: 'Fake answer', source: 'my_guess',
        confidence: 3, recordedAt: Date.now(), lastConfirmedAt: Date.now(),
      }
      await put('answer', a)
    }
  }
}
