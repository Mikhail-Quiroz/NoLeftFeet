import { describe, expect, it } from 'vitest'
import { MIN_AGE, ageOn, isOnboarded } from './age'

const on = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12)

describe('ageOn', () => {
  it('counts whole years, a year older from the birthday itself', () => {
    expect(ageOn('2013-10-16', on(2026, 10, 16))).toBe(13)
    expect(ageOn('2013-10-17', on(2026, 10, 16))).toBe(12)
    expect(ageOn('2013-11-01', on(2026, 10, 16))).toBe(12)
    expect(ageOn('1990-01-31', on(2026, 10, 16))).toBe(36)
  })

  it('a 29 February birthday turns over on 1 March in other years', () => {
    expect(ageOn('2012-02-29', on(2025, 2, 28))).toBe(12)
    expect(ageOn('2012-02-29', on(2025, 3, 1))).toBe(13)
    expect(ageOn('2012-02-29', on(2024, 2, 29))).toBe(12)
  })

  it('refuses dates that are not real or not in the past', () => {
    for (const bad of ['', '2013-02-30', '2013-13-01', '13/10/2013', '1899-12-31', '2026-10-17', '2030-01-01']) {
      expect(ageOn(bad, on(2026, 10, 16)), bad).toBeNull()
    }
  })

  it('the cut-off is 13', () => expect(MIN_AGE).toBe(13))
})

describe('isOnboarded', () => {
  it('needs both the age and the filming confirmation', () => {
    expect(isOnboarded({ age_ok: true, film_ok: true })).toBe(true)
    expect(isOnboarded({ age_ok: true })).toBe(false)
    expect(isOnboarded({ film_ok: true })).toBe(false)
    expect(isOnboarded(undefined)).toBe(false)
  })
})
