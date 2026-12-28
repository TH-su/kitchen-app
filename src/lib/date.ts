// 和暦の日付表記（検食簿/給食日誌/献立掲示で共用）。
const WD = ['日', '月', '火', '水', '木', '金', '土']

// 'YYYY-MM-DD' → 令和8年6月26日（金）。令和以前は西暦表示。
export function reiwaDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  const wd = WD[dt.getDay()]
  const r = y - 2018 // 令和元年 = 2019
  if (r < 1) return `${y}年${m}月${d}日（${wd}）`
  return `令和${r === 1 ? '元' : r}年${m}月${d}日（${wd}）`
}

// 端末ローカル日付 'YYYY-MM-DD'（現地据置タブレット＝JST前提。UTC/toISOString は日境界がずれるため使わない）
export function todayStr(): string {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

// 端末ローカル時刻 'HH:MM'（自動反映のしきい値比較用）
export function nowHHMM(): string {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

// 'YYYY-MM-DD' → '2026/07/09（木）'（作業指示書ヘッダ用・西暦スラッシュ＋曜日1文字）。
// 想定外入力（null/非ISO/存在しない日付）は原文をそのまま返す＝帳票表示が壊れない安全側フォールバック。
// 曜日は new Date のローカルコンストラクタで算出（date.ts の JST 前提・toISOString 不使用の方針どおり）。
export function slashDateWd(iso: string): string {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(iso ?? '')
  if (!m) return iso ?? ''
  const y = Number(m[1]),
    mo = Number(m[2]),
    d = Number(m[3])
  const dt = new Date(y, mo - 1, d)
  if (dt.getMonth() !== mo - 1 || dt.getDate() !== d) return iso // 2/30 等の月繰上りを検出し原文返し
  return `${y}/${String(mo).padStart(2, '0')}/${String(d).padStart(2, '0')}（${WD[dt.getDay()]}）`
}

// ---- 月（'YYYY-MM'）の計算。作業指示書の「登録済みの日」を月ごとに出すために使う（2026-12-28） ----
// 2000年代だけを受ける（アドレスに極端な年が書かれても、月の並べ出しが終わらなくならないように）
export function isMonth(v: string | null | undefined): v is string {
  return /^20\d{2}-(0[1-9]|1[0-2])$/.test(v ?? '')
}
export function monthOf(iso: string): string {
  return iso.slice(0, 7)
}
export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number)
  const dt = new Date(y, m - 1 + n, 1)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`
}
// from〜to の月を新しい順に並べる（from > to なら空）
export function monthsDesc(from: string, to: string): string[] {
  const out: string[] = []
  for (let cur = to; cur >= from; cur = shiftMonth(cur, -1)) out.push(cur)
  return out
}
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return `${y}年${m}月`
}
