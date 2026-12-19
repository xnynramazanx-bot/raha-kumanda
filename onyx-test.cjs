const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 for(const [width,height] of [[1100,620],[800,400],[390,844]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true});
 p.setDefaultTimeout(5500);
 let errors=[],calls=[];
 p.on('pageerror',e=>{console.error(e);errors.push(e.message)});
 await p.route('**/*',r=>{
 const req=r.request(),url=new URL(req.url()),path=url.pathname;
 if(!path.startsWith('/api/')){
 const file='public/'+(path==='/'?'index.html':path.slice(1));
 if(!fs.existsSync(file))return r.fulfill({status:404});return r.fulfill({path:file});
 }
 if(req.headers()['x-pin']!=='123456')return r.fulfill({status:401,json:{}});
 const data={state:{host:'PC',vol:45,bright:80,custom:[]},pc:{cpu:42,ram:56,gpu:{sicaklik:71,kullanim:80},fps:{deger:135,uygulama:'Test',oyun:false}},media:{status:'Playing',title:'Gece',artist:'Test',pos:13,len:150},uygulamalar:{list:[{key:'spotify',ad:'Spotify'},{key:'discord',ad:'Discord'}]},oyunlar:{list:[{id:'demo',ad:'Test Game',kaynak:'Steam'}]},apps:{apps:[{Id:'app',Name:'Test',Vol:36}]},'ekran/bilet':{bilet:'test'}};
 if(path==='/api/action')calls.push(req.postDataJSON());
 return r.fulfill({json:data[path.slice(5)]||{}});
 });
 await p.goto('http://localhost/');
 assert(await p.evaluate(()=>window.__rahaOk&&!!document.querySelector('#views')));
 await p.fill('#code','123456');await p.click('#login button.primary');
 await p.waitForSelector('#rail .short');await p.getByText('Spotify',{exact:true}).first().click();
 assert(await p.locator('#rail svg.glyph').count()>=14);
 assert.equal(await p.locator('#rail img').count(),0);
 const fixed=await p.locator('.launch').boundingBox();
 await p.locator('#dots button').last().click();await p.waitForFunction(()=>document.querySelector('#rail').scrollLeft>0);
 assert.equal((await p.locator('.launch').boundingBox()).x,fixed.x);
 await p.click('.browse');await p.fill('.catalog input','discord');
 assert.equal(await p.locator('.results .short').count(),1);
 await p.getByText('Düzenle',{exact:true}).click();
 await p.getByLabel('Discord · Öne taşı',{exact:true}).click();
 assert.equal(await p.locator('.editKey span').first().innerText(),'Discord');
 await p.getByLabel('Discord · Favoriye ekle',{exact:true}).click();
 await p.getByLabel('YouTube · Gizle',{exact:true}).click();
 await p.getByText('Kapat',{exact:true}).click();
 assert.equal(await p.locator('#rail .short').first().innerText(),'Discord');
 assert.equal(await p.locator('#rail [data-key="youtube"]').count(),0);
 await p.click('.launch');await p.click('.cover');await p.waitForFunction(()=>document.querySelector('#fps')?.textContent==='135');
 await p.locator('.dock').getByText('Kısayollar',{exact:true}).click();
 await p.locator('.results .short').first().click();await p.waitForFunction(()=>!document.querySelector('dialog').open);
 await p.click('.dock .play');await p.locator('.dock button').nth(1).click();await p.getByText('Rock',{exact:true}).click();
 await p.waitForFunction(()=>!document.querySelector('dialog').open);
 await p.locator('nav button').nth(2).click();await p.waitForSelector('#track');assert.equal(await p.innerText('#track'),'Gece');assert(!(await p.locator('nav').isVisible()));await p.click('.top button');
 await p.click('#theme');await p.reload();await p.waitForSelector('#rail');assert(await p.evaluate(()=>document.documentElement.classList.contains('cream')));
 await p.waitForSelector('[data-key="a:discord"]');
 assert.equal(await p.locator('#rail .short').first().innerText(),'Discord');
 assert.equal(await p.locator('#rail [data-key="youtube"]').count(),0);
 for(const i of [3,4,5,6,7,8,0]){
 await p.locator('nav button').nth(i).click();
 if([3,4,5].includes(i))await p.click('.top button');
 }
 console.log(width,height,calls);
 for(let tool of ['uygulama_ac','oyun_ac','media','play_music'])assert(calls.some(c=>c.tool===tool),tool);
 assert.equal(calls.find(c=>c.tool==='play_music').args.genre,'rock');assert.deepEqual(errors,[]);
 await p.close();
 }
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
