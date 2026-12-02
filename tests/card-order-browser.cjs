const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const {createServer}=await import('vite');const server=await createServer({server:{host:'127.0.0.1',port:5190}});await server.listen();
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/chromium',args:['--no-sandbox','--single-process','--no-zygote']});
 try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const rows={work:[{id:'a',title:'Urgent A',colId:'todo',category:'company',priority:'urgent'},{id:'b',title:'Normal B',colId:'todo',category:'company',priority:'normal'},{id:'e',title:'Important E',colId:'todo',category:'company',priority:'important'},{id:'d',title:'Stage D',colId:'inprogress',category:'company',priority:'normal'}],personal:[{id:'c',title:'Personal C',colId:'todo',category:'personal',priority:'normal'}]};let failed=false,patches=0;
 await page.route('**/api/cards?**',r=>{const req=r.request(),bid=new URL(req.url()).searchParams.get('boardId');if(req.method()==='GET')return r.fulfill({json:rows[bid]||[]});const body=req.postDataJSON();if(req.method()==='PATCH'){patches++;if(failed){failed=false;return r.fulfill({status:503,json:{error:'test save failure'}})}for(const i of body.items)rows[bid].find(c=>c.id===i.id).sortOrder=i.sortOrder;return r.fulfill({json:{ok:true}})}if(req.method()==='PUT'){rows[bid]=rows[bid].map(c=>c.id===body.id?body:c);return r.fulfill({json:{ok:true,card:body}})}return r.fulfill({json:{ok:true}})});
 await page.goto('http://127.0.0.1:5190/');await page.locator('[data-key="work:b"]').waitFor();
 const list=()=>page.locator('[data-status=todo] .kcard').evaluateAll(es=>es.map(e=>e.getAttribute('data-key')));
 const idle=()=>page.waitForFunction(()=>[...document.querySelectorAll('.kcard')].every(e=>e.draggable));
 const drag=async(source,target,after=false)=>{const to=page.locator(`[data-key="${target}"]`),box=await to.boundingBox();await page.locator(`[data-key="${source}"]`).dragTo(to,{sourcePosition:{x:40,y:30},targetPosition:{x:40,y:after?box.height-3:3}});await idle();};
 assert.deepEqual(await list(),['work:a','work:e','work:b','personal:c']);
 assert.equal(await page.locator('[data-card-controls]').count(),0);assert.equal(await page.getByRole('button',{name:'세로로 보기',exact:true}).count(),0);
 await drag('work:b','work:a');await page.waitForFunction(()=>document.querySelector('[data-status=todo] .kcard')?.getAttribute('data-key')==='work:b');await idle();assert.deepEqual(await list(),['work:b','work:a','work:e','personal:c']);assert.equal(rows.work.find(c=>c.id==='a').priority,'urgent');assert.equal(await page.getByText('카드 편집',{exact:true}).count(),0);
 await page.reload();await page.locator('[data-key="work:b"]').waitFor();assert.deepEqual(await list(),['work:b','work:a','work:e','personal:c']);
 await drag('work:b','personal:c',true);assert.deepEqual(await list(),['work:a','work:e','personal:c','work:b']);
 const count=patches;await drag('work:b','personal:c',true);assert.equal(patches,count);
 const before=await list();failed=true;await drag('work:e','work:a');await page.getByText('순서를 저장하지 못했습니다. 다시 시도해 주세요.',{exact:true}).waitFor();await idle();assert.deepEqual(await list(),before);
 await drag('work:b','work:d');await page.waitForFunction(()=>document.querySelector('[data-status=inprogress] [data-key="work:b"]'));assert.equal(rows.work.find(c=>c.id==='b').colId,'inprogress');
 await page.locator('[data-key="work:a"]').click();await page.getByText('카드 편집',{exact:true}).waitFor();assert.deepEqual(errors,[]);
 console.log(JSON.stringify({passed:true,dragUp:true,dragDown:true,crossBoard:true,reload:true,noOp:true,failureRecovery:true,originalCardUI:true,clickEdit:true}));
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
