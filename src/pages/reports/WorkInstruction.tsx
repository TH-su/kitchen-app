import { useEffect, useMemo, useRef, useState } from 'react'
import {
  upsertDailyMenu,
  fetchDailyMenuByDate,
  dailyNutritionEx,
  mealKcal,
  scaledPerPerson,
  normalizeGrainG,
  isStapleColAvailable,
  STAPLE_DEFAULT_G,
  type DailyMenuFull,
  type DailyNutritionEx,
  type DaySlot,
} from '../../lib/daily'
import MenuSelect from '../../components/MenuSelect'
import { slashDateWd } from '../../lib/date'
import { useKitchenLabel } from '../../hooks/useKitchenLabel'
import type { ReportProps } from './types'
import { registerUnsaved } from '../../lib/unsavedGuard'
import { errText } from '../../lib/errText'

const round1 = (n: number) => Math.round(n * 10) / 10
const numOrNull = (s: string) => (s ? Number(s) : null)

// 選択パネルの値（画面の入力は文字）。開いた時の値と比べて、この画面で触った項目を見分ける（2026-11-28 点検 中2）
type Panel = { mealCount: string; bf: string; ln: string; dn: string; snack: string; note: string; grainG: string }
const panelOf = (data: DailyMenuFull | null): Panel => ({
  mealCount: data ? String(data.meal_count) : '30',
  bf: data?.breakfastSetId ? String(data.breakfastSetId) : '',
  ln: data?.lunchSetId ? String(data.lunchSetId) : '',
  dn: data?.dinnerSetId ? String(data.dinnerSetId) : '',
  snack: data?.snackDishId ? String(data.snackDishId) : '',
  note: data?.note ?? '',
  grainG: String(data?.stapleGrainG ?? STAPLE_DEFAULT_G),
})
/** 触った項目（開いた時の値と違う）は画面の値、触っていない項目は新しい値 */
export function rebasePanel(cur: Panel, opened: Panel, next: Panel): Panel {
  const out = { ...cur }
  for (const k of Object.keys(next) as (keyof Panel)[]) if (cur[k] === opened[k]) out[k] = next[k]
  return out
}
const BORDER = 'border border-slate-400'
// 料理（主食・副食・汁物…）の切れ目に引く太罫線。同じ料理の食材どうしは細罫線のまま
const DISH_LINE = 'border-t-2 border-t-slate-700'

// 印刷1ページ分の中身（1〜複数の食）
type MealBlockData = { key: string; label: string; code: string | null; slots: DaySlot[]; R: number }
type PageGroup = { key: string; blocks: MealBlockData[] }

// 印刷の改頁単位＝現場の配布単位: 朝食 / 昼食＋おやつ / 夕食 の3ページ。
// おやつは昼食と同じページに出すため、data.meals（朝→昼→夕）の並びから組み替える。
// onlyFilled=true（一括印刷）は献立未設定の食をページ化しない＝白紙ページを出さない。
//            false（単日）は従来どおり全食を描画する＝「未設定」行を消さない。
function mealPageGroups(data: DailyMenuFull, R: number, onlyFilled: boolean): PageGroup[] {
  const snackSlots: DaySlot[] | null = data.snack
    ? [{ slot: 'snack', label: 'おやつ', name: data.snack.name, notes: null, items: data.snack.items }]
    : null
  const blockOf = (m: { key: string; label: string; code: string | null; slots: DaySlot[] }): MealBlockData => ({
    key: m.key,
    label: m.label,
    code: m.code,
    slots: m.slots,
    R,
  })
  const pick = (key: string): MealBlockData[] => {
    const m = data.meals.find((x) => x.key === key)
    if (!m || (onlyFilled && m.slots.length === 0)) return []
    return [blockOf(m)]
  }
  // breakfast/lunch/dinner 以外のキーが将来増えても取りこぼさない（最終ページへ退避）
  const known = new Set(['breakfast', 'lunch', 'dinner'])
  const rest = data.meals.filter((m) => !known.has(m.key) && !(onlyFilled && m.slots.length === 0)).map(blockOf)

  return [
    { key: 'page-breakfast', blocks: pick('breakfast') },
    {
      key: 'page-lunch',
      blocks: [
        ...pick('lunch'),
        // おやつの倍率は R=1 据置（自動増量の対象外）＝現行と同一
        ...(snackSlots ? [{ key: 'snack', label: 'おやつ', code: data.snackCode, slots: snackSlots, R: 1 }] : []),
      ],
    },
    { key: 'page-dinner', blocks: [...pick('dinner'), ...rest] },
  ].filter((g) => g.blocks.length > 0)
}

