// ほかのアプリを開く右上の丸（2026-12-26）: care-tools の共通部品を、同じ公開元の隣のフォルダから1本だけ読む。CSP は緩めない。
import { describe, expect, it } from 'vitest'
import { APPNAV_SRC, CSP, appNavPlugin } from '../vite.config'

describe('ほかのアプリを開く丸の読み込み（公開物だけに入れる）', () => {
  it('同じ公開元の隣のフォルダ（../care-tools/）から、版の文字つきで読む', () => {
    expect(APPNAV_SRC).toMatch(/^\.\.\/care-tools\/su-appnav\.js\?v=\d{4}-\d{2}-\d{2}(\.\d+)?$/)
  })

  it('ビルドの時だけ、body の終わりに defer のスクリプトを1本だけ入れる', () => {
    const p = appNavPlugin()
    expect(p.apply).toBe('build')
    const hook = p.transformIndexHtml as () => unknown
    expect(hook()).toEqual([{ tag: 'script', attrs: { src: APPNAV_SRC, defer: true }, injectTo: 'body' }])
  })

  it("CSP は緩めていない（script-src は 'self' だけ・外の配信元を足していない）", () => {
    expect(CSP).toMatch(/(^|; )script-src 'self'(;|$)/)
    expect(CSP).not.toMatch(/unsafe-eval/)
  })
})
