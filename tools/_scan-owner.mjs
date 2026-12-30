import { readdirSync, readFileSync, lstatSync } from 'node:fs'
import { join } from 'node:path'
import { checkPrivacy } from 'file:///C:/Users/wxppa/.codex/skills/game-auto-deploy/assets/ci/bundle.mjs'
function walk(dir='') { for (const e of readdirSync(join('D:/xCodex/YiQi-Cockpit-Site-20261230/fallback',dir),{withFileTypes:true})) { const rel=dir?dir+'/'+e.name:e.name, p=join('D:/xCodex/YiQi-Cockpit-Site-20261230/fallback',rel); if(e.isDirectory()) walk(rel); else { try { checkPrivacy(rel,'WangXP7'); const b=readFileSync(p); if(/\.(?:html?|js|mjs|css|json|svg|txt|xml)$/i.test(rel)) checkPrivacy(b.toString('utf8'),'WangXP7'); else if(b.toString('latin1').toLowerCase().includes('wangxp7')) throw Error('binary owner') } catch(err) { console.log(rel,err.message) } } } }
walk()
