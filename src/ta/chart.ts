import type { Chart, TickerDetail } from '../types/api'

export type PriceLevel = { price: number; kinds: ('support' | 'resistance' | 'put' | 'call' | 'pain' | 'high52' | 'low52')[] }
export function mergeLevels(levels: PriceLevel[]): PriceLevel[] {
  const sorted = levels.filter(l => Number.isFinite(l.price)).sort((a,b) => a.price-b.price)
  const result: PriceLevel[] = []
  for (const level of sorted) {
    const last = result.at(-1)
    if (last && (level.price-last.price)/last.price <= .005) last.kinds = [...new Set([...last.kinds,...level.kinds])]
    else result.push({price:level.price,kinds:[...level.kinds]})
  }
  return result
}
export function nearestLevels(chart: Chart, detail: TickerDetail) {
  const n=chart.bars.length-1, s=chart.lines, o=detail.options, close=chart.bars[n].close
  const candidates: PriceLevel[] = []
  if (s.support[n]!=null) candidates.push({price:s.support[n]!,kinds:['support']})
  if (s.resistance[n]!=null) candidates.push({price:s.resistance[n]!,kinds:['resistance']})
  if (s.high52[n]!=null) candidates.push({price:s.high52[n]!,kinds:['high52']})
  if (s.low52[n]!=null) candidates.push({price:s.low52[n]!,kinds:['low52']})
  const hasWalls=detail.indicators.find(i=>i.id==='walls')?.value!=null
  const hasPain=detail.indicators.find(i=>i.id==='maxpain')?.value!=null
  if(hasWalls&&o?.put!=null) candidates.push({price:o.put,kinds:['put']})
  if(hasWalls&&o?.call!=null) candidates.push({price:o.call,kinds:['call']})
  if(hasPain&&o?.pain!=null) candidates.push({price:o.pain,kinds:['pain']})
  // Merge on each side separately so one cluster never straddles the current price.
  const gap = (o?.sigma ?? s.atr[n] ?? 0) / 4
  const eligible = candidates.filter(c => Math.abs(c.price - close) >= gap)
  const below=mergeLevels(eligible.filter(c=>c.price<close)), above=mergeLevels(eligible.filter(c=>c.price>close))
  return [below.at(-1),above[0]].filter((l):l is PriceLevel=>!!l)
}

// Only the currently valid, confirmed pivots, never the accumulated history.
export function currentPivots(chart: Chart): PriceLevel[] {
  const n=chart.bars.length-1, levels:PriceLevel[]=[]
  if(chart.lines.support[n]!=null) levels.push({price:chart.lines.support[n]!,kinds:['support']})
  if(chart.lines.resistance[n]!=null) levels.push({price:chart.lines.resistance[n]!,kinds:['resistance']})
  return mergeLevels(levels)
}
