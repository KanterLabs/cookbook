import {checkConnector} from './connector.mjs';
import './amounts.mjs';
// Run against the built node server with an ephemeral database and signed test identities.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import {setupLogin} from './owner-login.mjs';
import { createHash, randomBytes } from 'node:crypto';
import { spawn, execFile } from 'node:child_process';
import { once } from 'node:events';
import {promisify} from 'node:util';

import sharp from 'sharp';
const temp=await mkdtemp(tmpdir()+'/cookbook-test-');
const base=31000+Math.floor(Math.random()*6000);
const origin='http://127.0.0.1:'+base, issuer='http://127.0.0.1:'+(base+1);
const queue='http://127.0.0.1:'+(base+2)+'/internal';
const login=await setupLogin(origin,issuer);
const owner='owner@example.test';
const workerKey=randomBytes(32).toString('hex');
const env={...process.env,ORIGIN:origin,HOST:'127.0.0.1',PORT:String(base),JOBS_PORT:String(base+2),
 DATA_DIR:temp,...login.env,OWNER_HASH:createHash('sha256').update(owner).digest('hex'),WORKER_KEY:workerKey};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--host-resolver-rules=MAP chatgpt.com ~NOTFOUND']});
let child;
async function start(){
 child=spawn('node',['server.mjs'],{env,stdio:'inherit'});
 for(let i=0;i<60;i++){
  if(await fetch(origin+'/readyz').then(r=>r.ok).catch(()=>false))return;
  await new Promise(r=>setTimeout(r,150));
 }
 throw Error('server failed to start');
}
async function stop(){if(child?.exitCode==null&&child?.pid&&!child.killed){child.kill();await once(child,'exit')}}
async function job(payload){
 const r=await fetch(queue,{method:'POST',headers:{'Content-Type':'application/json',authorization:'Bearer '+workerKey},body:JSON.stringify(payload)});
 assert(r.ok,'job '+r.status); return r.json();
}