// 各ページ先頭の日付ヘッダ（現場で1枚ずつ配れるよう何日分か分かるようにする）。
// ヘッダ自身が途中で割れないよう avoid。
function SheetHeader({ data, n }: { data: DailyMenuFull; n: number }) {
  const kitchenLabel = useKitchenLabel() // 施設名はDB(app_settings)由来。未取得時は env→汎用表記
  return (
    <div className="break-inside-avoid">
      <div className="flex items-end justify-between mb-2 border-b-2 border-slate-700 pb-1">
        <h2 className="text-2xl font-bold">作業指示書</h2>
        <div className="text-base">
          <span className="mr-4 text-xl font-bold whitespace-nowrap">{slashDateWd(data.menu_date)}</span>
          <span className="font-bold">食数 {n} 人</span>
        </div>
      </div>
      <p className="text-sm text-slate-600 mb-2">
        {kitchenLabel}{data.note ? `　/　${data.note}` : ''}
      </p>
    </div>
  )
}

// R=おかず増量倍率。主食・適量・おやつ(R=1渡し)は据置。kcal=その食の1人分エネルギー
function MealBlock({ label, code, slots, n, R, kcal }: { label: string; code: string | null; slots: DaySlot[]; n: number; R: number; kcal: number }) {
  // 倍率Rが万一 NaN/Infinity でも表に NaN g を出さないよう防御（自動増量再有効化時の保険。現状R=1固定）
  const safeR = Number.isFinite(R) ? R : 1
  return (
    <div className="mb-4 break-inside-avoid">
      {/* 食の見出し（朝食など）の下は、料理の切れ目(2px)より一段太い3pxで区切る */}
      <h3 className="text-lg font-bold bg-slate-100 border border-slate-400 border-b-[3px] border-b-slate-700 px-2 py-1 flex items-baseline justify-between gap-2">
        <span>
          {label}
          {code ? `（${code}）` : '（未設定）'}
        </span>
        {kcal > 0 && <span className="text-base font-semibold text-slate-700 whitespace-nowrap">{Math.round(kcal)} kcal</span>}
      </h3>
      {slots.length === 0 ? (
        <div className="border border-t-0 border-slate-400 px-2 py-1 text-slate-400">未設定</div>
      ) : (
        <table className="w-full border-collapse text-base">
          <thead>
            {/* 見出し行の上罫線は落とす＝h3 の3px線と重ならないようにする */}
            <tr className="bg-slate-50">
              <th className={`${BORDER} border-t-0 px-2 py-1 text-left w-44`}>料理</th>
              <th className={`${BORDER} border-t-0 px-2 py-1 text-left`}>食材</th>
              <th className={`${BORDER} border-t-0 px-2 py-1 text-right w-20`}>1人分</th>
              <th className={`${BORDER} border-t-0 px-2 py-1 text-right w-28`}>総量(×{n})</th>
              <th className={`${BORDER} border-t-0 px-2 py-1 text-left w-44`}>調理メモ</th>
            </tr>
          </thead>
          <tbody>
            {slots.map((s) =>
              s.items.length ? (
                s.items.map((it, i) => {
                  const sp = scaledPerPerson(it.perPerson, s.slot, safeR)
                  // 料理の1行目だけ上罫線を太くする＝料理どうしの切れ目が一目で分かる
                  const top = i === 0 ? DISH_LINE : ''
                  return (
                  <tr key={s.slot + i}>
                    {i === 0 && (
                      <td rowSpan={s.items.length} className={`${BORDER} ${top} px-2 py-1 align-top font-semibold`}>
                        {s.name}
                      </td>
                    )}
                    <td className={`${BORDER} ${top} px-2 py-1`}>{it.name}</td>
                    <td className={`${BORDER} ${top} px-2 py-1 text-right text-slate-600`}>
                      {sp != null ? `${round1(sp)} g` : '適量'}
                    </td>
                    {/* 総量: 画面は数値表示・印刷時のみテキストを透明化（枠線/列幅は border-slate-400・w-28 のまま不変）。
                        現場配布の紙は手書き記入欄として空にする。数値確認はアプリ画面(@media screen)で行う運用 */}
                    <td className={`${BORDER} ${top} px-2 py-1 text-right font-medium print:text-transparent`}>
                      {sp != null ? `${round1(sp * n)} g` : '適量'}
                    </td>
                    {i === 0 && (
                      <td rowSpan={s.items.length} className={`${BORDER} ${top} px-2 py-1 align-top text-sm text-slate-600`}>
                        {s.notes ?? ''}
                      </td>
                    )}
                  </tr>
                  )
                })
              ) : (
                <tr key={s.slot}>
                  <td className={`${BORDER} ${DISH_LINE} px-2 py-1 font-semibold`}>{s.name}</td>
                  <td className={`${BORDER} ${DISH_LINE} px-2 py-1 text-slate-400`} colSpan={3}>
                    （材料データなし）
                  </td>
                  <td className={`${BORDER} ${DISH_LINE} px-2 py-1 text-sm text-slate-600`}>{s.notes ?? ''}</td>
                </tr>
              )
            )}
          </tbody>
        </table>
      )}
    </div>
  )
}

