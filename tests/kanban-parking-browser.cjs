const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const {createServer}=await import('vite');const server=await createServer({server:{host:'127.0.0.1',port:5195}});await server.listen();const c=require('@sparticuz/chromium');const browser=await chromium.launch({executablePath:await(c.default||c).executablePath(),args:['--no-sandbox','--single-process','--no-zygote']});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const rows={work:[{id:'a',title:'할 일 A',colId:'todo',category:'company'},{id:'b',title:'할 일 B',colId:'todo',category:'company'},{id:'d',title:'완료 D',colId:'done',category:'company'}],personal:[]};let puts=0;
 await page.route('**/api/cards?**',r=>{const req=r.request(),bid=new URL(req.url()).searchParams.get('boardId');if(req.method()==='GET')return r.fulfill({json:rows[bid]});const card=req.postDataJSON();if(req.method()==='PUT'){puts++;rows[bid]=rows[bid].map(c=>c.id===card.id?card:c)}return r.fulfill({json:{ok:true,card}})});
 await page.goto('http://127.0.0.1:5195/');await page.getByText('할 일 A',{exact:true}).waitFor();
 const selected=()=>page.locator('.kcard.selected').getAttribute('data-key');
 const idle=()=>page.waitForFunction(()=>[...document.querySelectorAll('.kcard')].every(e=>e.draggable));
 await page.keyboard.press('ArrowDown');assert.equal(await selected(),'work:a');await page.keyboard.press('ArrowDown');assert.equal(await selected(),'work:b');
 await page.keyboard.press('ArrowRight');assert.equal(await page.locator('.kcard.selected').count(),0);assert.equal(puts,0);await page.keyboard.press('ArrowRight');assert.equal(await selected(),'work:d');await page.keyboard.press('ArrowLeft');await page.keyboard.press('ArrowLeft');assert.equal(await selected(),'work:a');
 await page.keyboard.press('Shift+ArrowRight');await idle();assert.equal(rows.work.find(c=>c.id==='a').colId,'inprogress');assert.equal(await selected(),'work:a');
 await page.keyboard.press('Shift+H');await idle();assert.equal(rows.work.find(c=>c.id==='a').colId,'hold');assert.equal(await page.locator('[data-status=hold] [data-key="work:a"]').count(),1);
 await page.reload();await page.locator('[data-status=hold] [data-key="work:a"]').waitFor();assert.equal(await page.locator('[data-status=todo] [data-key="work:a"]').count(),0);
 const done=await page.locator('[data-status=done]').boundingBox(),hold=await page.locator('[data-status=hold]').boundingBox();assert(hold.y>done.y+done.height);assert.equal(Math.round(hold.x),Math.round(done.x));
 await page.locator('[data-key="work:a"]').dragTo(page.locator('[data-status=todo]'),{targetPosition:{x:30,y:55}});await idle();assert.equal(rows.work.find(c=>c.id==='a').colId,'todo');
 await page.locator('[data-key="work:a"]').click();await page.getByLabel('마감일',{exact:true}).fill('1208');await page.keyboard.press('ArrowLeft');assert.equal(rows.work.find(c=>c.id==='a').colId,'todo');await page.keyboard.press('Escape');
 await page.keyboard.press('Shift+H');await idle();assert.equal(rows.work.find(c=>c.id==='a').colId,'hold');await page.keyboard.press('Shift+H');await idle();assert.equal(rows.work.find(c=>c.id==='a').colId,'todo');
 await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:'/tmp/kanban-parking.png',fullPage:true});assert.deepEqual(errors,[]);console.log('PASS: keyboard column navigation including empty columns, Shift card moves, park/restore, cloud reload, drag restore, input safety, DONE placement and mobile');
}finally{await browser.close();await server.close()}})().catch(e=>{console.error(e);process.exit(1)});
