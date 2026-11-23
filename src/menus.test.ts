import { describe, expect, it } from 'vitest'
import { weekdayDueOptions } from './menus'

const at = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h, 0, 0, 0)

describe('weekdayDueOptions', () => {
  it('周二：从周二排起，周五之后 wrap 到下周一', () => {
    // 2026-11-24 是周二
    const opts = weekdayDueOptions(at(2026, 11, 24))
    expect(opts.map((o) => o.w)).toEqual([2, 3, 4, 5, 1])
    expect(opts.map((o) => o.offset)).toEqual([0, 1, 2, 3, 6])
    expect(opts[0].ts).toBe(at(2026, 11, 24, 17).getTime() + 30 * 60000)
    expect(opts[4].ts).toBe(at(2026, 11, 30, 17).getTime() + 30 * 60000) // 下周一
  })

  it('周一：从今天排到周五，不 wrap', () => {
    // 2026-11-23 是周一
    const opts = weekdayDueOptions(at(2026, 11, 23))
    expect(opts.map((o) => o.w)).toEqual([1, 2, 3, 4, 5])
    expect(opts.map((o) => o.offset)).toEqual([0, 1, 2, 3, 4])
  })

  it('周五：今天周五 + 下周一~四', () => {
    // 2026-11-27 是周五
    const opts = weekdayDueOptions(at(2026, 11, 27))
    expect(opts.map((o) => o.w)).toEqual([5, 1, 2, 3, 4])
    expect(opts.map((o) => o.offset)).toEqual([0, 3, 4, 5, 6])
  })

  it('周六：从下周一排起', () => {
    // 2026-11-28 是周六
    const opts = weekdayDueOptions(at(2026, 11, 28))
    expect(opts.map((o) => o.w)).toEqual([1, 2, 3, 4, 5])
    expect(opts.map((o) => o.offset)).toEqual([2, 3, 4, 5, 6])
  })

  it('周日：从明天（周一）排起', () => {
    // 2026-11-29 是周日
    const opts = weekdayDueOptions(at(2026, 11, 29))
    expect(opts.map((o) => o.offset)).toEqual([1, 2, 3, 4, 5])
  })

  it('所有选项统一 17:30', () => {
    for (const day of [23, 24, 27, 28, 29]) {
      for (const o of weekdayDueOptions(at(2026, 11, day))) {
        const d = new Date(o.ts)
        expect(d.getHours()).toBe(17)
        expect(d.getMinutes()).toBe(30)
        expect(d.getSeconds()).toBe(0)
      }
    }
  })

  it('跨月：11/30 周一 → 周五落在 12/4', () => {
    const opts = weekdayDueOptions(at(2026, 11, 30))
    const fri = opts.find((o) => o.w === 5)!
    const d = new Date(fri.ts)
    expect(d.getMonth()).toBe(11) // 12 月
    expect(d.getDate()).toBe(4)
  })
})
