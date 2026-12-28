// 사파리(WebKit) 검사. 맥에서는 Chromium으로만 써 보고(WK_ENGINE=chromium), WebKit은 GitHub Actions에서만 돌린다.
import {defineConfig,devices} from '@playwright/test';
const {defaultBrowserType,...phone}=devices['iPhone 15'],engine=process.env.WK_ENGINE||'webkit',port=Number(process.env.WK_PORT)||4180;
if(engine==='webkit'&&!process.env.CI)throw Error('WebKit은 GitHub Actions에서만 실행해요. 이 컴퓨터에서는 WK_ENGINE=chromium');
export default defineConfig({testDir:'.',outputDir:'../../test-results',timeout:process.env.CI?45000:25000,expect:{timeout:process.env.CI?12000:7000},fullyParallel:true,forbidOnly:!!process.env.CI,retries:process.env.CI?1:0,workers:Number(process.env.WK_WORKERS)||2,reporter:[[process.env.CI?'list':'line']],
 use:{...phone,browserName:engine,headless:true,baseURL:'http://localhost:'+port,locale:'ko-KR',timezoneId:'Asia/Seoul',serviceWorkers:'block',screenshot:'only-on-failure',trace:'on-first-retry',video:'off'},
 projects:[{name:'core',testMatch:'core.spec.mjs'},{name:'deep',testMatch:'deep.spec.mjs'}],
 webServer:{command:'node serve.mjs',env:{WK_PORT:String(port)},url:'http://localhost:'+port+'/blank',reuseExistingServer:false,timeout:15000}});
