// Visual-check harness kept OUTSIDE the repo. Run from the repo root:
//   PW_CHANNEL=chrome npx playwright test -c /home/claude/tools/pw.config.mjs [-g name]
import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'/home/claude/tools',testMatch:/.*\.shot\.mjs$/,timeout:60000,reporter:'line',
 use:{headless:true,channel:process.env.PW_CHANNEL||undefined,viewport:{width:1440,height:900}},
 webServer:{command:'python3 -m http.server 4174 --directory /home/claude/-/public',url:'http://127.0.0.1:4174/v2/',reuseExistingServer:true,timeout:15000}});
