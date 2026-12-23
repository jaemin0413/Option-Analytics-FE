async (page) => {
  // 다섯 페이지(normal)와 afterClose·no-options(폭·위험도 없음)·cpi(비교일 안내) 오늘 시장, verdicts·early 과거 성적을 통째로 찍는다
  const base='http://localhost:5190/option',shots='../docs/ta-redesign/frontend-shots/'
  const width=page.viewportSize().width,checks=[],failures=[],errors=[]
  page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message))
  const check=(ok,name,detail)=>{checks.push({name,pass:!!ok,detail});if(!ok)failures.push({name,detail})}
  const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  async function shoot(name,path) {
    await page.goto(base+path);await page.locator('main h1').first().waitFor()
    await page.waitForFunction(()=>!document.querySelector('main').innerText.includes('불러오는 중'))
    if(path.startsWith('/ticker/'))await page.locator('.chart-host[data-visible-range]').waitFor()
    await settle();await page.mouse.move(0,0)
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+' no overflow '+name)
    check(await page.locator('main .err').count()===0,width+' no load error '+name,await page.locator('main .err').allInnerTexts())
    await page.screenshot({path:shots+width+'-'+name+'.png',fullPage:true})
  }
  try {
    await shoot('dashboard','/?fixture=normal')
    await shoot('ticker-SPY','/ticker/SPY?fixture=normal')
    await shoot('hit-rates','/hit-rates?fixture=normal')
    await shoot('stocks','/stocks?fixture=normal')
    await shoot('trading-guest','/trading?fixture=normal')
    // 이 헤드리스 컨텍스트에서만 쓰는 가짜 토큰. 고정 응답 모드라 서버로 나가지 않는다
    await page.evaluate(()=>localStorage.setItem('accessToken','fixture'))
    await shoot('trading','/trading?fixture=normal')
    await page.evaluate(()=>localStorage.removeItem('accessToken'))
    await shoot('dashboard-afterClose','/?fixture=afterClose')
    await shoot('hit-rates-verdicts','/hit-rates?fixture=verdicts')
    await shoot('dashboard-no-options','/?fixture=no-options')
    await shoot('dashboard-cpi','/?fixture=cpi')
    await shoot('hit-rates-early','/hit-rates?fixture=early')
  } catch(error) {failures.push({name:'shot exception',detail:String(error)})}
  check(errors.length===0,width+' no runtime errors',errors)
  return {status:failures.length?'FAIL':'PASS',checks,failures,errors}
}
