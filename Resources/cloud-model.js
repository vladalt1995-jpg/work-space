/* Three-way merge: missing values mean deletions, never an empty string/null. */
const CloudModel = (() => {
  const relay=typeof ScriptRelayModel!=='undefined'?ScriptRelayModel:typeof require==='function'?require('./script-relay-model.js'):null;
  const missing=Symbol('missing'), own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  function same(a,b){
    if(a===b)return true;
    if(a===missing||b===missing||typeof a!==typeof b||a===null||b===null)return false;
    if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>same(x,b[i]));
    if(object(a)&&object(b)){const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>own(b,k)&&same(a[k],b[k]));}
    return false;
  }
  const clone=x=>x===missing?missing:JSON.parse(JSON.stringify(x));
  const records=x=>Array.isArray(x)&&x.every(v=>object(v)&&typeof v.id==='string'&&v.id)&&new Set(x.map(v=>v.id)).size===x.length;
  const at=(o,k)=>own(o,k)?o[k]:missing;
  function merge(base,local,remote,choices={}){
    const conflicts=[];
    function walk(b,l,r,path){
      if(same(l,r))return clone(l);
      if(same(b,l))return clone(r);
      if(same(b,r))return clone(l);
      if(object(l)&&object(r)&&(object(b)||b===missing)){
        const result=Object.create(null),before=b===missing?{}:b;
        for(const key of new Set([...Object.keys(before),...Object.keys(l),...Object.keys(r)])){
          const v=walk(at(before,key),at(l,key),at(r,key),[...path,key]);if(v!==missing)result[key]=v;
        }return result;
      }
      if(records(l)&&records(r)&&(records(b)||b===missing)){
        const before=b===missing?[]:b, bm=new Map(before.map(x=>[x.id,x])),lm=new Map(l.map(x=>[x.id,x])),rm=new Map(r.map(x=>[x.id,x]));
        const result=[];
        for(const id of new Set([...l.map(x=>x.id),...r.map(x=>x.id),...before.map(x=>x.id)])){
          const v=walk(bm.has(id)?bm.get(id):missing,lm.has(id)?lm.get(id):missing,rm.has(id)?rm.get(id):missing,[...path,'@'+id]);if(v!==missing)result.push(v);
        }return result;
      }
      const key=JSON.stringify(path),chosen=choices[key];
      if(chosen==='local')return clone(l);if(chosen==='remote')return clone(r);
      conflicts.push({key,path,local:l===missing?{deleted:true}:{value:clone(l)},remote:r===missing?{deleted:true}:{value:clone(r)}});
      return clone(l);
    }
    const data=walk(base,local,remote,[]);
    return {data,conflicts};
  }
  function shared(data){const out=relay?.enabled(data)?relay.project(data):clone(data);if(out.cfg){delete out.cfg.desktopAppearance;delete out.cfg.desktopCompact;}return out;}
  function withLocal(data,local){const out=clone(data);out.cfg=out.cfg||{};for(const key of ['desktopAppearance','desktopCompact'])if(own(local.cfg||{},key))out.cfg[key]=clone(local.cfg[key]);return out;}
  function diffCount(a,b){
    if(!a)return 0;let count=0;
    for(const key of new Set([...Object.keys(a),...Object.keys(b)])){
      if(same(a[key],b[key]))continue;
      if(Array.isArray(a[key])&&Array.isArray(b[key])&&[...a[key],...b[key]].every(x=>x&&typeof x.id==='string')){
        const left=new Map(a[key].map(x=>[x.id,x])),right=new Map(b[key].map(x=>[x.id,x]));for(const id of new Set([...left.keys(),...right.keys()]))if(!same(left.get(id),right.get(id)))count++;
      }else count++;
    }return count;
  }
  return {same,merge,shared,withLocal,diffCount};
})();
if(typeof module!=='undefined')module.exports=CloudModel;
