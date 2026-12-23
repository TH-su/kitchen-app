// 保存・読み込みの失敗を、職員に分かる日本語にする（2026-12-23）。
// 以前は「TypeError: Failed to fetch」「new row violates…」などの英語がそのまま画面に出ていた。
// 日本語で書かれた文（この画面が自分で出した断り）はそのまま返し、知らない英語の文は後ろに小さく残す（問い合わせの手がかり）。
export function errText(e: unknown): string {
  const raw = String((e as any)?.message ?? e ?? '').trim()
  const code = String((e as any)?.code ?? '')
  if (/[ぁ-んァ-ヶ一-龠]/.test(raw)) return raw
  if (/failed to fetch|networkerror|load failed|network request failed|timeout|timed out|aborted/i.test(raw))
    return '通信できませんでした。電波の状態を確かめて、もう一度お試しください。'
  if (code === '42501' || /row-level security|permission denied/i.test(raw))
    return 'このアカウントでは、この操作ができません。管理者に知らせてください。'
  if (/jwt|not authenticated|invalid refresh token/i.test(raw) || code === 'PGRST301' || code === 'PGRST303')
    return 'ログインが切れています。もう一度ログインしてください。'
  if (code === '23505' || /duplicate key/i.test(raw)) return '同じ番号・名前がすでに登録されています。'
  if (code === '23503' || /foreign key/i.test(raw)) return 'ほかの記録で使われているため、この操作ができません。'
  return `うまくいきませんでした。もう一度お試しください${raw ? `（${raw.slice(0, 120)}）` : ''}`
}
