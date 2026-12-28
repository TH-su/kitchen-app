// 作業指示書の「登録済みの日」を月ごとに出すための月の計算と読み取り（2026-12-28）
import { beforeEach, describe, expect, it, vi } from 'vitest'

const calls: Array<[string, ...unknown[]]> = []
vi.mock('../src/lib/supabase', () => {
  const q: any = {}
  for (const k of ['select', 'gte', 'lt', 'order', 'limit']) q[k] = (...a: unknown[]) => (calls.push([k, ...a]), q)
  q.then = (ok: any, ng: any) => Promise.resolve({ data: [], error: null }).then(ok, ng)
  return { supabase: { from: () => q }, DB_SCHEMA: 'kitchen' }
})

import { fetchDailyMenusOfMonth, fetchDailyMenuMonthSpan } from '../src/lib/daily'
import { isMonth, monthLabel, monthsDesc, shiftMonth } from '../src/lib/date'

beforeEach(() => { calls.length = 0 })

describe('月の計算', () => {
  it('年をまたいで前後の月へ移る', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2027-01', -1)).toBe('2026-12')
    expect(shiftMonth('2028-02', 1)).toBe('2028-03')
  })
  it('月を新しい順に抜けなく並べる', () => {
    expect(monthsDesc('2026-11', '2027-02')).toEqual(['2027-02', '2027-01', '2026-12', '2026-11'])
    expect(monthsDesc('2027-01', '2027-01')).toEqual(['2027-01'])
  })
  it('月の形でない値は受けない', () => {
    expect(isMonth('2026-08')).toBe(true)
    for (const v of ['2026-13', '0001-01', '9999-01', '2026-8', '2026-08-01', '', null, undefined]) expect(isMonth(v)).toBe(false)
  })
  it('表示の名前', () => expect(monthLabel('2026-08')).toBe('2026年8月'))
})

describe('1か月分の読み取り', () => {
  it('その月の1日から翌月の1日の前まで（閏年の2月29日も入る）・件数の上限で切らない', async () => {
    await fetchDailyMenusOfMonth('2028-02')
    expect(calls).toContainEqual(['gte', 'menu_date', '2028-02-01'])
    expect(calls).toContainEqual(['lt', 'menu_date', '2028-03-01'])
    expect(calls.some((c) => c[0] === 'limit')).toBe(false)
  })
  it('登録が1件も無い時、月の範囲は null', async () => {
    expect(await fetchDailyMenuMonthSpan()).toBeNull()
  })
})
