import test from 'node:test';
import assert from 'node:assert/strict';
import {rememberInvoiceIds,savedInvoiceIds,sampleInvoices,safeStorage} from '../lib/invoice-state.mjs';
const id=n=>'0x'+n.toString(16).padStart(64,'0');
const memory=()=>{const data=new Map();return{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}};
test('partial RPC results never delete failed or older saved invoice IDs',()=>{
 const storage=memory(),all=Array.from({length:35},(_,i)=>id(i+1));
 rememberInvoiceIds(storage,'live',all);
 rememberInvoiceIds(storage,'live',[all[1],all[4]]);
 assert.equal(savedInvoiceIds(storage,'live').length,35);
 assert.deepEqual(new Set(savedInvoiceIds(storage,'live')),new Set(all));
 rememberInvoiceIds(storage,'live',[]);
 assert.equal(savedInvoiceIds(storage,'live').length,35);
});
test('corrupt or non-sample persisted content is ignored',()=>{
 const storage=memory();storage.setItem('samples','not json');assert.deepEqual(sampleInvoices(storage,'samples'),[]);
 storage.setItem('samples',JSON.stringify([{id:'sample:bad',amount:'not a number'},{id:id(1)}]));
 assert.deepEqual(sampleInvoices(storage,'samples'),[]);
});
test('blocked localStorage getters do not crash reads or reset',()=>{
 const browser={get localStorage(){throw Error('Storage blocked by browser policy');}};
 const storage=safeStorage(browser);
 assert.deepEqual(sampleInvoices(storage,'sample'),[]);
 assert.deepEqual(savedInvoiceIds(storage,'live'),[]);
 assert.doesNotThrow(()=>storage.removeItem('sample'));
 assert.throws(()=>rememberInvoiceIds(storage,'live',[id(1)]),/Storage blocked/);
});
