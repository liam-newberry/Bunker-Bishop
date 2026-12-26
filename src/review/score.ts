/** The number on the evaluation bar: short enough to be read there. `cp` is from White's side. */
export const barText = (cp: number) => {
  if (Math.abs(cp) >= 10_000) return cp > 0 ? 'M' : '-M'
  const pawns = cp / 100
  return `${cp > 0 ? '+' : ''}${Math.abs(pawns) >= 9.95 ? Math.round(pawns) : pawns.toFixed(1)}`
}
