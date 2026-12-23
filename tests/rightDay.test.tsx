// 日付を移った時に前の日の値を使わない（useLoader の current）・失敗の文・同じ食材の2行（2026-12-23）
import { afterEach, describe, expect, it } from 'vitest'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { useLoader } from '../src/hooks/useLoader'
import { errText } from '../src/lib/errText'
import { duplicateIngredients } from '../src/lib/recipeCheck'

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
let root: ReactTestRenderer | null = null
afterEach(() => { act(() => root?.unmount()); root = null })

describe('useLoader の current', () => {
  it('依存（日付）が変わった描画から、読み終わるまで false', async () => {
    const wait: Record<string, (v: string | null) => void> = {}
    const seen: Array<[string, string | null, boolean]> = []
    function P({ d }: { d: string }) {
      const { data, current } = useLoader(() => new Promise<string | null>((r) => { wait[d] = r }), [d])
      seen.push([d, data, current])
      return null
    }
    await act(async () => { root = create(<P d="1" />) })
    expect(seen.at(-1)).toEqual(['1', null, false])
    await act(async () => { wait['1']('一日') })
    expect(seen.at(-1)).toEqual(['1', '一日', true])
    await act(async () => { root!.update(<P d="2" />) })
    expect(seen.filter((x) => x[0] === '2').every((x) => x[2] === false)).toBe(true) // 最初の描画から false
    await act(async () => { wait['2'](null) }) // 未登録の日（null）でも読み終われば true
    expect(seen.at(-1)).toEqual(['2', null, true])
  })
})

describe('失敗の文', () => {
  it('英語の失敗を日本語にし、日本語の断りはそのまま', () => {
    expect(errText(new TypeError('Failed to fetch'))).toMatch(/^通信できませんでした/)
    expect(errText({ code: '42501', message: 'new row violates row-level security policy' })).toMatch(/この操作ができません/)
    expect(errText(new Error('食数は1以上の整数で入力してください'))).toBe('食数は1以上の整数で入力してください')
    expect(errText(new Error('boom'))).toMatch(/^うまくいきませんでした.*boom/)
    expect(errText(null)).toMatch(/^うまくいきませんでした/)
  })
})

describe('同じ食材の2行', () => {
  it('料理ごとに見つけ、別の料理の同じ食材・空の行は数えない', () => {
    const s = (label: string, name: string, ...n: string[]) => ({ label, name, rows: n.map((x) => ({ name: x })) })
    expect(duplicateIngredients([s('メイン', '架空焼き', '塩', '油', ' 塩 ', '', ''), s('汁物', '架空汁', '塩')])).toEqual(['メインの「塩」'])
    expect(duplicateIngredients([s('メイン', '', '塩', '塩')])).toEqual([])
  })
})
