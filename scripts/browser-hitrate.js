async (page) => {
  // 목업 browser-round6.js의 과거 성적 필터 조합. 기대값은 고정 응답(src/fixtures)에서 읽고, 조합은 고정 응답에 있는 키만 돈다
  const base='http://localhost:5190/option'
  const width=page.viewportSize().width,checks=[],failures=[],errors=[]
  page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message))
  const check=(ok,name,detail)=>{checks.push({name,pass:!!ok,detail});if(!ok)failures.push({name,detail})}
  const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  const visit=async path=>{await page.goto(base+path);await page.locator('main h1').first().waitFor();await settle()}
  const overflow=async name=>check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+' no overflow '+name)
  const pct=v=>v==null?'—':Math.round(v)+'%'
  const md=v=>{if(!v)return '—';const [,m,d]=v.split('-');return Number(m)+'/'+Number(d)}
  const conclusion={PENDING:'— · 결과 대기',EARLY:'거래일만 채점해서 판단하기 일러요',SIMILAR:'비슷했어요',HIGHER:'높았어요',LOWER:'낮았어요'}
  // 버튼 순서는 HitRate.tsx와 같다. fieldset 0~2는 기간·대상·방식, 3~5는 세부 필터
  const order={group:[null,'INDEX_ETF','SECTOR_ETF','STOCK','OTHER_ETF'],event:[null,'EXCLUDED','ONLY'],valid:[null,'8','7','6'],state:[null,'SPLIT','ALIGNED']}
  const field={group:1,event:3,valid:4,state:5}
  const fieldset=i=>page.locator('.filters fieldset').nth(i)
  async function choose(scope) {
    await fieldset(0).getByRole('button',{name:scope.horizon+'D',exact:true}).click()
    await fieldset(2).getByRole('button').nth(scope.mode==='LIVE'?0:1).click()
    for(const key of ['group','event','valid','state'])await fieldset(field[key]).getByRole('button').nth(order[key].indexOf(scope[key]??null)).click()
    await settle()
  }
  const report=state=>page.evaluate(async state=>{
    const {fixture}=await import('/option/src/fixtures/index.ts'),{hitRates}=await import('/option/src/fixtures/'+state+'.ts')
    return Object.keys(hitRates).map(key=>{const d=fixture(state,'GET','/api/hit-rates?'+key);return {key,rate:d.rate,scored:d.scored,days:d.tradingDays,verdict:d.verdict,since:d.since,until:d.until,grades:d.grades.map(g=>g.count),
      categories:d.categories.map(c=>({id:c.id,unavailable:c.unavailable,baseline:c.baseline,count:c.count})),maxPain:d.maxPain!=null,indicators:d.indicators.length,experiments:d.experiments.length}})
  },state)

  await visit('/hit-rates?fixture=normal');await page.locator('.verify-verdict').waitFor()
  check(!(await page.locator('.filters').isVisible()),width+' filters initially collapsed')
  check(await page.getByRole('tab').count()===0,width+' no old tabs')
  check((await page.locator('.verify-scope').innerText()).includes('5거래일 뒤 · 전체 종목 · 실채점'),width+' default scope summary')
  check(await page.locator('#verify-categories [data-category]').count()===8,width+' all eight categories')
  const sections=await page.locator('.verification-page>section[id]').evaluateAll(es=>es.filter(e=>e.id!=='verify-filters').map(e=>e.id))
  check(sections.join(',')==='verify-directions,verify-grades,verify-categories,verify-range,verify-distance,verify-comparison,verify-details',width+' section order',sections)

  for(const state of ['normal','verdicts','pending','early']) {
    await visit('/hit-rates?fixture='+state)
    await page.getByRole('button',{name:'조건 변경',exact:true}).click();await page.locator('.advanced-filters>summary').click()
    for(const e of await report(state)) {
      const scope=Object.fromEntries(e.key.split('&').map(p=>p.split('='))),name=width+' '+state+' '+e.key
      try {
        await choose(scope)
        await page.waitForFunction(e=>{const v=document.querySelector('.verify-verdict');return v&&+v.dataset.total===e.scored&&+v.dataset.days===e.days},e)
        const verdict=page.locator('.verify-verdict'),text=await verdict.innerText()
        check(await page.locator('.verdict-rate').innerText()===pct(e.rate)&&(await verdict.locator('h1').innerText()).includes(conclusion[e.verdict])&&!text.includes('—%'),name+' verdict',{rate:e.rate,verdict:e.verdict,text})
        const counts=await page.locator('#verify-grades [data-count]').evaluateAll(es=>es.map(x=>+x.dataset.count))
        check(counts.join()===e.grades.join(),name+' grade counts',{counts,expected:e.grades})
        const bad=[]
        for(const c of e.categories) {
          const row=await page.locator('#verify-categories [data-category='+c.id+']').innerText()
          if(!(c.unavailable?row.includes('평가 불가 · 과거 미결제약정 기록 없음'):row.includes('늘 상승 '+pct(c.baseline))&&row.includes(c.count.toLocaleString('en-US')+'건')))bad.push({id:c.id,row})
        }
        check(bad.length===0,name+' category rows',bad)
        const summary=await page.locator('.verify-scope').innerText()
        const group=scope.group?await fieldset(1).locator('button[aria-pressed=true]').innerText():'전체 종목'
        check([scope.horizon+'거래일 뒤',group,scope.mode==='LIVE'?'실채점':'백테스트',md(e.since)+'–'+md(e.until)].every(s=>summary.includes(s))&&await page.locator('.verify-scope .badge').isVisible()===(scope.mode==='BACKTEST'),name+' scope summary',summary)
        check((await page.locator('#verify-distance').innerText()).includes('평가 불가')!==e.maxPain,name+' max pain distance')
        await overflow(state+' '+e.key)
        if(state==='normal'&&e.key==='horizon=5&mode=LIVE') for(const [i,count] of [[0,e.indicators],[1,e.experiments]]) {
          const details=page.locator('#verify-details>details').nth(i)
          await details.locator('summary').click()
          check(await details.locator('tbody tr').count()===count,width+' full table rows '+count)
          await details.locator('summary').click()
        }
      } catch(error) {check(false,name+' exception',String(error))}
    }
  }

  // 필터 둘은 고정 응답에 없다(404 FIXTURE). 오류 문구만 나오고 화면은 살아 있어야 한다
  await visit('/hit-rates?fixture=normal')
  await page.getByRole('button',{name:'조건 변경',exact:true}).click();await page.locator('.advanced-filters>summary').click()
  await choose({horizon:5,mode:'LIVE',group:'INDEX_ETF',event:'ONLY'})
  const alert=page.locator('.verification-page .err[role=alert]')
  await alert.waitFor()
  check((await alert.innerText()).includes('자료를 불러오지 못했어요')&&await page.locator('.verify-verdict').count()===0,width+' two filters show load error',await alert.innerText())
  check(await page.locator('.filters').isVisible()&&(await page.locator('main h1').first().innerText()).length>0,width+' page survives two filters')
  await overflow('two filters')
  await fieldset(1).getByRole('button').first().click();await settle()
  await page.locator('.verify-verdict').waitFor()
  check(await alert.count()===0&&(await page.locator('.verify-scope').innerText()).includes('전체 종목'),width+' clearing one filter recovers')

  await page.getByRole('link',{name:'내 판단 기록 보기',exact:true}).click()
  check(await page.evaluate(()=>location.pathname)==='/option/journal',width+' final link opens journal',page.url())
  check(errors.length===0,width+' no runtime errors',errors)
  return {status:failures.length?'FAIL':'PASS',checks,failures,errors}
}
