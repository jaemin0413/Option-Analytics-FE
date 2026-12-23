import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { CandlestickSeries, ColorType, createChart, HistogramSeries, LineSeries, LineStyle, type Time } from 'lightweight-charts'
import { oa } from '../api'
import { t } from '../copy'
import { day } from '../format'
import type { MinuteBar } from '../types/api'
import { useLoad } from '../useLoad'
import { Message } from './Content'

// 1일: 캔들 5분·선 1분, 5일: 캔들 30분·선 5분
const sizes = { 1: { candle: 5, line: 1 }, 5: { candle: 30, line: 5 } } as const
function bucket(bars: MinuteBar[], size: number) {
  const out: { time: Time; open: number; high: number; low: number; close: number; volume: number }[] = []
  for (const b of bars) {
    // 축을 한국 시각으로 읽히게 9시간 민다
    const time = (Math.floor(Date.parse(b.barAt) / 6e4 / size) * size * 60 + 32400) as Time, last = out.at(-1)
    if (last?.time === time) { last.high = Math.max(last.high, b.high); last.low = Math.min(last.low, b.low); last.close = b.close; last.volume += b.volume }
    else out.push({ time, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume })
  }
  return out
}

// previousClose·baseSession: 점선으로 긋는 발표 기준일 종가
export function IntradayChart({ symbol, days, kind, previousClose, baseSession, toolbar }: { symbol: string; days: 1 | 5; kind: 'candle' | 'line'; previousClose: number | null; baseSession: string; toolbar: ReactNode }) {
  const host = useRef<HTMLDivElement>(null), legend = useRef<HTMLDivElement>(null)
  const { data, error } = useLoad(() => oa.minuteBars(symbol, days), [symbol, days])
  const size = sizes[days][kind], bars = useMemo(() => bucket(data?.bars ?? [], size), [data, size])
  useEffect(() => {
    const element = host.current
    if (!element || !bars.length) return
    const chart = createChart(element, { autoSize: true, layout: { background: { type: ColorType.Solid, color: '#ffffff' }, textColor: '#6B7684', fontFamily: 'system-ui', fontSize: 11, attributionLogo: false },
      grid: { vertLines: { visible: false }, horzLines: { color: '#F2F4F6' } }, rightPriceScale: { borderColor: '#F2F4F6', minimumWidth: 64 }, timeScale: { borderColor: '#F2F4F6', timeVisible: true, secondsVisible: false },
      handleScroll: { mouseWheel: false, vertTouchDrag: false }, handleScale: { mouseWheel: false } })
    const price = kind === 'candle' ? chart.addSeries(CandlestickSeries, { upColor: '#F04452', downColor: '#3182F6', borderVisible: false, wickUpColor: '#F04452', wickDownColor: '#3182F6', priceLineVisible: false })
      : chart.addSeries(LineSeries, { color: '#333D4B', lineWidth: 2, priceLineVisible: false })
    price.setData(bars.map(b => kind === 'candle' ? b : { time: b.time, value: b.close }) as never)
    const base = days === 1 ? previousClose : null
    if (base != null) price.createPriceLine({ price: base, color: '#8B95A1', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '' })
    const volume = chart.addSeries(HistogramSeries, { priceScaleId: 'volume', priceLineVisible: false, lastValueVisible: false })
    volume.priceScale().applyOptions({ scaleMargins: { top: .84, bottom: 0 } }); price.priceScale().applyOptions({ scaleMargins: { top: .1, bottom: .2 } })
    volume.setData(bars.map(b => ({ time: b.time, value: b.volume, color: b.close >= b.open ? '#FFD4D6' : '#C9E2FF' })))
    const note = base == null ? '' : t('intraday.baseClose', { date: day(baseSession), price: base.toFixed(2) })
    const show = (b?: typeof bars[number]) => { if (legend.current) legend.current.textContent = b ? t('chart.ohlc', { date: new Date(Number(b.time) * 1000).toISOString().slice(5, 16).replace('T', ' '), open: b.open.toFixed(2), high: b.high.toFixed(2), low: b.low.toFixed(2), close: b.close.toFixed(2) }) : note }
    show(); chart.subscribeCrosshairMove(e => show(bars.find(b => b.time === e.time))); chart.timeScale().fitContent()
    return () => chart.remove()
  }, [bars, kind, days, previousClose, baseSession])
  return <section className="chart-card card" id="technical-chart"><div className="chart-toolbar row spread">{toolbar}</div>
    {bars.length ? <><div className="chart-wrap"><div className="chart-key small" ref={legend} /><div className="chart-host" ref={host} role="img" aria-label={t('intraday.label', { symbol, days })} /></div>
      <p className="small"><Message id="intraday.note" vars={{ size }} /></p>
      <p className="chart-credit small"><a href="https://www.tradingview.com/" target="_blank" rel="noreferrer">TradingView</a> · Lightweight Charts™</p></>
      : error ? <p className="err" role="alert"><Message id="load.error" vars={{ message: error }} /></p> : <p className="empty"><Message id={data ? 'intraday.empty' : 'load.pending'} /></p>}
  </section>
}
