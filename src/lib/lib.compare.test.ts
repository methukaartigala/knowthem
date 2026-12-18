import { describe, expect, it } from 'vitest'
import { compareAnswers } from './compare'

describe('compareAnswers', () => {
  it('decides yes/no and choice automatically, ignoring case, spacing and accents', () => {
    expect(compareAnswers('yes_no', 'Yes', ' yes ')).toBe('right')
    expect(compareAnswers('yes_no', 'Yes', 'No')).toBe('wrong')
    expect(compareAnswers('choice', 'Café', 'cafe')).toBe('right')
    expect(compareAnswers('choice', 'Tea', 'Coffee')).toBe('wrong')
  })
  it('scores a scale by distance', () => {
    expect(compareAnswers('scale', '4', '4')).toBe('right')
    expect(compareAnswers('scale', '4', '5')).toBe('partly')
    expect(compareAnswers('scale', '2', '5')).toBe('wrong')
    expect(compareAnswers('scale', 'a lot', '5')).toBeNull()
  })
  it('leaves free text to me unless the words are identical', () => {
    expect(compareAnswers('short_text', 'Spirited Away', 'spirited away!')).toBe('right')
    expect(compareAnswers('short_text', 'Spirited Away', 'Princess Mononoke')).toBeNull()
    expect(compareAnswers('short_text', 'Kottu', 'Kottu roti')).toBeNull() // close, but my call
    expect(compareAnswers('short_text', '', '')).toBeNull()
  })
})
