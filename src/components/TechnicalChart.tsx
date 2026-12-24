import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { CandlestickSeries, ColorType, createChart, HistogramSeries, LineSeries, LineStyle, type Time, type IChartApi, type ISeriesApi, type MouseEventParams } from 'lightweight-charts'
import { t } from '../copy'
import type { CategoryId, Chart, IndicatorId, Series, TickerDetail } from '../types/api'
import { nearestLevels, mergeLevels, currentPivots, type PriceLevel } from '../ta/chart'
import { thresholds, type ChartView } from '../ta/rules'
import { copyId, indicatorName } from '../ta/labels'
import { Message, Tip } from './Content'
import { signed } from '../format'
import { monthDay, monthlyReference, optionsState } from '../ta/presentation'

type Runtime = { chart:IChartApi; candles:ISeriesApi<'Candlestick'>; series:ISeriesApi<'Line'|'Histogram'>[]; levels:ReturnType<ISeriesApi<'Candlestick'>['createPriceLine']>[] }
const variants:Partial<Record<CategoryId,IndicatorId[]>>={trend:['ma','ichimoku','donchian'],momentum:['rsi','stochastic','roc'],volume:['obv','vr','mfi']}
const levelName = (level:PriceLevel,close:number) => `${t(level.price<close?'chart.support':'chart.resistance')} ${level.price.toFixed(2)} · ${level.kinds.map(k=>t(`level.${k}`)).join('·')}`
// data: GET /api/tickers/{symbol}/chart, detail: GET /api/tickers/{symbol}
export function TechnicalChart({ data, detail, view, onIndicator, clearLens, period, kind, toolbar }: { data:Chart; detail:TickerDetail; view:ChartView; onIndicator:(lens:CategoryId,id:IndicatorId)=>void; clearLens:()=>void; period:number; kind:'candle'|'line'; toolbar:ReactNode }) {
  const host=useRef<HTMLDivElement>(null), overlay=useRef<SVGSVGElement>(null), ribbon=useRef<HTMLDivElement>(null), legend=useRef<HTMLDivElement>(null), runtime=useRef<Runtime|null>(null)
  const {lens,indicator}=view
  const state=optionsState(detail.options), monthly=state==='monthly'
  // strikes를 센 만기(API.md 2절). 행사가 잔고 머리에 붙인다
  const date=monthDay(detail.options?.strikesExpiry)
  const expiry=date?t(monthly?'chart.monthlyExpiry':'chart.expiry',{date}):''
  // 월물 잔고는 점수에 안 쓴 값이라 옵션 포지션 보기에서만 그린다
  const inventory=useMemo(()=>{const o=detail.options;return o&&(!monthly||lens==='positioning')?o.strikes.map(s=>({...s,kinds:(['put','call','pain'] as const).filter(k=>o[k]===s.strike)})):[]},[detail,monthly,lens])
  const cloud=useMemo(()=>[...data.bars.map((bar,i)=>({time:bar.time,a:data.lines.spanA[i],b:data.lines.spanB[i]})),...data.ichimokuFuture],[data])
  const records=useMemo(()=>data.bars.map((bar,i)=>({time:bar.time,grade:data.stored.grade[i],score:data.stored.score[i],source:data.stored.source[i]})),[data])
  const close=data.bars.at(-1)!.close, defaultLevels=useMemo(()=>nearestLevels(data,detail),[data,detail])
  const isCloud=indicator==='ichimoku', n=data.bars.length-1
  const cloudTop=Math.max(data.lines.spanA[n]!,data.lines.spanB[n]!), cloudBottom=Math.min(data.lines.spanA[n]!,data.lines.spanB[n]!)
  const selected=detail.indicators.find(v=>v.id===indicator)
  const noData=!!lens&&!!selected&&selected.value==null&&!monthlyReference(detail.options,selected.id)
  const missing=lens==='positioning'&&state==='noWeekly'?'options.noWeekly':'indicator.missing'
  const normalLegend=JSON.stringify((()=>{
    const entries:{text:string;color?:string}[]=[]
    const add=(text:string,color?:string)=>entries.push({text,color})
    const ma=(days:20|50|200,color:string)=>add(t('chart.maValue',{days,value:data.lines[`ma${days}`][n]?.toFixed(2)??'—'}),color)
    if(noData){add(t(missing));return entries}
    if(lens===null){ma(50,'#bf8620');ma(200,'#795ca7')}
    else if(indicator==='ichimoku'){add(t('chart.tenkan'),'#3182F6');add(t('chart.kijun'),'#bf8620')}
    else if(indicator==='adx'){add('ADX','#3182F6');add('+DI','#F04452');add('−DI','#bf8620')}
    else if(indicator==='stochastic'){add('K','#3182F6');add('D','#bf8620')}
    else if(lens==='trend'){
      if(indicator==='ma'){ma(20,'#299786');ma(50,'#bf8620');ma(200,'#795ca7')}
      else if(indicator!=='macd')add(indicatorName(indicator!))
      add('MACD','#3182F6');add(t('chart.signal'),'#bf8620')
    }else if(indicator)add(indicatorName(indicator))
    return entries
  })())
  useEffect(()=>{
    if(!host.current) return
    const element=host.current
    const chart=createChart(element,{width:element.clientWidth,height:element.clientHeight,
      layout:{background:{type:ColorType.Solid,color:'#ffffff'},textColor:'#6B7684',fontFamily:'system-ui',fontSize:11,attributionLogo:false},
      grid:{vertLines:{visible:false},horzLines:{color:'#F2F4F6'}},
      rightPriceScale:{borderColor:'#F2F4F6',minimumWidth:64},
      timeScale:{borderColor:'#F2F4F6',rightOffset:3},
      handleScroll:{mouseWheel:false,pressedMouseMove:true,horzTouchDrag:true,vertTouchDrag:false},handleScale:{mouseWheel:false,pinch:true,axisPressedMouseMove:true}})
    const candles=chart.addSeries(CandlestickSeries,{upColor:'#F04452',downColor:'#3182F6',borderVisible:false,wickUpColor:'#F04452',wickDownColor:'#3182F6',priceLineVisible:false,priceLineColor:'#333D4B',lastValueVisible:true,
      priceFormat:{type:'price',precision:2,minMove:.01}})
    candles.setData(data.bars.map(b=>({...b,time:b.time as Time})))
    runtime.current={chart,candles,series:[],levels:[]}
    let width=element.clientWidth,height=element.clientHeight
    const observer=new ResizeObserver(()=>{if(width===element.clientWidth&&height===element.clientHeight)return;const range=chart.timeScale().getVisibleLogicalRange();width=element.clientWidth;height=element.clientHeight;chart.applyOptions({width,height});if(range)chart.timeScale().setVisibleLogicalRange(range)})
    observer.observe(element)
    return ()=>{observer.disconnect();chart.remove();runtime.current=null}
  },[data])
  useEffect(()=>{
    const rt=runtime.current
    if(!rt || !host.current) return
    const {chart,candles}=rt, s=data.lines, element=host.current
    const range=chart.timeScale().getVisibleLogicalRange()
    rt.series.forEach(series=>chart.removeSeries(series));rt.series=[]
    rt.levels.forEach(level=>candles.removePriceLine(level));rt.levels=[]
    candles.setData([...data.bars.map(b=>({...b,time:b.time as Time})),...(isCloud?data.ichimokuFuture.map(b=>({time:b.time as Time})):[])])
    let priceLines=0
    // 선 보기: 캔들은 축·좌표 계산용으로 남기고 투명하게 둔다
    const [up,down]=kind==='line'?['transparent','transparent']:['#F04452','#3182F6']
    candles.applyOptions({upColor:up,wickUpColor:up,downColor:down,wickDownColor:down})
    function line(values:Series,color:string,pane=0,scale?:string) {
      const series=chart.addSeries(LineSeries,{color,lineWidth:1,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false,...(scale?{priceScaleId:scale}:{})},pane)
      series.setData(values.flatMap((value,i)=>value==null?[]:[{time:data.bars[i].time as Time,value}]))
      rt!.series.push(series);if(pane===0)priceLines++;return series
    }
    if(kind==='line')line(data.bars.map(b=>b.close),'#333D4B').applyOptions({lineWidth:2})
    const aux=(values:Series,color='#3182F6',scale?:string)=>line(values,color,1,scale)
    function volumeBars() {
      const volume=chart.addSeries(HistogramSeries,{priceLineVisible:false,lastValueVisible:false,priceScaleId:'volume'},1)
      volume.priceScale().applyOptions({scaleMargins:{top:.65,bottom:0}})
      volume.setData(data.bars.flatMap(b=>b.volume==null?[]:[{time:b.time as Time,value:b.volume,color:b.close>=b.open?'#FFD4D6':'#C9E2FF'}]))
      rt!.series.push(volume)
    }
    function macd() {const o=aux(s.macd.line);aux(s.macd.signal,'#bf8620');const hist=chart.addSeries(HistogramSeries,{priceLineVisible:false,lastValueVisible:false},1);hist.setData(s.macd.histogram.flatMap((value,i)=>value==null?[]:[{time:data.bars[i].time as Time,value,color:value>=0?'#FFD4D6':'#C9E2FF'}]));rt!.series.push(hist);return o}
    let oscillator:ISeriesApi<'Line'>|null=null, limits=indicator?thresholds[indicator]??[]:[]
    let levels=defaultLevels
    if(lens===null) {line(s.ma50,'#bf8620');line(s.ma200,'#795ca7')}
    if(lens==='trend') {
      if(isCloud) {
        levels=[];line(s.tenkan,'#3182F6');line(s.kijun,'#bf8620')
        // Transparent scale carriers include both cloud edges in auto-scaling; SVG paints the fill.
        for(const key of ['a','b'] as const) {const proxy=chart.addSeries(LineSeries,{color:'transparent',lineWidth:1,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false});proxy.setData(cloud.flatMap(c=>c[key]==null?[]:[{time:c.time as Time,value:c[key]!}]));rt.series.push(proxy)}
      } else {
        if(indicator==='donchian'){line(s.donHigh,'#b77b34');line(s.donLow,'#299786')}
        else {if(indicator==='ma')line(s.ma20,'#299786');line(s.ma50,'#bf8620');line(s.ma200,'#795ca7')}
        if(indicator==='adx') {oscillator=aux(s.adx);aux(s.plus,'#F04452');aux(s.minus,'#bf8620')}
        else {oscillator=macd();limits=[0]}
      }
    }
    if(lens==='momentum') {oscillator=aux(indicator==='stochastic'?s.stochK:indicator==='roc'?s.roc:s.rsi);if(indicator==='stochastic')aux(s.stochD,'#bf8620')}
    if(lens==='volatility') {
      if(indicator==='atr'||indicator==='rv')oscillator=aux(indicator==='atr'?s.atr:s.rv)
      else {line(s.bbUpper,'#B0B8C1');line(s.bbLower,'#B0B8C1');if(indicator==='bollinger')line(s.ma20,'#8B95A1');oscillator=aux(indicator==='bollinger'?s.bbPercent:s.bbWidth)
        if(indicator==='squeeze')limits=selected?.extra==null?[]:[selected.extra]
      }
    }
    if(lens==='volume') {
      if(['obv','vr','vwap'].includes(indicator??''))line(s.vwap,'#299786')
      if(indicator==='vr')oscillator=aux(s.vr)
      else if(indicator==='mfi')oscillator=aux(s.mfi)
      else if(indicator==='cmf')oscillator=aux(s.cmf)
      else if(indicator==='relativeVolume') {volumeBars();aux(s.volumeMa,'#bf8620','volume');oscillator=aux(s.relativeVolume)}
      else {volumeBars();if(indicator!=='vwap'){oscillator=aux(s.obv);aux(s.obvMa,'#bf8620')}}
    }
    if(lens==='options' && !noData) oscillator=aux(indicator==='iv'?data.stored.ivRank:data.stored.pcrRank)
    if(lens==='market'&&!noData)oscillator=aux(indicator==='breadth'?data.stored.breadth:data.stored.sentiment)
    if(lens==='levels') {
      const pivots=currentPivots(data)
      const extremes:PriceLevel[]=[]
      if(s.high52[n]!=null)extremes.push({price:s.high52[n]!,kinds:['high52']})
      if(s.low52[n]!=null)extremes.push({price:s.low52[n]!,kinds:['low52']})
      // Keep the exact 52-week prices even when nearby swing levels are merged.
      levels=indicator==='swing'?pivots:[...pivots.filter(p=>!extremes.some(e=>Math.abs(p.price-e.price)/e.price<=.005)),...extremes]
    }
    if(lens==='positioning')levels=noData||!detail.options?[]:mergeLevels(indicator==='maxpain'?(detail.options.pain==null?[]:[{price:detail.options.pain,kinds:['pain']}]):[...(detail.options.put==null?[]:[{price:detail.options.put,kinds:['put' as const]}]),...(detail.options.call==null?[]:[{price:detail.options.call,kinds:['call' as const]}])])
    // Default price window has four lines at most. Other indicator lenses reserve their line budget.
    if(lens && !['levels','positioning'].includes(lens)) levels=[]
    for(const level of levels)rt.levels.push(candles.createPriceLine({price:level.price,color:level.price<close?'#3182F6':'#F04452',lineWidth:1,lineStyle:LineStyle.Dashed,axisLabelVisible:lens===null||lens==='positioning'||level.kinds.some(k=>k==='high52'||k==='low52'),title:''}))
    if(isCloud)for(const [price,title] of [[cloudTop,t('chart.cloudTop')],[cloudBottom,t('chart.cloudBottom')]] as const)rt.levels.push(candles.createPriceLine({price,color:price<close?'#3182F6':'#F04452',lineVisible:false,axisLabelVisible:true,title}))
    if(oscillator) {
      if(['rsi','stochastic','mfi','pcr','iv','sentiment','breadth'].includes(indicator??''))oscillator.applyOptions({autoscaleInfoProvider:()=>({priceRange:{minValue:0,maxValue:100}})})
      for(const price of limits)oscillator.createPriceLine({price,color:'#8B95A1',lineWidth:1,lineStyle:LineStyle.Dashed,axisLabelVisible:true,title:''})
    }
    chart.panes()[1]?.setHeight(element.clientHeight<400?80:110)
    if(range)chart.timeScale().setVisibleLogicalRange(range)
    Object.assign(element.dataset,{lineCount:String(priceLines+levels.length),axisLabels:String(1+(isCloud?2:levels.filter(l=>lens===null||lens==='positioning'||l.kinds.some(k=>k==='high52'||k==='low52')).length)),aux:String(chart.panes().length-1),indicator:indicator??'',lens:lens??'',thresholds:JSON.stringify(limits),futureBars:isCloud?String(data.ichimokuFuture.length):'0',cloudToday:JSON.stringify({a:s.spanA[n],b:s.spanB[n]}),grade:detail.analysis.grade,noData:String(noData),levels:JSON.stringify(levels),currentPriceColor:'#333D4B'})
    const resetLegend=()=>{if(!legend.current)return;legend.current.replaceChildren();for(const entry of JSON.parse(normalLegend) as {text:string;color?:string}[]){const span=document.createElement('span');span.textContent=entry.text;span.className='series-key';if(entry.color)span.style.color=entry.color;legend.current.append(span)}}
    const oiLegend=(item:typeof inventory[number])=>{if(legend.current)legend.current.textContent=t('chart.oiValue',{strike:item.strike.toFixed(2),call:item.call.toLocaleString('en-US'),put:item.put.toLocaleString('en-US')})}
    const crosshair=(event:MouseEventParams<Time>)=>{
      const bar=event.time?data.bars.find(b=>b.time===event.time):undefined
      if(!bar||!event.point){resetLegend();return}
      if(legend.current)legend.current.textContent=t('chart.ohlc',{date:t('chart.date',{month:Number(bar.time.slice(5,7)),day:Number(bar.time.slice(8,10))}),open:bar.open.toFixed(2),high:bar.high.toFixed(2),low:bar.low.toFixed(2),close:bar.close.toFixed(2)})
    }
    chart.subscribeCrosshairMove(crosshair);resetLegend()
    function paint() {
      if(!overlay.current||!ribbon.current)return
      const width=element.clientWidth-chart.priceScale('right').width(), height=chart.panes()[0].getHeight(), svg=overlay.current
      svg.setAttribute('viewBox',`0 0 ${element.clientWidth} ${element.clientHeight}`);svg.replaceChildren()
      const node=(tag:string,attrs:Record<string,string|number>,text?:string)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v]of Object.entries(attrs))e.setAttribute(k,String(v));if(text)e.textContent=text;svg.append(e);return e}
      const rect=(x:number,y:number,w:number,h:number,fill:string)=>node('rect',{x,y,width:w,height:h,fill})
      element.dataset.visibleRange=JSON.stringify(chart.timeScale().getVisibleLogicalRange())
      const low=detail.options?.low,high=detail.options?.high
      if(low!=null&&high!=null){const y1=candles.priceToCoordinate(high),y2=candles.priceToCoordinate(low);if(y1!=null&&y2!=null)rect(0,Math.max(0,y1),width,Math.max(0,Math.min(height,y2)-Math.max(0,y1)),'#F2F4F644')}
      if(isCloud){
        node('defs',{})
        const clip=document.createElementNS('http://www.w3.org/2000/svg','clipPath');clip.id='cloud-clip';const r=document.createElementNS('http://www.w3.org/2000/svg','rect');r.setAttribute('width',String(width-(inventory.length&&element.clientWidth>600?84:0)));r.dataset.cloudClip='true';r.setAttribute('height',String(height));clip.append(r);svg.firstElementChild?.append(clip)
        let count=0
        const polygon=(points:number[][],up:boolean)=>{node('polygon',{points:points.map(p=>p.join(',')).join(' '),fill:up?'#FFB3B866':'#90C2FF66','clip-path':'url(#cloud-clip)',class:'ichimoku-cloud','data-up':String(up)});count++}
        for(let i=1;i<cloud.length;i++){
          const prev=cloud[i-1],curr=cloud[i]
          if(prev.a==null||prev.b==null||curr.a==null||curr.b==null)continue
          const x1=chart.timeScale().timeToCoordinate(prev.time as Time),x2=chart.timeScale().timeToCoordinate(curr.time as Time)
          if(x1==null||x2==null||x2<0||x1>width)continue
          const a1=candles.priceToCoordinate(prev.a),b1=candles.priceToCoordinate(prev.b),a2=candles.priceToCoordinate(curr.a),b2=candles.priceToCoordinate(curr.b)
          if(a1==null||b1==null||a2==null||b2==null)continue
          const d1=prev.a-prev.b,d2=curr.a-curr.b
          if(d1*d2<0){const f=d1/(d1-d2),x=x1+(x2-x1)*f,y=a1+(a2-a1)*f;polygon([[x1,a1],[x,y],[x1,b1]],d1>0);polygon([[x,y],[x2,a2],[x2,b2]],d2>0)}
          else polygon([[x1,a1],[x2,a2],[x2,b2],[x1,b1]],d1>0)
        }
        element.dataset.cloudPolygons=String(count)
        const today=chart.timeScale().timeToCoordinate(data.bars[n].time as Time)
        if(today!=null)node('line',{x1:today,y1:24,x2:today,y2:height-6,stroke:'#8B95A1','stroke-dasharray':'3 3',class:'cloud-today'})
      }
      if(lens==='levels'&&indicator!=='swing')for(const [price,name]of [[s.high52[n],t('level.high52')],[s.low52[n],t('level.low52')]] as const){if(price==null)continue;const y=candles.priceToCoordinate(price);if(y==null)continue;const outside=y<26||y>height-20;node('text',{x:6,y:Math.max((legend.current?.offsetHeight??20)+22,Math.min(height-14,y-4)),fill:'#6B7684','font-size':10,class:outside?'level-edge':'level-label'},t('chart.offscreen',{name,price:price.toFixed(2),arrow:outside?(y<26?'↑':'↓'):''}))}
      if(oscillator&&chart.panes()[1]&&limits.length>=2&&['rsi','stochastic','mfi','bollinger'].includes(indicator??'')){
        const paneHeight=chart.panes()[1].getHeight(),top=height+1,yHigh=oscillator.priceToCoordinate(limits.at(-1)!),yLow=oscillator.priceToCoordinate(limits[0])
        if(yHigh!=null&&yLow!=null){rect(0,top,width,Math.max(0,Math.min(paneHeight,yHigh)),'#FFEEEE99');rect(0,top+Math.max(0,yLow),width,Math.max(0,paneHeight-Math.max(0,yLow)),'#E8F3FF99')}
      }
      if(oscillator&&indicator==='squeeze'&&limits.length){const y=oscillator.priceToCoordinate(limits[0]),paneHeight=chart.panes()[1]?.getHeight()??0;if(y!=null)rect(0,height+Math.max(0,y),width,Math.max(0,paneHeight-y),'#F2F4F655')}
      if(inventory.length&&element.clientWidth>600){
        const max=Math.max(...inventory.flatMap(o=>[o.put,o.call])),center=width-43
        if(expiry)node('text',{x:center,y:19,'text-anchor':'middle',fill:'#6B7684','font-size':9,class:'oi-expiry'},expiry)
        node('text',{x:center,y:30,'text-anchor':'middle',fill:'#6B7684','font-size':9,class:'oi-column'},t('chart.oiLegend'))
        for(const item of inventory){const y=candles.priceToCoordinate(item.strike);if(y==null||y<38||y>=height-8)continue
          const pw=item.put/max*38,cw=item.call/max*38;rect(center-pw,y-2,pw,4,lens==='positioning'?'#3182F6':'#90C2FF').classList.add('oi-mark');rect(center,y-2,cw,4,lens==='positioning'?'#F04452':'#FFB3B8').classList.add('oi-mark')
          const hit=node('rect',{x:width-82,y:y-3,width:82,height:6,fill:'transparent',class:'oi-hit','data-strike':item.strike,'pointer-events':'all'});hit.addEventListener('pointerenter',()=>oiLegend(item));hit.addEventListener('pointerleave',resetLegend)
        }
      }
      ribbon.current.replaceChildren();ribbon.current.style.top=`${height-6}px`;ribbon.current.style.width=`${width}px`
      for(const [i,record]of records.entries()) {if(record.grade==null||record.score==null)continue;const x=chart.timeScale().timeToCoordinate(record.time as Time);if(x==null||x<0||x>width)continue
        const next=chart.timeScale().logicalToCoordinate((i+1) as never),cell=document.createElement('span');cell.style.left=`${x}px`;cell.style.width=`${Math.max(2,next==null?5:next-x+1)}px`
        cell.style.background=record.grade==='REFERENCE'?'#FFFFFF':record.grade==='NEUTRAL'?'#F2F4F6':record.score>0?(record.grade==='STRONG_UP'?'#FFB3B8':'#FFD4D6'):(record.grade==='STRONG_DOWN'?'#90C2FF':'#C9E2FF')
        // 실채점 발표가 없던 날은 백테스트 값이라 옅게 그려 구분한다.
        if(record.source==='BACKTEST')cell.style.opacity='.4'
        cell.title=`${record.time.slice(5)} ${t(`grade.${copyId[record.grade]}`)} ${signed(record.score,1)}${record.source==='BACKTEST'?' · '+t('mode.backtest'):''}`;ribbon.current.append(cell)
      }
    }
    let frame=0
    const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(paint)},drag=(e:PointerEvent)=>{if(e.buttons)schedule()}
    chart.timeScale().subscribeVisibleLogicalRangeChange(schedule)
    const observer=new ResizeObserver(schedule);observer.observe(element);element.addEventListener('pointermove',drag);element.addEventListener('pointerleave',resetLegend);element.addEventListener('touchend',resetLegend);element.addEventListener('wheel',schedule);schedule()
    // Auxiliary-axis widths settle during chart layout; restore the same time window afterwards.
    const restoreFrame=requestAnimationFrame(()=>{if(range)chart.timeScale().setVisibleLogicalRange(range);schedule()})
    return ()=>{cancelAnimationFrame(frame);cancelAnimationFrame(restoreFrame);observer.disconnect();chart.unsubscribeCrosshairMove(crosshair);chart.timeScale().unsubscribeVisibleLogicalRangeChange(schedule);element.removeEventListener('pointermove',drag);element.removeEventListener('pointerleave',resetLegend);element.removeEventListener('touchend',resetLegend);element.removeEventListener('wheel',schedule)}
  },[data,detail,lens,indicator,isCloud,inventory,records,close,defaultLevels,cloud,cloudTop,cloudBottom,n,normalLegend,noData,selected,expiry,kind])
  useEffect(()=>{
    const rt=runtime.current
    if(!rt)return
    const apply=()=>{const width=(host.current?.clientWidth??400)-64,gutter=(host.current?.clientWidth??0)>600?84:0;rt.chart.timeScale().applyOptions({barSpacing:Math.max(.5,(width-gutter)/period),rightOffsetPixels:gutter||12})}
    apply();const frame=requestAnimationFrame(apply);return ()=>cancelAnimationFrame(frame)
  },[period,data])
  const cloudCaption=close>cloudTop?'chart.cloudAbove':close<cloudBottom?'chart.cloudBelow':'chart.cloudInside'
  return <section className="chart-card card" id="technical-chart">
    <div className="chart-toolbar row spread">{toolbar}{lens&&indicator&&<button className="lens-chip" onClick={clearLens}><Message id="chart.view" vars={{category:t(`cat.${lens}`),indicator:indicatorName(indicator)}} /> ×</button>}</div>
    {lens&&variants[lens]&&<div className="chips lens-variants">{variants[lens]!.map(id=><button key={id} aria-pressed={indicator===id} onClick={()=>onIndicator(lens,id)}>{indicatorName(id)}</button>)}</div>}
    <div className="chart-wrap"><div className="chart-key small" ref={legend} aria-live="off" /><div className="chart-host" ref={host} role="img" aria-label={t('chart.label',{symbol:detail.analysis.symbol})}/><svg ref={overlay} className="chart-overlay" aria-hidden="true"/><div className="judgment-ribbon" ref={ribbon} aria-label={t('chart.record')}/></div>
    {lens===null&&<div className="chart-key small">{defaultLevels.map((l,i)=><span key={l.price}>{i>0?' | ':''}{levelName(l,close)}</span>)}</div>}
    <div className="small chart-meaning"><Message id={detail.options?.low!=null&&detail.options.high!=null?'chart.meaning':'chart.meaning.noRange'} /><span className="chart-touch"> · <Message id="chart.touch" /></span></div>
    {lens&&<div className="small lens-caption">{monthly&&lens==='positioning'?<span>{t('options.monthly',{date})} · {t('options.unscored')}</span>:<Message id={noData?missing:isCloud?cloudCaption:`lensCaption.${lens}`} />}{isCloud&&<Tip topic="ichimoku" />}</div>}
    {lens==='positioning'&&<section className="mobile-inventory"><h2><Message id="chart.inventory" />{expiry&&<small> · {expiry}</small>}</h2><div className="inventory-heading"><Message id="options.put" /><Message id="options.call" /></div>{inventory.map((o,i)=>{const max=Math.max(...inventory.flatMap(v=>[v.put,v.call])),crossed=i>0&&inventory[i-1].strike>close&&o.strike<=close;return <div key={o.strike}>{crossed&&<div className="current-divider"><Message id="chart.current" /> {close.toFixed(2)}</div>}<button className="inventory-row" onClick={()=>{if(legend.current)legend.current.textContent=t('chart.oiValue',{strike:o.strike.toFixed(2),call:o.call.toLocaleString('en-US'),put:o.put.toLocaleString('en-US')})}}><span>{o.strike.toFixed(2)}</span><i className="put-bar" style={{width:`${o.put/max*100}%`}}/><i className="call-bar" style={{width:`${o.call/max*100}%`}}/><small>{o.kinds.map(k=>t(`level.${k}`)).join('·')}</small></button></div>})}{!inventory.length&&<Message id={state==='noWeekly'?'options.noWeekly':'options.missing'} />}</section>}
    <p className="chart-credit small"><a href="https://www.tradingview.com/" target="_blank" rel="noreferrer">TradingView</a> · Lightweight Charts™</p>
  </section>
}
