import { describe, it, expect } from 'vitest'
import { computeDeadline, isExpired, secondsRemaining, formatCountdown } from '@/lib/quiz/timer'

describe('computeDeadline', () => {
  it('returns null for untimed quiz (duration_mins null)', () => {
    expect(computeDeadline('2026-12-03T12:00:00Z', null)).toBeNull()
  })

  it('returns null for untimed quiz (duration_mins 0)', () => {
    expect(computeDeadline('2026-12-03T12:00:00Z', 0)).toBeNull()
  })

  it('computes deadline 30 minutes after start', () => {
    const result = computeDeadline('2026-12-03T12:00:00Z', 30)
    expect(result).toBe('2026-12-03T12:30:00.000Z')
  })

  it('computes deadline 90 minutes after start', () => {
    const result = computeDeadline('2026-12-03T10:15:00Z', 90)
    expect(result).toBe('2026-12-03T11:45:00.000Z')
  })
})

describe('isExpired', () => {
  it('returns false for untimed quiz (deadline null)', () => {
    expect(isExpired(null, new Date('2026-12-03T13:00:00Z'))).toBe(false)
  })

  it('returns false before deadline', () => {
    const deadline = '2026-12-03T12:30:00.000Z'
    const now = new Date('2026-12-03T12:29:59Z')
    expect(isExpired(deadline, now)).toBe(false)
  })

  it('returns true at deadline (boundary)', () => {
    const deadline = '2026-12-03T12:30:00.000Z'
    const now = new Date('2026-12-03T12:30:00Z')
    expect(isExpired(deadline, now)).toBe(true)
  })

  it('returns true after deadline', () => {
    const deadline = '2026-12-03T12:30:00.000Z'
    const now = new Date('2026-12-03T12:35:00Z')
    expect(isExpired(deadline, now)).toBe(true)
  })
})

describe('secondsRemaining', () => {
  it('returns null for untimed quiz', () => {
    expect(secondsRemaining(null, new Date('2026-12-03T12:00:00Z'))).toBeNull()
  })

  it('returns whole seconds remaining (600 seconds = 10 minutes)', () => {
    const deadline = '2026-12-03T12:30:00.000Z'
    const now = new Date('2026-12-03T12:20:00Z')
    expect(secondsRemaining(deadline, now)).toBe(600)
  })

  it('returns 0 when deadline passed', () => {
    const deadline = '2026-12-03T12:30:00.000Z'
    const now = new Date('2026-12-03T12:35:00Z')
    expect(secondsRemaining(deadline, now)).toBe(0)
  })

  it('truncates partial seconds downward', () => {
    const deadline = '2026-12-03T12:30:00.000Z'
    const now = new Date('2026-12-03T12:29:30.500Z') // 29.5 seconds left
    expect(secondsRemaining(deadline, now)).toBe(29)
  })
})

describe('formatCountdown', () => {
  it('formats 600 seconds as 10:00', () => {
    expect(formatCountdown(600)).toBe('10:00')
  })

  it('formats 125 seconds as 02:05', () => {
    expect(formatCountdown(125)).toBe('02:05')
  })

  it('formats 0 seconds as 00:00', () => {
    expect(formatCountdown(0)).toBe('00:00')
  })

  it('formats 59 seconds as 00:59', () => {
    expect(formatCountdown(59)).toBe('00:59')
  })

  it('formats 3661 seconds (1h 1m 1s) as 61:01', () => {
    expect(formatCountdown(3661)).toBe('61:01')
  })
})

describe('timed quiz flow (integration)', () => {
  it('untimed quiz: no deadline, never expires', () => {
    const deadline = computeDeadline('2026-12-03T12:00:00Z', null)
    expect(deadline).toBeNull()
    expect(isExpired(deadline, new Date('2026-12-03T15:00:00Z'))).toBe(false)
    expect(secondsRemaining(deadline, new Date('2026-12-03T15:00:00Z'))).toBeNull()
  })

  it('timed quiz: 30-min deadline, expired after 31 minutes', () => {
    const startedAt = '2026-12-03T12:00:00Z'
    const deadline = computeDeadline(startedAt, 30)
    expect(deadline).toBe('2026-12-03T12:30:00.000Z')
    expect(isExpired(deadline, new Date('2026-12-03T12:31:00Z'))).toBe(true)
    expect(secondsRemaining(deadline, new Date('2026-12-03T12:31:00Z'))).toBe(0)
  })

  it('timed quiz: countdown from 10 minutes (600s) to 5 minutes (300s)', () => {
    const deadline = '2026-12-03T12:30:00.000Z'
    const t1 = new Date('2026-12-03T12:20:00Z')
    const t2 = new Date('2026-12-03T12:25:00Z')
    expect(secondsRemaining(deadline, t1)).toBe(600)
    expect(secondsRemaining(deadline, t2)).toBe(300)
    expect(formatCountdown(600)).toBe('10:00')
    expect(formatCountdown(300)).toBe('05:00')
  })
})
