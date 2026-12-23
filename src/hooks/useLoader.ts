import { useEffect, useRef, useState } from 'react'
import { errText } from '../lib/errText'

// 非同期データローダ。世代ガードにより、
//  - 高速切替時に遅れて返った stale 応答が新しい結果を上書きしない
//  - アンマウント後の setState を行わない
// current は「今の data が、今の deps（日付・番号など）で読んだものか」。deps が変わってから読み終わるまでは false
//   （前の日の値を、移った先の日の値として見せない・保存させないため＝2026-12-23）。
// reload() は最新の loader クロージャで再取得する（realtime/focus 用）。
export function useLoader<T>(loader: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null)
  const [loadedDeps, setLoadedDeps] = useState<unknown[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const gen = useRef(0)
  const loaderRef = useRef(loader)
  loaderRef.current = loader
  const depsRef = useRef(deps)
  depsRef.current = deps

  const run = () => {
    const my = ++gen.current
    const forDeps = depsRef.current
    setLoading(true)
    loaderRef
      .current()
      .then((d) => {
        if (my !== gen.current) return
        setData(d)
        setLoadedDeps(forDeps)
        setError(null)
      })
      .catch((e) => {
        if (my !== gen.current) return
        setError(errText(e))
      })
      .finally(() => {
        if (my !== gen.current) return
        setLoading(false)
      })
  }

  useEffect(() => {
    run()
    return () => {
      // アンマウント／依存変更で世代を進め、in-flight 応答を無効化
      gen.current++
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  const current = !!loadedDeps && loadedDeps.length === deps.length && deps.every((d, i) => Object.is(d, loadedDeps[i]))

  return { data, loading, error, current, reload: run }
}
