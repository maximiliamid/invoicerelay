'use client';
import {useEffect,useRef,useState,useCallback} from 'react';
import {createWalletClient,custom,encodeAbiParameters,formatEther,isAddress,keccak256,parseEther,toHex,type Address,type EIP1193Provider,type Hex} from 'viem';
import {abis,baseSepolia,originClient,receiptClient,short,type Deployment,type Invoice} from '../lib/network';
import {savedInvoiceIds,rememberInvoiceIds,sampleInvoices,safeStorage} from '../lib/invoice-state.mjs';
type Provider=EIP1193Provider&{on?:(event:string,handler:(value:unknown)=>void)=>void;removeListener?:(event:string,handler:(value:unknown)=>void)=>void};
declare global{interface Window{ethereum?:Provider;okxwallet?:Provider}}
const empty='0x0000000000000000000000000000000000000000';
const validId=(s:string)=>/^0x[0-9a-fA-F]{64}$/.test(s);
const storageKey='invoicerelay-walkthrough-v1';
function walletProvider(){return window.okxwallet??window.ethereum}
function message(error:unknown){
 const e=error as {code?:number;shortMessage?:string;message?:string;cause?:{code?:number}};
 if(e.code===4001||e.cause?.code===4001||/reject|denied/i.test(e.message??''))return 'Request rejected in your wallet. Nothing was submitted.';
 return e.shortMessage??e.message??'The request failed. Please try again.';
}
function dateInput(){const d=new Date(Date.now()+7*86400000);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16)}
export default function Workspace(){
 const localStorage=safeStorage(typeof window==='undefined'?null:window);
 const[mode,setMode]=useState<'live'|'walkthrough'>('live');
 const[deployment,setDeployment]=useState<Deployment|null>(null);
 const[manifestError,setManifestError]=useState('');
 const[account,setAccount]=useState<Address|null>(null);
 const[chain,setChain]=useState<number|null>(null);
 const[items,setItems]=useState<Invoice[]>([]);
 const[selected,setSelected]=useState<string|null>(null);
 const[busy,setBusy]=useState('');
 const[notice,setNotice]=useState('');
 const[error,setError]=useState('');
 const[loading,setLoading]=useState(true);
 const[showForm,setShowForm]=useState(false);
 const[reference,setReference]=useState('');
 const[amount,setAmount]=useState('0.001');
 const[dueAt,setDueAt]=useState(dateInput);
 const[lookup,setLookup]=useState('');
 const[copied,setCopied]=useState(false);
 const referenceInput=useRef<HTMLInputElement>(null);
 const initialLookup=useRef<string|null>(null);
 const viewGeneration=useRef(0);
 const ready=Boolean(deployment?.origin.address&&isAddress(deployment.origin.address)&&deployment.destination.address&&isAddress(deployment.destination.address)&&deployment.reactive.address&&isAddress(deployment.reactive.address)&&deployment.origin.chainId===84532&&deployment.destination.chainId===11155111&&deployment.reactive.chainId===5318007);
 const invoice=items.find(i=>i.id===selected);
 const storeScope=deployment?.origin.address?'invoicerelay-live-'+deployment.origin.address.toLowerCase():null;
 useEffect(()=>{
  const params=new URLSearchParams(location.search);
  if(params.get('mode')==='walkthrough'){setMode('walkthrough');const saved=sampleInvoices(localStorage,storageKey);setItems(saved);setSelected(saved[0]?.id??null);}
  initialLookup.current=params.get('invoice');
  fetch('/deployments.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Deployment configuration is unavailable.');return r.json()}).then(setDeployment).catch(e=>setManifestError(message(e))).finally(()=>setLoading(false));
  const provider=walletProvider();
  if(!provider)return;
  const accounts=(value:unknown)=>setAccount((value as Address[])[0]??null);
  const chains=(value:unknown)=>setChain(Number(value));
  void provider.request({method:'eth_accounts'}).then(accounts).catch(()=>{});
  void provider.request({method:'eth_chainId'}).then(chains).catch(()=>{});
  provider.on?.('accountsChanged',accounts);provider.on?.('chainChanged',chains);
  return()=>{provider.removeListener?.('accountsChanged',accounts);provider.removeListener?.('chainChanged',chains)};
 },[]);
 const readInvoice=useCallback(async(id:string)=>{
  const generation=viewGeneration.current;
  if(!deployment?.origin.address||!deployment.destination.address||!validId(id))throw Error('Enter a valid invoice ID.');
  const data=await originClient.readContract({address:deployment.origin.address,abi:abis.InvoiceBook,functionName:'invoices',args:[id as Hex]}) as readonly [Address,bigint,number,number,Address,Hex];
  if(data[0].toLowerCase()===empty)throw Error('No invoice found for this ID.');
  let mirrored=false,sourceTx:string|undefined,receiptError:string|undefined;
  try{const receipt=await receiptClient.readContract({address:deployment.destination.address,abi:abis.ReceiptBook,functionName:'receipts',args:[id as Hex]}) as readonly unknown[];mirrored=BigInt(receipt[5] as bigint)>0n;if(mirrored)sourceTx=receipt[8] as string;}
  catch{receiptError='Receipt network unavailable. Refresh to check destination status.'}
  const item:Invoice={id,reference:'Invoice '+short(id),referenceHash:data[5],merchant:data[0],amount:data[1].toString(),dueAt:Number(data[2]),paidAt:Number(data[3]),payer:data[4],paymentTx:sourceTx,receipt:mirrored,receiptError};
  if(generation===viewGeneration.current)setItems(old=>{const prev=old.find(i=>i.id===id);const next={...item,receipt:receiptError?(prev?.receipt??false):mirrored,reference:prev?.reference??item.reference,paymentTx:sourceTx??prev?.paymentTx};return old.some(i=>i.id===id)?old.map(i=>i.id===id?next:i):[next,...old]});
  return item;
 },[deployment]);
 useEffect(()=>{
  if(mode!=='live'||!ready||!storeScope)return;
  const generation=viewGeneration.current;
  const ids:string[]=savedInvoiceIds(localStorage,storeScope).slice(0,30);
  const fromLink=initialLookup.current;if(fromLink&&validId(fromLink)&&!ids.includes(fromLink))ids.unshift(fromLink);
  initialLookup.current=null;
  if(ids.length){setBusy('Loading invoices');Promise.allSettled(ids.map(readInvoice)).then(results=>{if(generation!==viewGeneration.current)return;const good=results.find(r=>r.status==='fulfilled');if(good?.status==='fulfilled')setSelected(good.value.id);const bad=results.find(r=>r.status==='rejected');if(bad?.status==='rejected')setError(message(bad.reason));}).finally(()=>{if(generation===viewGeneration.current)setBusy('')});}
 },[mode,ready,storeScope,readInvoice]);
 useEffect(()=>{try{if(mode==='walkthrough'&&!loading)localStorage.setItem(storageKey,JSON.stringify(items));if(mode==='live'&&ready&&storeScope&&items.length)rememberInvoiceIds(localStorage,storeScope,items.map(i=>i.id));}catch{setError('Browser storage is unavailable. Keep your invoice payment links before closing this page.');}},[items,mode,ready,storeScope,loading]);
 useEffect(()=>{if(mode!=='live'||!ready||!selected)return;const generation=viewGeneration.current;const timer=setInterval(()=>{void readInvoice(selected).catch(e=>{if(generation===viewGeneration.current)setError(message(e))})},12000);return()=>clearInterval(timer)},[mode,ready,selected,readInvoice]);
 useEffect(()=>{if(showForm)referenceInput.current?.focus()},[showForm]);
 async function run(label:string,fn:()=>Promise<void>){if(busy)return;setBusy(label);setError('');setNotice('');try{await fn()}catch(e){setError(message(e))}finally{setBusy('')}}
 function switchMode(next:'live'|'walkthrough'){
  if(busy)return;viewGeneration.current+=1;setMode(next);setItems([]);setSelected(null);setError('');setNotice('');setShowForm(false);setCopied(false);
  const url=new URL(location.href);url.search='';if(next==='walkthrough')url.searchParams.set('mode','walkthrough');history.replaceState(null,'',url);
  if(next==='walkthrough'){const saved=sampleInvoices(localStorage,storageKey);setItems(saved);setSelected(saved[0]?.id??null);}
 }
 async function connect(){await run('Connecting wallet',async()=>{const p=walletProvider();if(!p)throw Error('No wallet detected. Open this page in a browser with an Ethereum wallet installed.');const a=await p.request({method:'eth_requestAccounts'}) as Address[];setAccount(a[0]??null);setChain(Number(await p.request({method:'eth_chainId'})));});}
 async function switchNetwork(){await run('Switching network',async()=>{const p=walletProvider();if(!p)throw Error('Connect a wallet first.');try{await p.request({method:'wallet_switchEthereumChain',params:[{chainId:'0x14a34'}]})}catch(e){if((e as {code?:number}).code!==4902)throw e;await p.request({method:'wallet_addEthereumChain',params:[{chainId:'0x14a34',chainName:'Base Sepolia',nativeCurrency:{name:'ETH',symbol:'ETH',decimals:18},rpcUrls:['https://sepolia.base.org'],blockExplorerUrls:['https://sepolia.basescan.org']}]});}setChain(Number(await p.request({method:'eth_chainId'})));});}
 async function send(functionName:string,args:unknown[],value?:bigint){
  const p=walletProvider();if(!p||!account)throw Error('Connect your wallet first.');if(Number(await p.request({method:'eth_chainId'}))!==84532)throw Error('Wrong network. Switch your wallet to Base Sepolia.');
  if(!ready||!deployment?.origin.address)throw Error('Live contracts have not been configured.');
  const wallet=createWalletClient({account,chain:baseSepolia,transport:custom(p)});
  const simulation=await originClient.simulateContract({address:deployment.origin.address,abi:abis.InvoiceBook,functionName,args,account,value});
  const hash=await wallet.writeContract(simulation.request);
  setNotice('Transaction submitted: '+hash);
  const receipt=await originClient.waitForTransactionReceipt({hash,timeout:120000});
  if(receipt.status!=='success')throw Error('The transaction reverted. Check its details in your wallet.');
  return hash;
 }
 async function create(event:React.FormEvent){event.preventDefault();await run('Creating invoice',async()=>{
  const value=parseEther(amount);const deadline=Math.floor(new Date(dueAt).getTime()/1000);
  if(value<=0n||!Number.isFinite(deadline)||deadline<=Date.now()/1000)throw Error('Use a positive ETH amount and a future due date.');
  const ref=reference.trim();if(!ref)throw Error('Enter an invoice reference.');
  const refHash=keccak256(toHex(ref));
  if(mode==='walkthrough'){
   const item:Invoice={id:'sample:'+crypto.randomUUID(),reference:ref,referenceHash:refHash,merchant:'Local walkthrough',amount:value.toString(),dueAt:deadline,paidAt:0,payer:'',receipt:false};setItems(old=>[item,...old]);setSelected(item.id);setNotice('Sample invoice created locally. No blockchain transaction was sent.');
  }else{
   if(!account)throw Error('Connect your wallet first.');const salt=toHex(crypto.getRandomValues(new Uint8Array(32)));
   const id=keccak256(encodeAbiParameters([{type:'address'},{type:'bytes32'}],[account,salt]));
   await send('createInvoice',[salt,value,deadline,refHash]);const item=await readInvoice(id);
   setItems(old=>old.map(i=>i.id===id?{...item,reference:ref}:i));setSelected(id);setNotice('Invoice created on Base Sepolia.');
  }
  setShowForm(false);setReference('');
 });}
 async function pay(){if(!invoice)return;await run('Confirming payment',async()=>{
  if(mode==='walkthrough'){setItems(old=>old.map(i=>i.id===invoice.id?{...i,paidAt:Math.floor(Date.now()/1000),payer:'Local payer'}:i));setNotice('Sample payment recorded. Continue with Simulate receipt to see the next step.');}
  else{const tx=await send('payInvoice',[invoice.id],BigInt(invoice.amount));await readInvoice(invoice.id);setItems(old=>old.map(i=>i.id===invoice.id?{...i,paymentTx:tx}:i));setNotice('Payment confirmed. Waiting for Reactive to deliver the receipt.');}
 });}
 async function lookupInvoice(event:React.FormEvent){event.preventDefault();await run('Finding invoice',async()=>{await readInvoice(lookup.trim());setSelected(lookup.trim());setLookup('')});}
 async function copy(){if(!invoice)return;await run('Copying link',async()=>{if(mode==='walkthrough'){await navigator.clipboard.writeText(invoice.id)}else{const url=new URL(location.origin);url.searchParams.set('invoice',invoice.id);await navigator.clipboard.writeText(url.toString())}setCopied(true);setNotice(mode==='walkthrough'?'Sample ID copied. It is local to this browser.':'Payment link copied.');});}
 const expired=invoice&&!invoice.paidAt&&invoice.dueAt<Date.now()/1000;
 const canWrite=mode==='walkthrough'||(ready&&Boolean(account)&&chain===84532);
 return <>
 <a className="skip" href="#workspace">Skip to invoices</a>
 <header className="topbar"><a className="wordmark" href="/">InvoiceRelay<span>Payment records, connected.</span></a><div className="wallet"><span className="network-label">Testnet workspace</span><button onClick={connect} disabled={Boolean(busy)}>{account?short(account):'Connect wallet'}</button></div></header>
 <main id="workspace">
  <div className="page-heading"><div><p className="eyebrow">Your invoice desk</p><h1>Keep the payment.<br/><span>Carry the proof.</span></h1><p className="intro">Get paid on Base Sepolia. Follow the receipt on Ethereum Sepolia.</p></div><div className="mode-switch" aria-label="Workspace mode"><button aria-pressed={mode==='live'} onClick={()=>switchMode('live')} disabled={Boolean(busy)}>Live testnet</button><button aria-pressed={mode==='walkthrough'} onClick={()=>switchMode('walkthrough')} disabled={Boolean(busy)}>Local walkthrough</button></div></div>
  {mode==='walkthrough'?<div className="mode-note"><strong>Local walkthrough</strong><span>Practice the invoice flow in this browser. No funds move and no onchain receipt is created.</span><button onClick={()=>{if(confirm('Clear all local sample invoices?')){setItems([]);setSelected(null);localStorage.removeItem(storageKey)}}} disabled={Boolean(busy)||items.length===0}>Reset samples</button></div>:<div className="mode-note"><strong>Base Sepolia → Reactive Lasna → Ethereum Sepolia</strong><span>Testnet ETH only. Funds stay on Base; Reactive records the payment on Sepolia.</span></div>}
  {loading&&<p role="status">Loading deployment configuration…</p>}
  {mode==='live'&&!loading&&!ready&&<div className="state-message"><strong>Live deployment is not connected yet.</strong><p>{manifestError||'You can explore the local walkthrough while the contracts are prepared. Live transactions are disabled.'}</p><button onClick={()=>switchMode('walkthrough')}>Open local walkthrough</button></div>}
  {mode==='live'&&account&&chain!==84532&&<div className="state-message"><strong>Your wallet is on another network.</strong><p>Invoice creation and payment use Base Sepolia (84532).</p><button onClick={switchNetwork} disabled={Boolean(busy)}>Switch to Base Sepolia</button></div>}
  <div className="announcements" aria-live="polite" aria-atomic="true">{busy&&<p className="status">{busy}…</p>}{notice&&<p className="status break">{notice}</p>}</div>
  {error&&<div className="error" role="alert"><strong>Action needs attention</strong><p className="break">{error}</p><button onClick={()=>setError('')}>Dismiss</button></div>}
  <section className="ledger" aria-labelledby="ledger-heading">
   <div className="ledger-heading"><div><h2 id="ledger-heading">Invoices</h2><p>{items.length===0?'Your workspace is ready.':items.length+' invoice'+(items.length===1?'':'s')+' in this browser'}</p></div><button className="primary" onClick={()=>setShowForm(v=>!v)} disabled={Boolean(busy)||!canWrite}>{showForm?'Close form':'New invoice'}</button></div>
   {showForm&&<form className="create-form" onSubmit={create}><h3>New invoice</h3><p>Use a reference without customer names or private information. Only its hash goes onchain.</p><div className="form-grid"><label>Invoice reference<input ref={referenceInput} value={reference} onChange={e=>setReference(e.target.value)} maxLength={80} required placeholder="INV-2026-001"/></label><label>Amount in ETH<input value={amount} onChange={e=>setAmount(e.target.value)} inputMode="decimal" required pattern="[0-9]+([.][0-9]{1,18})?" aria-describedby="amount-help"/><small id="amount-help">Exact amount required at payment.</small></label><label>Due date and time<input type="datetime-local" value={dueAt} onChange={e=>setDueAt(e.target.value)} required/></label></div><button className="primary" type="submit" disabled={Boolean(busy)}>{mode==='walkthrough'?'Create sample invoice':'Create on Base Sepolia'}</button></form>}
   {mode==='live'&&ready&&<form className="lookup" onSubmit={lookupInvoice}><label htmlFor="lookup">Find an invoice by ID</label><div><input id="lookup" value={lookup} onChange={e=>setLookup(e.target.value)} placeholder="0x…" required pattern="0x[0-9a-fA-F]{64}"/><button type="submit" disabled={Boolean(busy)}>Find invoice</button></div></form>}
   <div className="desk"><aside className="invoice-list" aria-label="Invoice list">{items.length?items.map(i=><button key={i.id} className={'invoice-row '+(selected===i.id?'selected':'')} aria-pressed={selected===i.id} onClick={()=>{setSelected(i.id);setCopied(false)}}><span className="row-top"><strong>{i.reference}</strong><span>{formatEther(BigInt(i.amount))} ETH</span></span><span className="row-bottom"><span>{i.receipt?'Receipt recorded':i.paidAt?'Awaiting receipt':i.dueAt<Date.now()/1000?'Expired':'Unpaid'}</span><span>{new Date(i.dueAt*1000).toLocaleDateString()}</span></span></button>):<div className="list-empty"><span className="empty-number">01</span><h3>Start with an invoice.</h3><p>Create a payment request with an amount, reference and due date.</p>{!canWrite&&mode==='live'&&<p>{ready?'Connect a wallet on Base Sepolia to begin.':'The local walkthrough is available above.'}</p>}</div>}</aside>
   <article className="invoice-detail">{invoice?<><div className="document-top"><span>Invoice / {mode==='walkthrough'?'Local sample':'Base Sepolia'}</span><span className="badge">{invoice.receipt?'Receipt recorded':invoice.paidAt?'Payment received':expired?'Expired':'Awaiting payment'}</span></div><h2>{invoice.reference}</h2><div className="invoice-amount">{formatEther(BigInt(invoice.amount))}<span>ETH</span></div><dl className="facts"><div><dt>Pay to</dt><dd className="break">{invoice.merchant}</dd></div><div><dt>Due</dt><dd>{new Date(invoice.dueAt*1000).toLocaleString()}</dd></div><div><dt>Invoice ID</dt><dd className="break">{invoice.id}</dd></div><div><dt>Reference hash</dt><dd className="break">{short(invoice.referenceHash)}</dd></div></dl><div className="actions">{!invoice.paidAt&&<button className="primary" onClick={pay} disabled={Boolean(busy)||!canWrite||Boolean(expired)}>{expired?'Invoice expired':mode==='walkthrough'?'Simulate payment':'Pay exact amount'}</button>}<button onClick={copy} disabled={Boolean(busy)}>{copied?'Copied':mode==='walkthrough'?'Copy sample ID':'Copy payment link'}</button>{mode==='live'&&<button onClick={()=>run('Refreshing receipt',async()=>{await readInvoice(invoice.id);setNotice('Invoice and receipt refreshed.')})} disabled={Boolean(busy)}>Refresh status</button>}</div>
   <section className="receipt-trail"><h3>Payment trail</h3><ol>
    <li><span className="step-index">1</span><div><strong>Invoice created</strong><p>Amount and merchant fixed at creation.</p></div></li>
    <li><span className="step-index">{invoice.paidAt?'✓':'2'}</span><div><strong>{invoice.paidAt?'Payment received':'Waiting for payment'}</strong><p>{invoice.paidAt?new Date(invoice.paidAt*1000).toLocaleString():'Client pays the exact amount on Base Sepolia.'}</p>{invoice.paymentTx&&<a href={'https://sepolia.basescan.org/tx/'+invoice.paymentTx} target="_blank" rel="noreferrer">View payment transaction</a>}</div></li>
    <li><span className="step-index">{invoice.receipt?'✓':'3'}</span><div><strong>{invoice.receiptError?'Receipt status unavailable':invoice.receipt?'Receipt recorded':invoice.paidAt?'Awaiting Reactive callback':'Receipt follows payment'}</strong><p>{invoice.receiptError??(mode==='walkthrough'?'This step is simulated locally.':invoice.receipt?'The destination contract confirms this payment.':'Reactive watches the payment event and delivers a receipt to Sepolia.')}</p>{mode==='walkthrough'&&Boolean(invoice.paidAt)&&!invoice.receipt&&<button onClick={()=>{setItems(old=>old.map(i=>i.id===invoice.id?{...i,receipt:true}:i));setNotice('Local receipt simulation complete. No network transaction was sent.')}}>Simulate receipt</button>}{mode==='live'&&invoice.receipt&&deployment?.destination.address&&<a href={'https://sepolia.etherscan.io/address/'+deployment.destination.address} target="_blank" rel="noreferrer">Inspect receipt contract</a>}</div></li>
   </ol></section>
   {mode==='live'&&account?.toLowerCase()===invoice.merchant.toLowerCase()&&Boolean(invoice.paidAt)&&<section className="withdraw"><h3>Merchant balance</h3><p>Withdraw your available payments from the origin contract. Receipt delivery does not move your funds.</p><button onClick={()=>run('Withdrawing payments',async()=>{const value=await originClient.readContract({address:deployment!.origin.address!,abi:abis.InvoiceBook,functionName:'available',args:[account]}) as bigint;if(value===0n)throw Error('You have no payments available to withdraw.');await send('withdraw',[]);setNotice('Available merchant payments withdrawn.');})} disabled={Boolean(busy)||!canWrite}>Withdraw available payments</button></section>}
   </>:<div className="detail-empty"><p className="eyebrow">A clear record, from both sides</p><h2>One invoice.<br/>Two connected records.</h2><p>Select an invoice to see its amount, payment and destination receipt together.</p><div className="paper-rule"/><p className="small">A receipt proves that the invoice was paid. It does not bridge the payment or verify delivery of the underlying work.</p></div>}</article></div>
  </section>
  <footer><span>InvoiceRelay · Testnet prototype</span><a href="/guide">How payments and receipts work</a><a href="https://dev.reactive.network/" target="_blank" rel="noreferrer">Reactive documentation</a></footer>
 </main></>;
}
