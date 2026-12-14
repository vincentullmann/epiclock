import { describe, expect, it } from 'vitest'
import { chainPeriod, groupRanges, splitBudget } from './chains.ts'

describe('chains', () => {
  it('groups HH:MM by separator', () => {
    expect(groupRanges('09:41', 'group')).toEqual([[0, 2], [2, 3], [3, 5]])
    expect(groupRanges('09:41', 'one')).toEqual([[0, 5]])
  })
  it('hm mode: hours chain, minutes chain with the colon; hourly vs minutely', () => {
    expect(groupRanges('09:41', 'hm')).toEqual([[0, 2], [2, 5]])
    expect(chainPeriod('hm', 0)).toBe('hour')
    expect(chainPeriod('hm', 1)).toBe('minute')
    expect(chainPeriod('group', 0)).toBe('minute')
  })
  it('splits the budget by weight and sums to total', () => {
    const b = splitBudget([100, 10, 100], 100)
    expect(b.reduce((a, c) => a + c, 0)).toBe(100)
    expect(b[0]).toBeGreaterThan(b[1])
    expect(Math.abs(b[0] - b[2])).toBeLessThanOrEqual(1)
  })
  it('respects the minimum', () => {
    expect(splitBudget([1000, 1], 10, 2)[1]).toBeGreaterThanOrEqual(2)
  })
})
