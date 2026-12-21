import { describe, expect, it } from 'vitest'
import { barTotalFits } from './bar-total-label'

describe('barTotalFits', () => {
  it('fits a yearly total on a wide bar', () => {
    expect(barTotalFits('12,345', 80)).toBe(true)
  })

  it('fits a monthly total wider than its bar but narrower than its slot', () => {
    expect(barTotalFits('456', 18)).toBe(true)
  })

  it('hides a total wider than its slot', () => {
    expect(barTotalFits('456', 6)).toBe(false)
  })

  it('needs more room for longer totals', () => {
    expect(barTotalFits('99', 14)).toBe(true)
    expect(barTotalFits('1,234', 14)).toBe(false)
  })

  it('hides totals when the bar has no width', () => {
    expect(barTotalFits('1', 0)).toBe(false)
  })
})
