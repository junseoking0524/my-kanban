import test from 'node:test';
import assert from 'node:assert/strict';
import {google} from 'googleapis';
import handler from '../api/cards.js';

test('order updates touch only L, survive card edits, validate input and skip calendar writes',async()=>{
 const sheetsOriginal=google.sheets,calendarOriginal=google.calendar;
 const rows=[['a','todo','First','memo','','','','[]',0,'company','urgent'],['b','todo','Second','','','','','[]',0,'company','normal']];
 const batches=[],headers=[],expansions=[];let calendarCalls=0;
 google.calendar=()=>({events:{insert:async()=>{calendarCalls++;throw Error('unexpected calendar write')},delete:async()=>{calendarCalls++;}}});
 google.sheets=()=>({spreadsheets:{get:async()=>({data:{sheets:[{properties:{title:'work',sheetId:1,gridProperties:{columnCount:11,rowCount:2000}}},{properties:{title:'personal',sheetId:2,gridProperties:{columnCount:11,rowCount:2000}}}]}}),batchUpdate:async args=>{expansions.push(args.requestBody.requests)},values:{
 get:async()=>({data:{values:rows.map(r=>[...r])}}),
 update:async({range,requestBody})=>{if(range.includes('H1:'))headers.push(range);else rows[Number(range.match(/A(\d+)/)[1])-2]=requestBody.values[0];},
 batchUpdate:async({requestBody})=>{batches.push(requestBody);for(const d of requestBody.data){assert.match(d.range,/!L\d+$/);rows[Number(d.range.match(/L(\d+)/)[1])-2][11]=d.values[0][0];}},
 clear:async()=>{}
 }}});
 const call=async(method,body,boardId='work')=>{const res={statusCode:200,setHeader(){},status(n){this.statusCode=n;return this},json(body){this.body=body;return this},end(){return this}};await handler({method,body,query:{boardId}},res);return res;};
 try{
  assert.equal((await call('GET')).body[0].sortOrder,null);
  const content=rows.map(r=>r.slice(0,11));
  assert.equal((await call('PATCH',{items:[{id:'b',sortOrder:0},{id:'a',sortOrder:1}]})).statusCode,200);
  assert.deepEqual(rows.map(r=>r.slice(0,11)),content);assert.equal(batches.length,1);
  const cards=(await call('GET')).body;assert.equal(cards[1].sortOrder,0);assert.equal(cards[0].sortOrder,1);
  const {sortOrder,...legacy}=cards[0];await call('PUT',legacy);assert.equal(rows[0][11],1);
  await call('PUT',{...legacy,colId:'inprogress',sortOrder:null});assert.equal(rows[0][11],'');
  await call('PUT',{...legacy,colId:'hold'});assert.equal((await call('GET')).body[0].colId,'hold');
  const before=JSON.stringify(rows);assert.equal((await call('PATCH',{items:[{id:'a',sortOrder:NaN}]})).statusCode,400);assert.equal((await call('PATCH',{items:[{id:'missing',sortOrder:0}]})).statusCode,409);assert.equal((await call('PATCH',{items:[{id:'a',sortOrder:0},{id:'a',sortOrder:1}]})).statusCode,400);assert.equal(JSON.stringify(rows),before);
  await call('GET',undefined,'personal');assert.deepEqual(headers.sort(),['personal!H1:L1','work!H1:L1']);assert(expansions.flat().some(r=>r.appendDimension?.length===1));assert.equal(calendarCalls,0);
 }finally{google.sheets=sheetsOriginal;google.calendar=calendarOriginal;}
});
