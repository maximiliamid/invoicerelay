import test from 'node:test';
import assert from 'node:assert/strict';
import ganache from 'ganache';
import fs from 'node:fs';
import {createPublicClient,createWalletClient,custom,defineChain,encodeAbiParameters,keccak256,toHex,parseEther,decodeFunctionData,encodeFunctionData} from 'viem';
const a=JSON.parse(fs.readFileSync('artifacts/contracts.json'));
const SYSTEM='0x8888888888888888888888888888888888888888';
const chain=defineChain({id:84532,name:'Local simulation',nativeCurrency:{name:'ETH',symbol:'ETH',decimals:18},rpcUrls:{default:{http:['http://127.0.0.1']}}});
const hash=s=>keccak256(toHex(s));
async function fixture(){
 const provider=ganache.provider({logging:{quiet:true},chain:{chainId:84532,hardfork:'shanghai'},wallet:{totalAccounts:4}});
 const addresses=await provider.request({method:'eth_accounts',params:[]});
 const transport=custom(provider);
 const pub=createPublicClient({chain,transport,pollingInterval:10});
 const wallets=addresses.map(account=>createWalletClient({account,chain,transport}));
 async function deploy(name,args=[],wallet=wallets[0],value=0n){
  const tx=await wallet.deployContract({abi:a[name].abi,bytecode:a[name].bytecode,args,value,gas:6000000n});
  const receipt=await pub.waitForTransactionReceipt({hash:tx});
  assert.equal(receipt.status,'success');return receipt.contractAddress;
 }
 async function write(name,address,functionName,args=[],wallet=wallets[0],value=0n){
  const tx=await wallet.writeContract({address,abi:a[name].abi,functionName,args,value,gas:5000000n});
  const receipt=await pub.waitForTransactionReceipt({hash:tx});assert.equal(receipt.status,'success');return receipt;
 }
 const read=(name,address,functionName,args=[])=>pub.readContract({address,abi:a[name].abi,functionName,args});
 const rejects=(name,address,functionName,args=[],wallet=wallets[0],value=0n)=>assert.rejects(pub.simulateContract({address,abi:a[name].abi,functionName,args,account:wallet.account,value}));
 const book=await deploy('InvoiceBook');
 const due=Number((await pub.getBlock()).timestamp)+3600;
 async function create(label='invoice',wallet=wallets[0],deadline=due,amount=parseEther('0.01')){
  const salt=hash(label),ref=hash('Consulting '+label),id=keccak256(encodeAbiParameters([{type:'address'},{type:'bytes32'}],[wallet.account.address,salt]));
  await write('InvoiceBook',book,'createInvoice',[salt,amount,deadline,ref],wallet);return{id,salt,ref,amount};
 }
 return{provider,pub,wallets,addresses,deploy,write,read,rejects,book,due,create,close:()=>provider.disconnect()};
}
test('invoice lifecycle: exact payment, immutable ownership, withdrawal and duplicates',async()=>{
 const x=await fixture();try{
 const item=await x.create();
 await x.rejects('InvoiceBook',x.book,'createInvoice',[item.salt,item.amount,x.due,item.ref]);
 await x.rejects('InvoiceBook',x.book,'createInvoice',[hash('invalid'),0n,x.due,item.ref]);
 await x.rejects('InvoiceBook',x.book,'payInvoice',[hash('absent')],x.wallets[1],item.amount);
 await x.rejects('InvoiceBook',x.book,'payInvoice',[item.id],x.wallets[1],item.amount-1n);
 await x.rejects('InvoiceBook',x.book,'payInvoice',[item.id],x.wallets[1],item.amount+1n);
 await x.write('InvoiceBook',x.book,'payInvoice',[item.id],x.wallets[1],item.amount);
 const invoice=await x.read('InvoiceBook',x.book,'invoices',[item.id]);
 assert.equal(invoice[0].toLowerCase(),x.addresses[0]);assert.equal(invoice[4].toLowerCase(),x.addresses[1]);assert.ok(invoice[3]>0n);
 await x.rejects('InvoiceBook',x.book,'payInvoice',[item.id],x.wallets[1],item.amount);
 await x.rejects('InvoiceBook',x.book,'withdraw',[],x.wallets[1]);
 assert.equal(await x.read('InvoiceBook',x.book,'available',[x.addresses[0]]),item.amount);
 await x.write('InvoiceBook',x.book,'withdraw');
 assert.equal(await x.read('InvoiceBook',x.book,'available',[x.addresses[0]]),0n);
 await x.rejects('InvoiceBook',x.book,'withdraw');
 }finally{await x.close();}
});
test('expired invoices cannot be paid and references cannot be empty',async()=>{
 const x=await fixture();try{
 const item=await x.create('expired');
 await x.provider.request({method:'evm_increaseTime',params:[3601]});await x.provider.request({method:'evm_mine',params:[]});
 await x.rejects('InvoiceBook',x.book,'payInvoice',[item.id],x.wallets[1],item.amount);
 await x.rejects('InvoiceBook',x.book,'createInvoice',[hash('past'),1n,x.due,item.ref]);
 await x.rejects('InvoiceBook',x.book,'createInvoice',[hash('empty'),1n,x.due+8000,'0x'+'00'.repeat(32)]);
 }finally{await x.close();}
});
test('merchant withdrawal resists a real reentrant receiver',async()=>{
 const x=await fixture();try{
 const merchant=await x.deploy('ReentrantMerchant',[x.book]);const salt=hash('reentry');const amount=parseEther('0.01');
 await x.write('ReentrantMerchant',merchant,'create',[salt,amount,x.due,hash('ref')]);
 const id=keccak256(encodeAbiParameters([{type:'address'},{type:'bytes32'}],[merchant,salt]));
 await x.write('InvoiceBook',x.book,'payInvoice',[id],x.wallets[1],amount);
 await x.write('ReentrantMerchant',merchant,'collect');
 assert.equal(await x.read('ReentrantMerchant',merchant,'blocked'),true);
 assert.equal(await x.read('InvoiceBook',x.book,'available',[merchant]),0n);
 assert.equal(await x.pub.getBalance({address:merchant}),amount);
 }finally{await x.close();}
});
async function network(x,configured=true){
 await x.provider.request({method:'evm_setAccountCode',params:[SYSTEM,a.MockOmni.runtime]});
 const reactor=await x.deploy('InvoiceReactor',[84532n,x.book,11155111n],x.wallets[0],parseEther('1'));
 const proxy=await x.deploy('MockProxy');
 const receipt=await x.deploy('ReceiptBook',[84532n,x.book,proxy,reactor],x.wallets[0],parseEther('0.1'));
 if(configured)await x.write('InvoiceReactor',reactor,'configureRecipient',[receipt]);
 const item=await x.create('relay');const payment=await x.write('InvoiceBook',x.book,'payInvoice',[item.id],x.wallets[1],item.amount);
 const event=payment.logs.find(l=>l.address.toLowerCase()===x.book.toLowerCase());
 const log={chainId:84532n,contractAddress:x.book,topic0:BigInt(event.topics[0]),topic1:BigInt(event.topics[1]),topic2:BigInt(event.topics[2]),topic3:0n,data:event.data,blockNumber:payment.blockNumber,opCode:3n,blockHash:BigInt(payment.blockHash),txHash:BigInt(payment.transactionHash),logIndex:BigInt(event.logIndex)};
 return{reactor,proxy,receipt,item,log};
}
test('local Omni simulation: source filters, replay protection, authentic receipt and retry',async()=>{
 const x=await fixture();try{
 const n=await network(x);
 assert.equal(await x.read('MockOmni',SYSTEM,'subscriptionChain'),84532n);
 assert.equal((await x.read('MockOmni',SYSTEM,'subscriptionBook')).toLowerCase(),x.book.toLowerCase());
 await x.rejects('InvoiceReactor',n.reactor,'react',[n.log]);
 for(const bad of [{chainId:1n},{contractAddress:x.addresses[3]},{topic0:1n},{opCode:2n},{data:'0x12'},{topic2:1n<<200n}]){
  await x.write('MockOmni',SYSTEM,'deliver',[n.reactor,{...n.log,...bad}]);
  assert.equal(await x.read('MockOmni',SYSTEM,'requests'),0n);
 }
 await x.write('MockOmni',SYSTEM,'deliver',[n.reactor,n.log]);
 assert.equal(await x.read('MockOmni',SYSTEM,'requests'),1n);
 await x.write('MockOmni',SYSTEM,'deliver',[n.reactor,n.log]);
 assert.equal(await x.read('MockOmni',SYSTEM,'requests'),1n);
 const callback=await x.read('MockOmni',SYSTEM,'last');
 assert.equal(callback.chainId,11155111n);assert.equal(callback.recipient.toLowerCase(),n.receipt.toLowerCase());
 await assert.rejects(x.pub.call({to:n.receipt,account:x.addresses[0],data:callback.payload}));
 await x.rejects('MockProxy',n.proxy,'relay',[n.receipt,x.addresses[2],callback.payload]);
 await x.write('MockProxy',n.proxy,'relay',[n.receipt,n.reactor,callback.payload]);
 const saved=await x.read('ReceiptBook',n.receipt,'receipts',[n.item.id]);
 assert.equal(saved[5],n.item.amount);assert.equal(saved[8].toLowerCase(),toHex(n.log.txHash,{size:32}).toLowerCase());
 await x.write('MockProxy',n.proxy,'relay',[n.receipt,n.reactor,callback.payload]);
 const id=keccak256(encodeAbiParameters([{type:'uint256'},{type:'uint256'}],[n.log.txHash,n.log.logIndex]));
 await x.rejects('InvoiceReactor',n.reactor,'retry',[id],x.wallets[1]);
 await x.write('InvoiceReactor',n.reactor,'retry',[id]);
 assert.equal(await x.read('MockOmni',SYSTEM,'requests'),2n);
 await x.rejects('InvoiceReactor',n.reactor,'configureRecipient',[x.addresses[1]]);
 await x.rejects('InvoiceReactor',n.reactor,'setCallbackGas',[100n]);
 await x.rejects('InvoiceReactor',n.reactor,'setCallbackGas',[800000n],x.wallets[1]);
 await x.write('InvoiceReactor',n.reactor,'setCallbackGas',[800000n]);
 }finally{await x.close();}
});
test('callback billing and source checks reject unauthorized or conflicting data',async()=>{
 const x=await fixture();try{
 const n=await network(x);
 for(const[name,address]of[['InvoiceReactor',n.reactor],['ReceiptBook',n.receipt]])await x.rejects(name,address,'pay',[1n],x.wallets[1]);
 await x.write('MockOmni',SYSTEM,'bill',[n.reactor,100n]);
 await x.write('MockProxy',n.proxy,'bill',[n.receipt,100n]);
 await x.rejects('MockProxy',n.proxy,'bill',[n.receipt,parseEther('1')]);
 await x.write('InvoiceReactor',n.reactor,'coverDebt');
 await x.write('ReceiptBook',n.receipt,'coverDebt');
 await x.write('MockOmni',SYSTEM,'deliver',[n.reactor,n.log]);
 const callback=await x.read('MockOmni',SYSTEM,'last');
 await x.write('MockProxy',n.proxy,'relay',[n.receipt,n.reactor,callback.payload]);
 // Change the authenticated source chain word while preserving the same proxy.
 const mutated=callback.payload.slice(0,74)+toHex(1n,{size:32}).slice(2)+callback.payload.slice(138);
 await x.rejects('MockProxy',n.proxy,'relay',[n.receipt,n.reactor,mutated]);
 const decoded=decodeFunctionData({abi:a.ReceiptBook.abi,data:callback.payload});
 const direct=encodeFunctionData({abi:a.ReceiptBook.abi,functionName:'recordReceipt',args:[n.reactor,decoded.args[1]]});
 await assert.rejects(x.pub.call({to:n.receipt,account:n.reactor,data:direct}));
 for(const changes of [{sourceBook:x.addresses[3]},{amount:n.item.amount+1n}]){
  const data=encodeFunctionData({abi:a.ReceiptBook.abi,functionName:'recordReceipt',args:[decoded.args[0],{...decoded.args[1],...changes}]});
  await x.rejects('MockProxy',n.proxy,'relay',[n.receipt,n.reactor,data]);
 }
 }finally{await x.close();}
});
test('events remain retryable before recipient setup or after a failed callback request',async()=>{
 for(const configured of [false,true]){
  const x=await fixture();try{
   const n=await network(x,configured);
   if(configured)await x.write('MockOmni',SYSTEM,'setRejectRequests',[true]);
   const deferred=await x.write('MockOmni',SYSTEM,'deliver',[n.reactor,n.log]);
   assert.ok(deferred.logs.some(log=>log.topics[0]===hash('DeliveryDeferred(bytes32,bytes32)')));
   const id=keccak256(encodeAbiParameters([{type:'uint256'},{type:'uint256'}],[n.log.txHash,n.log.logIndex]));
   assert.ok((await x.read('InvoiceReactor',n.reactor,'pendingPayloads',[id])).length>2);
   assert.equal(await x.read('InvoiceReactor',n.reactor,'deliveryInvoices',[id]),n.item.id);
   assert.equal(await x.read('MockOmni',SYSTEM,'requests'),0n);
   if(!configured)await x.write('InvoiceReactor',n.reactor,'configureRecipient',[n.receipt]);
   await x.write('MockOmni',SYSTEM,'setRejectRequests',[false]);
   await x.write('InvoiceReactor',n.reactor,'retry',[id]);
   assert.equal(await x.read('MockOmni',SYSTEM,'requests'),1n);
   const callback=await x.read('MockOmni',SYSTEM,'last');
   await x.write('MockProxy',n.proxy,'relay',[n.receipt,n.reactor,callback.payload]);
   assert.equal((await x.read('ReceiptBook',n.receipt,'receipts',[n.item.id]))[5],n.item.amount);
  }finally{await x.close();}
 }
});
