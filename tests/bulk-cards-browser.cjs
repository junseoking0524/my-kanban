const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const {createServer}=await import('vite');const server=await createServer({server:{host:'127.0.0.1',port:5193}});await server.listen();
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/chromium',args:['--no-sandbox','--single-process','--no-zygote']});
 try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const rows={work:[{id:'a',title:'Alpha',colId:'todo',category:'company',priority:'urgent',note:'keep note',price:300,offers:[]},{id:'b',title:'Bravo',colId:'todo',category:'biz'},{id:'d',title:'Delta',colId:'inprogress',category:'company'},{id:'e',title:'Echo',colId:'inprogress',category:'biz'}],personal:[{id:'c',title:'Charlie',colId:'todo',category:'personal'},{id:'f',title:'Foxtrot',colId:'inprogress',category:'personal'},{id:'w',title:'Wish',colId:'done',category:'wannaget'}]};let failDelete='',failPut='';
 await page.route('**/api/**',async r=>{const req=r.request(),url=new URL(req.url()),bid=url.searchParams.get('boardId');if(url.pathname!='/api/cards')return r.fulfill({json:{}});if(req.method()==='GET')return r.fulfill({json:rows[bid]});const body=req.postData()?req.postDataJSON():null;
 if(req.method()==='PATCH'){for(const v of body.items){const card=rows[bid].find(c=>c.id===v.id);if(card)card.sortOrder=v.sortOrder;}return r.fulfill({json:{ok:true}})}
 if(req.method()==='PUT'){if(body.id===failPut){failPut='';return r.fulfill({status:503,json:{error:'test failure'}})}rows[bid]=rows[bid].map(c=>c.id===body.id?body:c);return r.fulfill({json:{ok:true,card:body}})}
 if(req.method()==='DELETE'){const id=url.searchParams.get('id');if(id===failDelete){failDelete='';return r.fulfill({status:503,json:{error:'test failure'}})}rows[bid]=rows[bid].filter(c=>c.id!==id);return r.fulfill({json:{ok:true}})}
 if(req.method()==='POST'){rows[bid].push(body);return r.fulfill({json:{ok:true,card:body}})}return r.fulfill({json:{}});
 });
 const card=k=>page.locator(`[data-key="${k}"]`),toolbar=page.getByRole('toolbar',{name:'카드 선택 및 이동'});
 const idle=()=>page.waitForFunction(()=>[...document.querySelectorAll('.kcard')].every(e=>e.draggable));
 const selected=()=>page.locator('[data-card][aria-selected=true]').evaluateAll(es=>es.map(e=>e.dataset.key));
 const list=lane=>page.locator(`[data-status=${lane}] [data-card]`).evaluateAll(es=>es.map(e=>e.dataset.key));
 await page.goto('http://127.0.0.1:5193/');await card('work:a').waitFor();
 // Ordinary click still edits; Ctrl and Meta toggle selection without opening the panel.
 await card('work:a').click();await page.getByText('카드 편집',{exact:true}).waitFor();await page.keyboard.press('Escape');
 await card('work:a').click({modifiers:['Control']});await card('personal:c').click({modifiers:['Control']});assert.deepEqual(new Set(await selected()),new Set(['work:a','personal:c']));assert.equal(await page.locator('[data-panel]').count(),0);
 await card('work:a').click({modifiers:['Control']});assert.deepEqual(await selected(),['personal:c']);await card('work:a').click({modifiers:['Meta']});assert.equal((await selected()).length,2);
 // Selected cards retain their relative order, crossing storage boards and target stages.
 await card('work:a').dragTo(card('work:d'),{sourcePosition:{x:40,y:35},targetPosition:{x:40,y:4}});await idle();assert.deepEqual(await list('inprogress'),['work:a','personal:c','work:d','work:e','personal:f']);assert.equal(rows.work.find(c=>c.id==='a').note,'keep note');assert.equal(rows.work.find(c=>c.id==='a').price,300);
 await toolbar.getByRole('button',{name:'맨 아래',exact:true}).click();await idle();assert.deepEqual(await list('inprogress'),['work:d','work:e','personal:f','work:a','personal:c']);
 await toolbar.getByRole('button',{name:'가운데',exact:true}).click();await idle();assert.deepEqual(await list('inprogress'),['work:d','work:a','personal:c','work:e','personal:f']);
 await toolbar.getByRole('button',{name:'맨 위',exact:true}).click();await idle();assert.deepEqual((await list('inprogress')).slice(0,2),['work:a','personal:c']);
 await page.reload();await card('work:a').waitFor();assert.deepEqual((await list('inprogress')).slice(0,2),['work:a','personal:c']);
 // Rectangle selection from lane padding; selection must follow visible intersection.
 const a=await card('work:a').boundingBox(),c=await card('personal:c').boundingBox();await page.mouse.move(a.x-5,a.y-2);await page.mouse.down();await page.mouse.move(c.x+c.width+3,c.y+c.height-2,{steps:12});await page.mouse.up();assert.deepEqual(new Set(await selected()),new Set(['work:a','personal:c']));
 await toolbar.getByLabel('선택 카드 단계 이동').selectOption('hold');await idle();assert.equal(rows.work.find(c=>c.id==='a').colId,'hold');assert.equal(rows.personal.find(c=>c.id==='c').colId,'hold');
 // Delete failure keeps the failed card; undo restores all successfully deleted cards.
 failDelete='c';await toolbar.getByRole('button',{name:'선택 삭제',exact:true}).click();await page.getByText('1개 삭제됨 · 1개 실패 (유지됨)',{exact:true}).waitFor();assert(!rows.work.some(c=>c.id==='a'));assert(rows.personal.some(c=>c.id==='c'));
 await page.getByRole('button',{name:'되돌리기',exact:true}).click();await idle();assert(rows.work.some(c=>c.id==='a'&&c.note==='keep note'&&c.price===300));
 // Keyboard Delete processes the whole selection; Ctrl+Z restores both.
 await card('work:a').getByRole('button',{name:'Alpha 선택',exact:true}).click();await card('personal:c').getByRole('button',{name:'Charlie 선택',exact:true}).click();await page.keyboard.press('Delete');await page.getByText('2개 삭제됨',{exact:true}).waitFor();await page.keyboard.press('Control+z');await idle();assert(rows.work.some(c=>c.id==='a'));assert(rows.personal.some(c=>c.id==='c'));
 // Partial stage failure reloads actual saved state, never loses cards.
 await card('work:a').click({modifiers:['Control']});await card('personal:c').click({modifiers:['Control']});failPut='c';await toolbar.getByLabel('선택 카드 단계 이동').selectOption('todo');await page.getByText('일부 변경을 저장하지 못했습니다. 저장된 상태를 다시 불러옵니다.',{exact:true}).waitFor();await idle();assert.equal(rows.work.find(c=>c.id==='a').colId,'todo');assert.equal(rows.personal.find(c=>c.id==='c').colId,'hold');assert.equal(await card('personal:c').count(),1);
 await page.keyboard.press('Escape');assert.equal((await selected()).length,0);
 // Category changes clear selections, select-all only includes this view; mobile buttons remain usable.
 await page.locator('#kanban-category-nav').getByRole('button',{name:/^개인/}).click();await page.keyboard.press('Control+a');assert((await selected()).every(k=>k.startsWith('personal:')));assert(!(await selected()).includes('personal:w'));
 await page.locator('#kanban-category-nav').getByRole('button',{name:/￦anna get/}).click();assert.equal((await selected()).length,0);await card('personal:w').waitFor();await page.setViewportSize({width:390,height:844});await card('personal:w').getByRole('button',{name:'Wish 선택',exact:true}).click();await toolbar.getByLabel('선택 카드 단계 이동').selectOption('inprogress');await idle();assert.equal(rows.personal.find(c=>c.id==='w').colId,'inprogress');assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:'/tmp/bulk-mobile.png',fullPage:true});
 assert.deepEqual(errors,[]);console.log('PASS: click edit, Ctrl/Meta toggle, multi-drag mixed boards, all positions, reload, marquee, hold, partial delete + undo, keyboard batch delete + undo, partial move recovery, filter isolation, mobile selection');
 }finally{await browser.close();await server.close()}
})().catch(e=>{console.error(e);process.exit(1)});
