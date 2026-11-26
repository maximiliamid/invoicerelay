import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
for(const args of [['scripts/compile.mjs'],['--test',...fs.readdirSync('test').filter(n=>n.endsWith('.test.mjs')).map(n=>'test/'+n)]]){if(args.length===1&&args[0]==='--test')throw Error('No tests');const r=spawnSync(process.execPath,args,{stdio:'inherit'});if(r.status!==0)process.exit(r.status??1);}
