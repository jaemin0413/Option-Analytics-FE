async (page) => {
  // 목업 browser-interactions.js의 차트 부분. 미결제약정은 고정 응답 options.strikes에서 그린다
  const base='http://localhost:5190/option'
  const checks=[],failures=[],errors=[]
  page.setDefaultTimeout(10000)
  page.setDefaultNavigationTimeout(20000)
  page.on('pageerror',e=>errors.push(e.message))
  const check=(ok,name,detail)=>{checks.push({name,pass:!!ok,detail});if(!ok)failures.push({name,detail})}
  const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  const readRange=async()=>JSON.parse(await page.locator('.chart-host').getAttribute('data-visible-range'))
  const sameRange=(a,b)=>a&&b&&Math.abs(a.from-b.from)<.0001&&Math.abs(a.to-b.to)<.0001
  const ids=['ma','macd','adx','donchian','ichimoku','rsi','stochastic','roc','bollinger','squeeze','atr','rv','obv','vr','cmf','relativeVolume','vwap','mfi','highlow','swing','maxpain','walls','pcr','iv','sentiment','breadth']
  const thresholds={macd:[0],adx:[25],rsi:[30,70],stochastic:[20,80],roc:[0],bollinger:[0,1],vr:[70,300,450],cmf:[-.05,.05],relativeVolume:[1.5],mfi:[20,80],pcr:[10,90],iv:[],sentiment:[15,25,75,85],breadth:[40,60]}
  const width=page.viewportSize().width
  try {
    // 앞 스크립트가 남긴 마우스가 차트 위에 있으면 기본 범례 대신 OHLC를 읽는다
    await page.mouse.move(0,0);await page.goto(base+'/ticker/SPY?fixture=normal');await page.locator('.chart-host[data-visible-range]').waitFor();await settle()
    const prefix=width===390?'.mobile-categories':'.ticker-aside'
    const strip=width===390?'.ticker-summary':'.ticker-aside'
    const normal=await page.locator('.chart-wrap .chart-key').innerText()
    let box=await page.locator('.chart-host').boundingBox()
    await page.mouse.move(box.x+box.width*.53,box.y+box.height*.4)
    await page.waitForFunction(()=>/시 \d+\.\d{2} 고 \d+\.\d{2} 저 \d+\.\d{2} 종 \d+\.\d{2}/.test(document.querySelector('.chart-wrap .chart-key').textContent))
    check(true,width+' mouse crosshair shows date and exact OHLC',await page.locator('.chart-wrap .chart-key').innerText())
    await page.mouse.move(0,0);await settle()
    check(await page.locator('.chart-wrap .chart-key').innerText()===normal,width+' crosshair exit restores legend')
    if(width===390) {
      const cdp=await page.context().newCDPSession(page)
      await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1})
      box=await page.locator('.chart-host').boundingBox()
      const point={x:box.x+box.width*.42,y:box.y+box.height*.5}
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
      await page.waitForTimeout(750)
      check(/시 \d+\.\d{2}/.test(await page.locator('.chart-wrap .chart-key').innerText()),'390 CDP long press shows OHLC',await page.locator('.chart-wrap .chart-key').innerText())
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await settle()
      check(await page.locator('.chart-wrap .chart-key').innerText()===normal,'390 touch release restores legend')
      await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});await cdp.detach()
    } else {
      const hit=page.locator('.oi-hit').filter({visible:true}).first()
      await hit.hover();await settle()
      check(/행사가 [\d.]+ · 콜 [\d,]+ · 풋 [\d,]+/.test(await page.locator('.chart-wrap .chart-key').innerText()),'1440 OI hover uses legend',await page.locator('.chart-wrap .chart-key').innerText())
      await page.mouse.move(0,0)
    }
    await page.getByRole('button',{name:'3M',exact:true}).click();await settle()
    box=await page.locator('.chart-host').boundingBox()
    const old=await readRange()
    await page.mouse.move(box.x+box.width*.5,box.y+box.height-12);await page.mouse.down();await page.mouse.move(box.x+box.width*.5+42,box.y+box.height-12,{steps:6});await page.mouse.up();await settle()
    let range=await readRange();check(!sameRange(old,range),width+' axis drag changes range',{old,range})
    for(const id of ids) {
      const row=page.locator(prefix+' .indicator-select[data-indicator='+id+']')
      const details=row.locator('xpath=ancestor::details[1]')
      if(await details.getAttribute('open')===null)await details.locator('.indicator-expand').click()
      await row.click();await page.waitForFunction(id=>document.querySelector('.chart-host').dataset.indicator===id,id);await settle()
      const state=await page.locator('.chart-host').evaluate(e=>({...e.dataset}))
      check(await row.getAttribute('aria-pressed')==='true',width+' detail selection '+id)
      check((await page.locator('.lens-chip').innerText()).includes('보는 중'),width+' selection chip '+id)
      check(+state.aux<=1,width+' at most one auxiliary '+id,state.aux)
      check(sameRange(range,await readRange()),width+' preserves zoom '+id,{expected:range,actual:await readRange()})
      check(await page.getByRole('button',{name:'3M',exact:true}).getAttribute('aria-pressed')==='true',width+' preserves 3M '+id)
      if(id in thresholds)check(state.thresholds===JSON.stringify(thresholds[id]),width+' exact vote thresholds '+id,state.thresholds)
      if(['rsi','stochastic','mfi'].includes(id))check((await row.locator('xpath=..').locator('.range-meter').innerText()).replace(/\s/g,'')===thresholds[id].join(''),width+' range meter thresholds '+id)
      if(id==='ichimoku') {
        check(+state.futureBars===26&&await page.locator('.ichimoku-cloud').count()>20,width+' filled cloud and future timeline',state)
        check(+state.lineCount===2&&+state.axisLabels===3&&+state.aux===0,width+' cloud two lines three badges no aux',state)
        check(/가격이 구름 (위|안|아래)/.test(await page.locator('.lens-caption').innerText()),width+' cloud location only')
        // 왼쪽으로 끌어 미래 구름을 드러낸 뒤 반대로 끌어 되돌린다
        box=await page.locator('.chart-host').boundingBox();await page.mouse.move(box.x+box.width*.6,box.y+70);await page.mouse.down();await page.mouse.move(box.x+box.width*.2,box.y+70,{steps:6});await page.mouse.up();await settle()
        check(await page.locator('.cloud-today').count()===1,width+' today marker and future cloud after pan')
        await page.mouse.move(box.x+box.width*.2,box.y+70);await page.mouse.down();await page.mouse.move(box.x+box.width*.6,box.y+70,{steps:6});await page.mouse.up();await settle()
        range=await readRange()
      }
    }
    await page.locator('.lens-chip').click();await settle()
    check(await page.locator('.chart-host').getAttribute('data-line-count')==='4',width+' clear restores default four lines',await page.locator('.chart-host').getAttribute('data-line-count'))
    await page.locator(strip+' .category-strip button').nth(5).click();await settle()
    check(await page.locator('.chart-host').getAttribute('data-lens')==='positioning',width+' strip opens positioning lens')
    if(width===390){check(await page.locator('.mobile-inventory').isVisible(),'390 inventory visible');await page.locator('.inventory-row').nth(3).click();check((await page.locator('.chart-wrap .chart-key').innerText()).includes('행사가'),'390 inventory row retrieves counts')}
  } catch(error) {failures.push({name:'interaction exception',detail:String(error)})}
  check(errors.length===0,'no runtime errors',errors)
  return {status:failures.length?'FAIL':'PASS',checks,failures,errors}
}