// bulk=true: 一括印刷ページ用（個別の印刷ボタン・未保存バッジを出さない）
export function WorkSheet({ data, n, nx, dirty = false, bulk = false }: { data: DailyMenuFull; n: number; nx: DailyNutritionEx; dirty?: boolean; bulk?: boolean }) {
  const kitchenLabel = useKitchenLabel() // 施設名はDB(app_settings)由来。フックは早期 return より前で呼ぶ
  const R = nx.scaleFactor
  const scaled = R > 1
  // おやつを含むページ分割は mealPageGroups() に集約（単日・一括で同一の構成にするため）

  // 一括印刷: 朝食 / 昼食＋おやつ / 夕食 の3ページ。各ページ先頭に日付・食数ヘッダを再掲
  // （現場で1枚ずつ配れるように）。設定済み（slots のある）食のみページ化＝白紙ページを出さない。
  // 改頁は index.css の .workinstr-page .workinstr-meal-page（既存ルール）に委ねる＝CSS変更なし。
  if (bulk) {
    return (
      <div className="text-base">
        {mealPageGroups(data, R, true).map((g) => (
          <div key={g.key} className="workinstr-meal-page">
            <SheetHeader data={data} n={n} />
            {g.blocks.map((m) => (
              <MealBlock key={m.key} label={m.label} code={m.code} slots={m.slots} n={n} R={m.R} kcal={mealKcal(m.slots, nx.grainG)} />
            ))}
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="text-base">
      <div className="flex items-end justify-between mb-2 border-b-2 border-slate-700 pb-1">
        <h2 className="text-2xl font-bold">作業指示書</h2>
        <div className="text-base">
          <span className="mr-4 text-xl font-bold whitespace-nowrap">{slashDateWd(data.menu_date)}</span>
          <span className="font-bold">食数 {n} 人</span>
        </div>
      </div>
      <div className="flex items-center justify-between mb-2 gap-3">
        <p className="text-sm text-slate-600">{kitchenLabel}{data.note ? `　/　${data.note}` : ''}</p>
        {!bulk && (
          <div className="flex items-center gap-2">
            {dirty && (
              <span className="text-xs text-amber-700 bg-amber-50 border border-amber-300 rounded px-2 py-1 print:hidden">
                未保存の主食量で表示中・印刷前に「保存して反映」を
              </span>
            )}
            <button
              onClick={() => window.print()}
              className="bg-emerald-600 text-white text-sm rounded px-4 min-h-[40px] print:hidden"
            >
              印刷
            </button>
          </div>
        )}
      </div>

      {scaled && (
        <div className="mb-3 px-3 py-2 rounded border-2 border-emerald-300 bg-emerald-50 text-emerald-900 text-sm font-bold break-inside-avoid">
          ★ おかずの材料を1,600kcal確保のため <span className="text-lg">×{R.toFixed(2)}倍</span> に自動増量しています
          <span className="font-normal">（主食・おやつ・適量は据置。下表の「1人分・総量」は増量後の量です）</span>
        </div>
      )}

      {/* 印刷は 朝食 / 昼食＋おやつ / 夕食 の3ページ（一括印刷と同じ構成）。
          改頁とヘッダ再掲は print: 限定＝画面表示のボックス構造・余白は不変。 */}
      <div className="work-day-meals">
      {(() => {
        const groups = mealPageGroups(data, R, false)
        return groups.map((g, i) => (
          <div key={g.key} className={i < groups.length - 1 ? 'print:break-after-page' : undefined}>
            {i > 0 && (
              <div className="hidden print:block">
                <SheetHeader data={data} n={n} />
              </div>
            )}
            {g.blocks.map((m) => (
              <MealBlock key={m.key} label={m.label} code={m.code} slots={m.slots} n={n} R={m.R} kcal={mealKcal(m.slots, nx.grainG)} />
            ))}
          </div>
        ))
      })()}
      </div>
    </div>
  )
}

export default function WorkInstruction({ date, data, reload, editable, pickSets, pickSnacks, pickError }: ReportProps) {
  const [mealCount, setMealCount] = useState('30')
  const [bf, setBf] = useState('')
  const [ln, setLn] = useState('')
  const [dn, setDn] = useState('')
  const [snack, setSnack] = useState('')
  const [note, setNote] = useState('')
  const [grainG, setGrainG] = useState(String(STAPLE_DEFAULT_G)) // 主食量(g/食)・既定160
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [grainNotPersisted, setGrainNotPersisted] = useState(false)

  // 画面の値を作った元（最後に知った DB の値）。画面の値と同じ描画の組になるよう state で持つ（2026-11-28 反証）
  const [opened, setOpened] = useState<Panel>(() => panelOf(null))
  const keyRef = useRef('')
  const setPanel = (p: Panel) => {
    setMealCount(p.mealCount)
    setBf(p.bf)
    setLn(p.ln)
    setDn(p.dn)
    setSnack(p.snack)
    setNote(p.note)
    setGrainG(p.grainG)
  }
  const curPanel = (): Panel => ({ mealCount, bf, ln, dn, snack, note, grainG })
  // 選択パネルを触って保存していない時は、画面の中で移る前に確かめる（2026-11-28 点検 中4）
  const panelDirtyRef = useRef(false)
  panelDirtyRef.current = editable && JSON.stringify(curPanel()) !== JSON.stringify(opened)
  useEffect(() => registerUnsaved(() => panelDirtyRef.current), [])

  // data → 選択パネル同期（日付 or レコード変化時は作り直す）
  useEffect(() => {
    const p = panelOf(data)
    keyRef.current = `${date}|${data?.id ?? ''}`
    setOpened(p)
    setPanel(p)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, data?.id])

  // 同じ日の取り直し（他の端末の保存・食数へ反映）は、この画面で触っていない項目にだけ入れる。
  // 触った項目（書きかけ）は残す（2026-11-28 点検 中2）
  useEffect(() => {
    if (keyRef.current !== `${date}|${data?.id ?? ''}`) return
    const next = panelOf(data)
    if (JSON.stringify(next) === JSON.stringify(opened)) return
    setOpened(next)
    setPanel(rebasePanel(curPanel(), opened, next))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  const save = async () => {
    if (saving) return // 二重保存ガード（連打・遅延クリック対策）
    setSaving(true)
    setSaveError(null)
    try {
      // 保存の直前に最新を読み、この画面で触った項目だけを最新に重ねて書く
      // （開いたままの端末が、他の端末で変えた献立・食数・メモを古い値に戻さない＝2026-11-28 点検 中2）
      // 画面の値と開いた時の値は、押した時の同じ描画の組で取る（await の前）
      const mine = curPanel()
      const base = opened
      const key = keyRef.current
      const latest = await fetchDailyMenuByDate(date)
      const p = latest ? rebasePanel(mine, base, panelOf(latest)) : mine
      const n = Number(p.mealCount)
      if (!Number.isInteger(n) || n < 1 || n > 100000) throw new Error('食数は1以上の整数で入力してください')
      const grainSaved =
        p.grainG.trim() === '' ? latest?.stapleGrainG ?? data?.stapleGrainG ?? STAPLE_DEFAULT_G : normalizeGrainG(Number(p.grainG))
      await upsertDailyMenu({
        menu_date: date,
        meal_count: n,
        breakfast_set_id: numOrNull(p.bf),
        lunch_set_id: numOrNull(p.ln),
        dinner_set_id: numOrNull(p.dn),
        snack_dish_id: numOrNull(p.snack),
        note: p.note.trim() || null,
        staple_grain_g: grainSaved,
      })
      // 保存した値（整えた後）を開いた時の値に進める。押した後に触っていない項目は保存した値にそろえる
      // （整えた値・空欄の主食量で「未保存」が残り、移るたびに確かめが出ていた＝2026-11-28 反証 低3）
      if (keyRef.current === key) {
        const sp: Panel = { ...p, mealCount: String(n), note: p.note.trim(), grainG: String(grainSaved) }
        setOpened(sp)
        const keep = (cur: string, was: string, to: string) => (cur === was ? to : cur)
        setMealCount((c) => keep(c, mine.mealCount, sp.mealCount))
        setBf((c) => keep(c, mine.bf, sp.bf))
        setLn((c) => keep(c, mine.ln, sp.ln))
        setDn((c) => keep(c, mine.dn, sp.dn))
        setSnack((c) => keep(c, mine.snack, sp.snack))
        setNote((c) => keep(c, mine.note, sp.note))
        setGrainG((c) => keep(c, mine.grainG, sp.grainG))
      }
      setGrainNotPersisted(!isStapleColAvailable()) // 列欠落フォールバック時は主食量が保存されていない
      reload()
    } catch (e: any) {
      setSaveError(errText(e))
    } finally {
      setSaving(false)
    }
  }

  // 食数は最低1で下限クランプ（DB異常で0/負でも総使用量が全0の不正な作業指示書を出さない）
  const N = Math.max(1, data?.meal_count ?? (Number(mealCount) || 1))
  // 主食量はライブ入力値で再計算（提供量によるエネルギー変動をその場で確認）。保存でDBへ。
  // 空欄は undefined を渡し、保存済み値(なければ既定160)へフォールバックさせる（Number('')=0 の罠を回避）
  const grainEmpty = grainG.trim() === ''
  const grainNum = grainEmpty ? undefined : Number(grainG)
  // メモ/食数/選択変更など栄養に無関係な再レンダーで再計算しないよう data / grainNum 依存でメモ化
  const nx = useMemo(() => (data ? dailyNutritionEx(data, grainNum) : null), [data, grainNum])
  const dirty = !!data && editable && !grainEmpty && normalizeGrainG(grainNum!) !== data.stapleGrainG

  // work-day: 広い画面だけ設定の欄を1行・朝昼夕を横3列にする目印（並べ方は index.css の @media screen だけ＝印刷は不変・2026-12-25）
  return (
    <div className="work-day">
      {editable && (
        <div className="work-day-panel bg-emerald-50 border border-emerald-200 rounded p-3 mb-4 print:hidden">
          {pickError && (
            <p className="text-red-600 text-sm mb-2 bg-red-50 border border-red-200 rounded px-2 py-1">{pickError}</p>
          )}
          <div className="work-day-fields grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className="text-sm font-medium">
              朝食
              <MenuSelect kind="breakfast" items={pickSets} value={bf} onChange={setBf} />
            </label>
            <label className="text-sm font-medium">
              昼食
              <MenuSelect kind="main" items={pickSets} value={ln} onChange={setLn} />
            </label>
            <label className="text-sm font-medium">
              夕食
              <MenuSelect kind="main" items={pickSets} value={dn} onChange={setDn} />
            </label>
            <label className="text-sm font-medium">
              おやつ
              <MenuSelect kind="snack" items={pickSnacks} value={snack} onChange={setSnack} />
            </label>
          </div>
          <div className="work-day-fields2 flex flex-wrap items-end gap-3 mt-3">
            <label className="text-sm font-medium">
              食数(人)
              <input
                type="number"
                min="1"
                step="1"
                value={mealCount}
                onChange={(e) => setMealCount(e.target.value)}
                className="mt-1 block w-24 border rounded px-2 py-2 text-base"
              />
            </label>
            <label className="text-sm font-medium">
              主食量(g/食)
              <input
                type="number"
                min="0"
                step="10"
                value={grainG}
                onChange={(e) => setGrainG(e.target.value)}
                className="mt-1 block w-24 border rounded px-2 py-2 text-base"
              />
              <span className="work-day-hint block text-[15px] text-slate-600 font-normal">ご飯1膳の目安。変更でエネルギー再計算</span>
            </label>
            <label className="text-sm font-medium flex-1 min-w-[12rem]">
              メモ
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="mt-1 block w-full border rounded px-2 py-2 text-sm"
              />
            </label>
            <button
              onClick={save}
              disabled={saving}
              className="bg-emerald-600 text-white rounded px-5 min-h-[44px] disabled:opacity-50"
            >
              {saving ? '保存中…' : '保存して反映'}
            </button>
          </div>
          {saveError && <p className="text-red-600 text-sm mt-2">エラー: {saveError}</p>}
          {grainNotPersisted && (
            <p className="text-amber-700 text-sm mt-2">
              ※この環境では主食量がDBに保存されません（daily_menus への 0004 マイグレーション未適用）。主食量は160g固定で表示されます。
            </p>
          )}
        </div>
      )}

      {!data ? (
        <p className="text-slate-500">
          {date} の献立は未設定です。
          {editable ? '上の欄で選んで「保存して反映」してください。' : '（編集にはログインが必要です）'}
        </p>
      ) : (
        <WorkSheet data={data} n={N} nx={nx!} dirty={dirty} />
      )}
    </div>
  )
}
