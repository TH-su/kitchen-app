import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { fetchDailyMenusOfMonth, fetchDailyMenuMonthSpan } from '../lib/daily'
import { isMonth, monthLabel, monthOf, monthsDesc, shiftMonth, todayStr } from '../lib/date'
import { useLoader } from '../hooks/useLoader'
import { useRealtime } from '../hooks/useRealtime'

function addDays(iso: string, n: number) {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y, m - 1, d + n)
  const mm = String(dt.getMonth() + 1).padStart(2, '0')
  const dd = String(dt.getDate()).padStart(2, '0')
  return `${dt.getFullYear()}-${mm}-${dd}`
}
const ARROW = 'min-h-[40px] px-2 rounded border bg-white text-slate-700 text-sm hover:bg-slate-50'
const MONTH_BTN = 'whitespace-nowrap min-h-[44px] px-3 rounded border bg-white text-slate-700 text-sm hover:bg-slate-50 disabled:opacity-40'

export default function DailyMenuListPage() {
  const nav = useNavigate()
  const [date, setDate] = useState(todayStr())
  // 一覧に出す月。日別の画面から戻った時にその日の月を開けるよう、アドレス（?month=2026-08）に持つ
  const [params, setParams] = useSearchParams()
  const thisMonth = monthOf(todayStr())
  const asked = params.get('month')
  const month = isMonth(asked) ? asked : thisMonth
  const goMonth = (m: string) => setParams({ month: m }, { replace: true })

  const { data, error, current, reload } = useLoader(() => fetchDailyMenusOfMonth(month), [month])
  const span = useLoader(() => fetchDailyMenuMonthSpan(), [])
  useRealtime(['daily_menus'], () => {
    reload()
    span.reload()
  })
  // 月を移ってから読み終わるまでは、前の月の一覧を出さない
  const items = current ? data ?? [] : []
  // 選べる月は、登録のある最初の月〜最後の月（今月と、いま開いている月は必ず入れる）
  const ends = [thisMonth, month, ...(span.data ? [span.data.first, span.data.last] : [])].sort()
  const first = ends[0]
  const last = ends[ends.length - 1]

  return (
    <div>
      <div className="bg-white border rounded p-3 mb-4 flex flex-wrap items-end gap-2">
        <label className="text-sm">
          日付を選んで開く
          <div className="mt-1 flex items-center gap-1">
            <button type="button" onClick={() => setDate((d) => addDays(d, -1))} className={ARROW} aria-label="前日">←</button>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="block border rounded px-2 py-2 text-sm"
            />
            <button type="button" onClick={() => setDate((d) => addDays(d, 1))} className={ARROW} aria-label="翌日">→</button>
          </div>
        </label>
        <button
          onClick={() => date && nav(`/day/${date}`)}
          className="bg-emerald-600 text-white text-sm rounded px-4 min-h-[40px]"
        >
          作業指示書を開く
        </button>
        <button
          onClick={() => nav(`/day/${todayStr()}`)}
          className="text-emerald-700 text-sm min-h-[40px] px-2"
        >
          今日
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mb-2">
        <h2 className="text-lg font-bold">登録済みの日</h2>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => goMonth(shiftMonth(month, -1))} disabled={!!span.data && month <= first} className={MONTH_BTN} aria-label="前の月">←</button>
          <select
            value={month}
            onChange={(e) => goMonth(e.target.value)}
            className="border rounded bg-white px-2 min-h-[44px] text-base font-bold"
            aria-label="表示する月"
          >
            {monthsDesc(first, last).map((m) => (
              <option key={m} value={m}>{monthLabel(m)}</option>
            ))}
          </select>
          <button type="button" onClick={() => goMonth(shiftMonth(month, 1))} disabled={!!span.data && month >= last} className={MONTH_BTN} aria-label="次の月">→</button>
          <button type="button" onClick={() => goMonth(thisMonth)} disabled={month === thisMonth} className={MONTH_BTN}>今月</button>
        </div>
        {current && <span className="text-sm text-slate-500">{items.length}日分</span>}
      </div>
      {error && <p className="text-red-600 text-sm mb-2">エラー: {error}</p>}
      {!current ? (
        error ? null : <p className="text-slate-500">読み込み中…</p>
      ) : items.length === 0 ? (
        <p className="text-slate-500">{monthLabel(month)}の登録はまだありません。上の日付から作成してください。</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {items.map((d) => (
            <button
              key={d.id}
              onClick={() => nav(`/day/${d.menu_date}`)}
              className="text-left bg-white rounded-lg border px-3 py-2 hover:border-emerald-400 hover:shadow transition"
            >
              <div className="font-bold text-lg text-emerald-700">
                {d.menu_date} <span className="text-sm font-normal text-slate-500">食数 {d.meal_count}</span>
              </div>
              <div className="text-base text-slate-600 mt-1">
                朝 {d.breakfast ?? '—'} / 昼 {d.lunch ?? '—'} / 夕 {d.dinner ?? '—'}
                {d.snack ? ` / お:${d.snack}` : ''}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
