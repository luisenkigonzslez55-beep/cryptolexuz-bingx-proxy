'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
// For a single worker on a provisioned persistent filesystem, never Render's ephemeral disk.
function fileStore(directory) {
  if(!path.isAbsolute(directory))throw Error('Configure an absolute persistent data directory');
  const file=path.join(directory,'demo-account.json'),temp=path.join(directory,'demo-account.new');
  const lock=path.join(directory,'demo-account.lock');
  async function transact(fn){
    await fs.mkdir(directory,{recursive:true,mode:0o700});
    const guard=await fs.open(lock,'wx',0o600);
    try{
      let state=null;
      try{state=JSON.parse(await fs.readFile(file,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
      const next=await fn(state);
      if(next===undefined)return state;
      const target=await fs.open(temp,'w',0o600);
      try{await target.writeFile(JSON.stringify(next)+'\n');await target.sync();}finally{await target.close();}
      await fs.rename(temp,file);
      const dir=await fs.open(directory,'r');try{await dir.sync();}finally{await dir.close();}
      return next;
    }finally{await guard.close();await fs.unlink(lock);}
  }
  return {transact};
}
module.exports={fileStore};
