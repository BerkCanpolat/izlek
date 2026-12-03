import { File } from 'expo-file-system';
import { Zip, ZipPassThrough, strToU8 } from 'fflate';

export type ZipSource={name:string;source:File|string};
const chunkSize=128*1024;

export async function writeZip(file:File,sources:readonly ZipSource[]){
  file.create();
  try {
    const handle=await file.open();
    let pending:Promise<void>=Promise.resolve();
    let failure:Error|null=null;
    const zip=new Zip((error,bytes)=>{
      if(error){failure=error;return;}
      if(bytes.length)pending=pending.then(()=>handle.writeBytes(bytes));
    });
    try {
      for(const {name,source} of sources){
        const entry=new ZipPassThrough(name);
        zip.add(entry);
        if(typeof source==='string'){
          entry.push(strToU8(source),true);
          await pending;
          continue;
        }
        if(!source.exists)throw new Error('Pakete eklenecek dosya bulunamadı: '+name);
        const input=await source.open();
        try {
          let left=source.size;
          while(left>0){
            const bytes=await input.readBytes(Math.min(chunkSize,left));
            if(!bytes.length)throw new Error('Dosya beklenenden kısa: '+name);
            entry.push(bytes,false);
            left-=bytes.length;
            await pending;
          }
          entry.push(new Uint8Array(0),true);
          await pending;
        } finally {await input.close();}
      }
      zip.end();
      await pending;
      if(failure)throw failure;
    } finally {await handle.close();}
  } catch(error) {
    if(file.exists)file.delete();
    throw error;
  }
}
