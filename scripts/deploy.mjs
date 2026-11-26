import fs from 'node:fs';
import {createPublicClient,createWalletClient,http,defineChain,getAddress,parseEther,encodeDeployData} from 'viem';
import {privateKeyToAccount} from 'viem/accounts';
import {baseSepolia,sepolia} from 'viem/chains';
import {compile} from './compile.mjs';
const artifacts=compile();
const lasna=defineChain({id:5318007,name:'Reactive Lasna',nativeCurrency:{name:'lREACT',symbol:'lREACT',decimals:18},rpcUrls:{default:{http:['https://lasna-rpc.rnk.dev/']}}});
const networks={
 origin:{chain:baseSepolia,url:process.env.BASE_SEPOLIA_RPC||'https://sepolia.base.org'},
 reactive:{chain:lasna,url:process.env.LASNA_RPC||'https://lasna-rpc.rnk.dev/'},
 destination:{chain:sepolia,url:process.env.SEPOLIA_RPC||'https://ethereum-sepolia-rpc.publicnode.com'}
};
const secret=process.env.DEPLOYER_KEY||(process.env.DEPLOYER_FILE?JSON.parse(fs.readFileSync(process.env.DEPLOYER_FILE,'utf8')).privateKey:null);
if(!secret||!/^0x[0-9a-fA-F]{64}$/.test(secret))throw Error('Set DEPLOYER_KEY or DEPLOYER_FILE to an ignored local key file.');
const account=privateKeyToAccount(secret);
const clients={};
for(const[name,n]of Object.entries(networks)){
 const transport=http(n.url,{timeout:20000,retryCount:1});
 const pub=createPublicClient({chain:n.chain,transport,pollingInterval:1500});
 const id=await pub.getChainId();if(id!==n.chain.id)throw Error(name+' RPC chain mismatch: '+id);
 clients[name]={pub,wallet:createWalletClient({account,chain:n.chain,transport})};
 console.log(name+' chain '+id+' verified; deployer '+account.address);
}
const proxy=getAddress('0xaa14d9cd0f788ca23d11805986c1d8bd035d23b4');
const SYSTEM='0x8888888888888888888888888888888888888888';
for(const[name,address]of[['reactive',SYSTEM],['destination',proxy]]){const code=await clients[name].pub.getCode({address});if(!code||code==='0x')throw Error(name+' protocol contract has no code');}
fs.mkdirSync('.local',{recursive:true});
const progressPath='.local/deployment-progress.json';
const state=fs.existsSync(progressPath)?JSON.parse(fs.readFileSync(progressPath,'utf8')):{deployer:account.address};
if(state.deployer.toLowerCase()!==account.address.toLowerCase())throw Error('Progress belongs to another deployer; use its key or a fresh project directory.');
for(const[name,minimum]of[['origin',parseEther('0.001')],['reactive',parseEther('1.1')],['destination',parseEther('0.006')]]){
 if(state[name]?.address || state[name]?.pendingTransaction) continue;
 const balance=await clients[name].pub.getBalance({address:account.address});if(balance<minimum)throw Error(name+' needs testnet funding before deployment');
}
function save(){fs.writeFileSync(progressPath,JSON.stringify(state,null,2)+'\n');}
async function deploy(network,name,args,value=0n){
 const {pub,wallet}=clients[network];
 if(state[network]?.address){
  const code=await pub.getCode({address:state[network].address});if(!code||code==='0x')throw Error('Recorded '+network+' deployment has no code; inspect progress');
  return state[network].address;
 }
 let tx=state[network]?.pendingTransaction;
 if(!tx){
  const data=encodeDeployData({abi:artifacts[name].abi,bytecode:artifacts[name].bytecode,args});
  const estimate=await pub.estimateGas({account:account.address,data,value});
  const gas=estimate+(estimate+4n)/5n;
  tx=await wallet.deployContract({abi:artifacts[name].abi,bytecode:artifacts[name].bytecode,args,value,gas,gasPrice:await pub.getGasPrice()});
  state[network]={chainId:networks[network].chain.id,pendingTransaction:tx};save();
 }
 const receipt=await pub.waitForTransactionReceipt({hash:tx,timeout:180000});
 if(receipt.status!=='success'||!receipt.contractAddress)throw Error(network+' deployment reverted; inspect '+tx);
 const address=receipt.contractAddress;
 const code=await pub.getCode({address});if(!code||code==='0x')throw Error('No runtime code after '+network+' deployment');
 state[network]={chainId:networks[network].chain.id,address,block:receipt.blockNumber.toString(),transaction:tx};save();
 console.log(name+' '+address+' tx '+tx);return address;
}
const origin=await deploy('origin','InvoiceBook',[]);
const reactor=await deploy('reactive','InvoiceReactor',[84532n,origin,11155111n],parseEther('1'));
const receipt=await deploy('destination','ReceiptBook',[84532n,origin,proxy,reactor],parseEther('0.005'));
const current=await clients.reactive.pub.readContract({address:reactor,abi:artifacts.InvoiceReactor.abi,functionName:'recipient'});
if(current==='0x0000000000000000000000000000000000000000'){
 let tx=state.configureTransaction;
 if(!tx){tx=await clients.reactive.wallet.writeContract({address:reactor,abi:artifacts.InvoiceReactor.abi,functionName:'configureRecipient',args:[receipt],gas:150000n,gasPrice:await clients.reactive.pub.getGasPrice()});state.configureTransaction=tx;save();}
 const confirmed=await clients.reactive.pub.waitForTransactionReceipt({hash:tx,timeout:180000});if(confirmed.status!=='success')throw Error('Recipient configuration failed');
}else if(current.toLowerCase()!==receipt.toLowerCase())throw Error('Existing reactor recipient mismatch');
const callbackGas=1800000n;
if(await clients.reactive.pub.readContract({address:reactor,abi:artifacts.InvoiceReactor.abi,functionName:'callbackGas'})!==callbackGas){
 const {pub,wallet}=clients.reactive;
 let tx=state.callbackGasTransaction;
 if(!tx){
  const call={address:reactor,abi:artifacts.InvoiceReactor.abi,functionName:'setCallbackGas',args:[callbackGas],account:account.address};
  const estimate=await pub.estimateContractGas(call);
  tx=await wallet.writeContract({...call,account,gas:estimate+(estimate+4n)/5n,gasPrice:await pub.getGasPrice()});state.callbackGasTransaction=tx;save();
 }
 const confirmed=await pub.waitForTransactionReceipt({hash:tx,timeout:180000});if(confirmed.status!=='success')throw Error('Callback gas configuration failed');
}
if(await clients.reactive.pub.readContract({address:reactor,abi:artifacts.InvoiceReactor.abi,functionName:'callbackGas'})!==callbackGas)throw Error('Callback gas configuration mismatch');
for(const[name,address,contract,field,expected]of[
 ['reactive',reactor,'InvoiceReactor','originBook',origin],
 ['reactive',reactor,'InvoiceReactor','recipient',receipt],
 ['destination',receipt,'ReceiptBook','originBook',origin],
 ['destination',receipt,'ReceiptBook','reactor',reactor],
 ['destination',receipt,'ReceiptBook','serviceProvider',proxy]
]){const got=await clients[name].pub.readContract({address,abi:artifacts[contract].abi,functionName:field});if(got.toLowerCase()!==expected.toLowerCase())throw Error(field+' does not match deployment');}
fs.mkdirSync('public',{recursive:true});fs.writeFileSync('public/deployments.json',JSON.stringify({origin:state.origin,reactive:state.reactive,destination:state.destination,configurationTransaction:state.configureTransaction??null,callbackGas:Number(callbackGas),callbackGasTransaction:state.callbackGasTransaction??null},null,2)+'\n');
console.log('Three testnet deployments verified. Public manifest saved. Live delivery still needs a paid invoice and destination receipt.');