const errors=[];
try{
 await start();
 for(const token of ['', 'forged']){
  for(const path of ['/owner','/owner/add','/owner/__data.json','/owner/source/x/0']){
   const r=await fetch(origin+path,{redirect:'manual',headers:{'cf-access-jwt-assertion':token,cookie:'cookbook-owner=forged'}});assert([302,401,403,404].includes(r.status),path+' '+r.status);
  }
 }
 const actor=await login.check();
 await login.browserCheck(browser);
 assert.equal((await fetch(origin+'/internal',{method:'POST',headers:{authorization:'Bearer '+workerKey}})).status,404);
 assert.equal((await fetch(origin+'/owner/add',{method:'POST',headers:{...actor,origin:'https://bad.example'}})).status,403);
 const context=await browser.newContext({viewport:{width:360,height:800}});
 await context.addCookies([{url:origin,name:'cookbook-owner',value:actor.cookie.split('=')[1]}]);
 const p=await context.newPage();
 p.on('response',r=>{if(r.status()>=400)console.log('Browser request',r.status(),new URL(r.url()).pathname)})
 p.setDefaultTimeout(4500);p.on('pageerror',e=>errors.push(String(e)));
 const snap=async name=>{if(process.env.COOKBOOK_SHOTS)await p.screenshot({path:process.env.COOKBOOK_SHOTS+'/'+name+'.png',fullPage:true})};
 const visit=async url=>{await p.goto(origin+url);await p.waitForLoadState('networkidle')};
 const click=name=>p.getByText(name,{exact:true}).first().click();
 const fill=(name,v)=>p.locator('[name="'+name+'"]').first().fill(v);
 await visit('/');await snap('empty');assert.equal(await p.locator('a[href^="/r/"]').count(),0);
 await visit('/owner');await snap('owner');await click('Add recipe');await p.waitForLoadState('networkidle');await snap('add');await click('Type it myself');
 await fill('title','Dusk oats');await fill('ingredients','½ cup oats\n1 cup milk');await fill('steps','#Porridge\nCombine the oats and milk.\nCook for 5 minutes.');
 await click('Save draft');await p.waitForURL(/owner\/draft\//);
 assert(!(await (await fetch(origin+'/')).text()).includes('Dusk oats'));
 await click('Preview');
 assert.equal(await p.locator('#directions .step p').first().textContent(),'Combine ½ cup oats and 1 cup milk.');
 await click('Publish');await p.waitForURL(/owner\/edit\//);
 const path=await p.getByText('View public recipe',{exact:true}).first().getAttribute('href');
 await checkConnector(origin,actor,path,p,async()=>{await stop();await start()});
 assert(path?.startsWith('/r/'));
 await visit('/');await snap('library');await p.locator('input[type=search]').fill('milk');
 await p.locator('a[href="'+path+'"]').first().click();
 await p.locator('input[type=checkbox]').first().check();await snap('read');
 await p.reload();await p.waitForLoadState('networkidle');assert(await p.locator('input[type=checkbox]').first().isChecked());
 const cook=p.locator('.cook');
 for(const width of [320,390,1280]){
  await p.setViewportSize({width,height:width===320?480:780});
  await click('Cook mode');
  assert.equal(await cook.locator('h2').textContent(),'Combine ½ cup oats and 1 cup milk.');
  assert.deepEqual(await cook.locator('.step-amount').allTextContents(),['½ cup','1 cup']);
  assert.equal(await cook.locator('.tag').textContent(),'Step 1 of 2');
  await cook.locator('summary').click();
  assert(await cook.locator('details').getByText('1 cup milk').isVisible());
  assert(await cook.evaluate(e=>e.scrollWidth<=innerWidth && e.querySelector('.button').getBoundingClientRect().bottom<=innerHeight));
  await click('Next step →');
  assert.equal(await cook.locator('h2').textContent(),'Cook for 5 minutes.');
  assert.equal(await cook.locator('details[open]').count(),0);
  await click('← Back');
  assert.equal(await cook.locator('.step-amount').count(),2);
  await click('Next step →');await click('Finish');
 }
 await p.setViewportSize({width:360,height:800});
 await stop();await start();
 assert((await (await fetch(origin+path)).text()).includes('½ cup oats'));
 console.log('PASS · measured owner preview, directions, cook mode, full ingredients and navigation');
 await visit('/owner/add');
 const buffer=await sharp({create:{width:400,height:200,channels:3,background:'#fff'}}).jpeg().toBuffer();
 await p.locator('input[name=photos]').setInputFiles({buffer,mimeType:'image/jpeg',name:'recipe.jpg'});
 await click('Extract recipe');await p.waitForURL(/owner\/draft\//);
 const draftURL=p.url(), lease=await job({action:'claim'});
 assert(lease.id&&lease.photos.length===1);
 const result={title:'Crumble',prep:'',cook:'',total:'40 min',makes:'4',tags:'Dessert',ingredients:'2 cups berries\n½ cup oats',steps:'Bake for 30 minutes.',notes:'',issues:['Check the oats'],evidence:['Photo 1 · ½ cup']};
 assert((await job({action:'finish',id:lease.id,token:lease.token,result})).ok);
 assert(!(await job({action:'finish',id:lease.id,token:lease.token,result})).ok);
 await p.goto(draftURL);await p.waitForLoadState('networkidle');
 await snap('draft');assert.equal(await p.locator('[name=title]').inputValue(),'Crumble');
 const img=await p.locator('img[src^="/owner/source/"]').first().getAttribute('src');
 assert.equal((await fetch(origin+img)).status,403);
 assert((await fetch(origin+img,{headers:actor})).ok);
 assert(!(await (await fetch(origin+'/')).text()).includes('Crumble'));
 if(process.env.LIVE_TEST==='1'){
  const png=await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1230" height="390"><rect width="100%" height="100%" fill="white"/><g font-family="DejaVu Sans" font-size="48" fill="black"><text x="34" y="80">Blueberry Oat Bake</text><text x="34" y="166">2 cups berries, ½ cup oats, 2 tbsp butter</text><text x="34" y="252">Combine in dish. Bake at 375°F for 30 min.</text></g></svg>')).png().toBuffer();
  await visit('/owner/add');
  await p.locator('input[name=photos]').setInputFiles({buffer:png,mimeType:'image/png',name:'card.png'});
  await click('Extract recipe');await p.waitForURL(/owner\/draft\//);
  const waiting=p.url();
  const result=await promisify(execFile)('python3',['-IB','-c',`import os,sys;sys.path.insert(0,'worker');import luna;luna.QUEUE=os.environ['TEST_QUEUE'];assert luna.work(os.environ['CLIPROXY_API_KEY'],os.environ['TEST_TOKEN'])`],
    {env:{PATH:process.env.PATH,CLIPROXY_API_KEY:process.env.CLIPROXY_API_KEY,TEST_QUEUE:queue,TEST_TOKEN:workerKey},timeout:145000});
  assert(result.stdout.includes('extracted'));
  await p.goto(waiting);await p.waitForLoadState('networkidle');
  assert.match(await p.locator('[name=ingredients]').inputValue(),/½|1\/2/);
  assert.match(await p.locator('[name=steps]').inputValue(),/375/);
  assert(!(await (await fetch(origin+'/')).text()).includes('Blueberry'));
  console.log('PASS · live Codex Luna, browser to private draft, quantities and temperature retained');
 }
 await visit('/owner');await click('Dusk oats');
 await fill('title','Updated oats');await click('Save draft');await p.waitForURL(/owner\/draft\//);
 assert(!(await (await fetch(origin+path)).text()).includes('Updated oats'));
 await click('Preview');await click('Publish');await p.waitForURL(/owner\/edit\//);
 assert((await (await fetch(origin+path)).text()).includes('Updated oats'));
 await click('Unpublish');await click('Confirm unpublish');await p.waitForURL(/owner\/draft\//);
 assert.equal((await fetch(origin+path)).status,404);
 for(const width of [320,360,390,728,1280]){
  await p.setViewportSize({width,height:760});
  for(const url of ['/','/owner','/owner/chatgpt','/owner/add',new URL(draftURL).pathname]){
   await p.goto(origin+url);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),url+' overflows '+width);
  }
 }
 assert.deepEqual(errors,[]);console.log('PASS · signed owner, rejected identities, private sources, upload, queue, revisions, publish, search, checks, restart, unpublish, five widths');
}finally{await browser.close();await stop();await rm(temp,{recursive:true,force:true})}
