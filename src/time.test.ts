import { describe, expect, it } from 'vitest'
import { formatHHMM, hourProgress, minuteProgress } from './time.ts'

describe('time', () => {
  it('pads HH:MM', () => {
    expect(formatHHMM(new Date(2026, 0, 1, 9, 5, 30))).toBe('09:05')
    expect(formatHHMM(new Date(2026, 0, 1, 23, 59, 59))).toBe('23:59')
  })
  it('minute progress spans 0..1 across the minute', () => {
    expect(minuteProgress(new Date(2026, 0, 1, 9, 5, 0, 0))).toBe(0)
    expect(minuteProgress(new Date(2026, 0, 1, 9, 5, 30, 0))).toBe(0.5)
    expect(minuteProgress(new Date(2026, 0, 1, 9, 5, 59, 999))).toBeCloseTo(0.99998, 4)
  })
  it('hour progress spans 0..1 across the hour', () => {
    expect(hourProgress(new Date(2026, 0, 1, 9, 0, 0, 0))).toBe(0)
    expect(hourProgress(new Date(2026, 0, 1, 9, 30, 0, 0))).toBe(0.5)
  })
})
