/* The permanent snapshot contains metadata and SHA-256 indexes, never script/photo bodies. */
const ScriptRelayModel=(()=>{
 const encoder=new TextEncoder(),memo=new WeakMap();
 const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
 function hash(text){const bytes=encoder.encode(text),size=Math.ceil((bytes.length+9)/64)*64,buffer=new Uint8Array(size);buffer.set(bytes);buffer[bytes.length]=128;const view=new DataView(buffer.buffer);view.setUint32(size-8,Math.floor(bytes.length/0x20000000));view.setUint32(size-4,(bytes.length*8)>>>0);const h=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19],w=new Uint32Array(64),ro=(x,n)=>(x>>>n)|(x<<(32-n));
  for(let offset=0;offset<size;offset+=64){for(let i=0;i<16;i++)w[i]=view.getUint32(offset+i*4);for(let i=16;i<64;i++){const a=w[i-15],b=w[i-2];w[i]=(w[i-16]+(ro(a,7)^ro(a,18)^(a>>>3))+w[i-7]+(ro(b,17)^ro(b,19)^(b>>>10)))>>>0;}let [a,b,c,d,e,f,g,j]=h;for(let i=0;i<64;i++){const t1=(j+(ro(e,6)^ro(e,11)^ro(e,25))+((e&f)^(~e&g))+K[i]+w[i])>>>0,t2=((ro(a,2)^ro(a,13)^ro(a,22))+((a&b)^(a&c)^(b&c)))>>>0;j=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;}[a,b,c,d,e,f,g,j].forEach((value,i)=>h[i]=(h[i]+value)>>>0);}
  return h.map(x=>x.toString(16).padStart(8,'0')).join('');
 }
 function fingerprint(record,key){const value=String(record[key]||'');let cache=memo.get(record);if(!cache){cache={};memo.set(record,cache);}if(cache[key]?.value===value)return cache[key].hash;const digest=hash(value);cache[key]={value,hash:digest};return digest;}
 const enabled=data=>data?.cfg?.desktopScriptRelay===1;
 function project(data,force=false){if(!force&&!enabled(data))return JSON.parse(JSON.stringify(data));const out={...data};out.desktopSchemaVersion=3;out.cfg={...(data.cfg||{})};out.cfg.desktopScriptRelay=1;
  out.scripts=(data.scripts||[]).map(record=>{const row={...record,desktopRelayStub:true,desktopTextHash:record.desktopRelayStub?record.desktopTextHash:fingerprint(record,'text'),text:''};return row;});
  out.media=(data.media||[]).map(record=>({...record,desktopRelayStub:true,desktopPayloadHash:record.desktopRelayStub?record.desktopPayloadHash:fingerprint(record,'data'),data:''}));return JSON.parse(JSON.stringify(out));
 }
 function descriptors(index){const result=new Map(),add=(hash,bytes,kind,name)=>{if(!/^[a-f0-9]{64}$/.test(hash||''))throw Error('Повреждён индекс скриптов.');const existing=result.get(hash);if(existing&&existing.bytes!==bytes&&bytes!==undefined&&existing.bytes!==undefined)throw Error('Не совпадает размер вложения.');result.set(hash,{hash,bytes:bytes??existing?.bytes,kind,name});};
  for(const row of index.scripts||[])add(row.desktopTextHash,undefined,'text',row.title||'Скрипт');
  for(const row of index.media||[]){add(row.desktopPayloadHash,undefined,'preview',row.name||'Фото');if(row.file)add(row.file.sha256,row.file.bytes,'file',row.file.name);}
  return [...result.values()];
 }
 function payloads(data){const result=new Map();for(const row of data.scripts||[])if(!row.desktopRelayStub){const text=String(row.text||'');result.set(fingerprint(row,'text'),{hash:fingerprint(row,'text'),text,kind:'text',name:row.title||'Скрипт'});}for(const row of data.media||[])if(!row.desktopRelayStub&&row.data){result.set(fingerprint(row,'data'),{hash:fingerprint(row,'data'),text:row.data,kind:'preview',name:row.name||'Фото'});}return [...result.values()];}
 function hydrate(index,values){const out=JSON.parse(JSON.stringify(index));for(const row of out.scripts||[]){const text=values[row.desktopTextHash];if(typeof text!=='string'||hash(text)!==row.desktopTextHash)throw Error('Ожидаем текст скрипта со второго Mac.');row.text=text;delete row.desktopRelayStub;delete row.desktopTextHash;}
  for(const row of out.media||[]){const data=values[row.desktopPayloadHash];if(typeof data!=='string'||hash(data)!==row.desktopPayloadHash||!/^data:image\/(jpeg|png|webp|gif|svg\+xml);base64,/.test(data))throw Error('Ожидаем фото со второго Mac.');row.data=data;delete row.desktopRelayStub;delete row.desktopPayloadHash;}return out;
 }
 return {hash,enabled,project,descriptors,payloads,hydrate};
})();
if(typeof module!=='undefined')module.exports=ScriptRelayModel;
