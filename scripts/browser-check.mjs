import { createRequire } from 'node:module'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { resolve } from 'node:path'

// 목업 실행기(mockup/scripts/browser-check.mjs)를 옮겼다. 전역에 깔린 Playwright를 빌려 써서 frontend 의존성은 늘지 않는다.
// npm run dev:fixture(5190)를 켠 채 frontend/에서: PLAYWRIGHT_MODULE=<@playwright/test의 package.json> PLAYWRIGHT_EXECUTABLE=<chrome.exe> node scripts/browser-check.mjs
const require=createRequire(process.env.PLAYWRIGHT_MODULE)
const { chromium }=require('playwright')
mkdirSync('../docs/ta-redesign/frontend-shots',{recursive:true})
mkdirSync('node_modules/.tmp',{recursive:true})
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE}:{})})
const results=[]
const output=process.env.QA_OUTPUT??'node_modules/.tmp/browser-check.json'
try {
  for(const width of process.env.QA_WIDTHS?.split(',').map(Number)??[1440,390]) {
    const context=await browser.newContext({viewport:{width,height:width===390?844:900},deviceScaleFactor:1})
    const page=await context.newPage()
    for(const script of process.env.QA_SCRIPTS?.split(',')??['browser-hitrate.js','browser-chart.js','browser-shots.js']) {
      const execute=runInNewContext('('+readFileSync(resolve('scripts',script),'utf8')+')')
      let result
      try {result=await execute(page)} catch(error){result={status:'FAIL',error:String(error),stack:error.stack}}
      results.push({width,script,...result})
      writeFileSync(output,JSON.stringify(results,null,2))
      console.log(JSON.stringify({width,script,status:result.status,checks:result.checks?.length,failures:result.failures,error:result.error}))
    }
    await context.close()
  }
} finally {await browser.close()}
if(results.some(r=>r.status!=='PASS'))process.exitCode=1
