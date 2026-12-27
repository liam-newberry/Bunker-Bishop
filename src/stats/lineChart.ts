// One line on a grid, with a tip on each point. Tips and labels go in as HTML: numbers and our own words only.
export function lineChart(points: { value: number; tip: string }[], label: string, { step = 100, pad = 20, top = Infinity, width = 620 } = {}) {
  const values = points.map((p) => p.value)
  const low = Math.floor((Math.min(...values) - pad) / step) * step
  const high = Math.min(top, Math.ceil((Math.max(...values) + pad) / step) * step)
  const right = width - 12
  const x = (i: number) => 48 + (points.length > 1 ? i / (points.length - 1) : 0.5) * (right - 48)
  const y = (v: number) => 10 + (1 - (v - low) / (high - low)) * 170
  const grid = [low, (low + high) / 2, high]
    .map((v) => `<line x1="48" x2="${right}" y1="${y(v)}" y2="${y(v)}"/><text x="40" y="${y(v) + 4}">${v}</text>`)
    .join('')
  const line = values.map((v, i) => `${x(i)},${y(v)}`).join(' ')
  const dots = points
    .map(({ value, tip }, i) => `<g><circle class="hit" cx="${x(i)}" cy="${y(value)}" r="10"/><circle class="dot" cx="${x(i)}" cy="${y(value)}" r="${points.length > width / 16 ? 0 : 4}"/><title>${tip}</title></g>`)
    .join('')
  return `<svg class="chart" viewBox="0 0 ${width} 190" role="img" aria-label="${label}">
    <defs><linearGradient id="chart-fill" x2="0" y2="1"><stop stop-color="var(--gold)" stop-opacity=".26"/><stop offset="1" stop-color="var(--gold)" stop-opacity="0"/></linearGradient></defs>
    ${grid}<polygon points="${x(0)},180 ${line} ${x(values.length - 1)},180"/><polyline points="${line}"/>${dots}
    <circle class="last" cx="${x(values.length - 1)}" cy="${y(values[values.length - 1])}" r="4.5"/></svg>`
}
