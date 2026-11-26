import fs from 'node:fs';
import path from 'node:path';
import solc from 'solc';
export function compile() {
 const sources={};
 function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())walk(p);else if(p.endsWith('.sol'))sources[p.replaceAll('\\','/')]={content:fs.readFileSync(p,'utf8')};}}
 walk('contracts');
 const output=JSON.parse(solc.compile(JSON.stringify({language:'Solidity',sources,settings:{optimizer:{enabled:true,runs:200},evmVersion:'shanghai',outputSelection:{'*':{'*':['abi','evm.bytecode.object','evm.deployedBytecode.object']}}}})));
 for(const e of output.errors??[])if(e.severity==='error')throw new Error(e.formattedMessage);
 const artifacts={};for(const contracts of Object.values(output.contracts))for(const [name,c]of Object.entries(contracts))artifacts[name]={abi:c.abi,bytecode:'0x'+c.evm.bytecode.object,runtime:'0x'+c.evm.deployedBytecode.object};
 fs.mkdirSync('artifacts',{recursive:true});fs.writeFileSync('artifacts/contracts.json',JSON.stringify(artifacts,null,2));
 fs.mkdirSync('lib',{recursive:true});fs.writeFileSync('lib/abis.json',JSON.stringify(Object.fromEntries(['InvoiceBook','InvoiceReactor','ReceiptBook'].map(n=>[n,artifacts[n].abi])),null,2)+'\n');
 return artifacts;
}
if(process.argv[1]?.endsWith('compile.mjs')){const a=compile();console.log('Compiled '+Object.keys(a).length+' contracts with Solidity '+solc.version());}
