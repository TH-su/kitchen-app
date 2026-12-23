/** 同じ食材が2行ある料理（保存では1行しか残せないため、先に知らせる） */
export function duplicateIngredients(m: { label: string; name: string; rows: { name: string }[] }[]): string[] {
  const out: string[] = []
  for (const s of m) {
    if (!s.name.trim()) continue
    const seen = new Set<string>()
    const dup = new Set<string>()
    for (const r of s.rows) {
      const n = r.name.trim()
      if (!n) continue
      if (seen.has(n)) dup.add(n)
      seen.add(n)
    }
    for (const n of dup) out.push(`${s.label}の「${n}」`)
  }
  return out
}
