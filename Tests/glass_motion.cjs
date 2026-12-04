const assert=require('node:assert/strict'),M=require('../Resources/glass-transitions.js');
const vm=require('node:vm'),fs=require('node:fs');
const properties=new Map();
const context={window:{matchMedia:()=>({matches:false})},document:{documentElement:{dataset:{},style:{setProperty:(k,v)=>properties.set(k,v)}}}};
vm.createContext(context);
vm.runInContext(fs.readFileSync(require.resolve('../Resources/motion.js'),'utf8').split('const motionSettings=')[0]+';globalThis.motion=Motion;',context);
for(const effect of ['reference','slide','fade']){
 const clocks=[];
 for(const speed of ['normal','slow','fast']){context.motion.apply({effect,speed});assert.equal(context.motion.get().effect,'reference');clocks.push([180,280,500,800].map(n=>context.motion.durationFor(n)));}
 assert.deepEqual(clocks[1],clocks[0].map(n=>n*2));assert.deepEqual(clocks[2],clocks[0].map(n=>n*.5));
}
context.motion.apply({effect:'none',speed:'slow'});assert.equal(context.motion.get().effect,'none');context.motion.show({classList:{remove(){throw Error('Disabled motion ran')}}});
let scrollOptions;context.motion.scrollIntoView({scrollIntoView:o=>scrollOptions=o});assert.equal(scrollOptions.behavior,'instant','No invented smooth scroll');
// Every keyframe is the exact read-only reference, with no later replacement.
const reference=fs.readFileSync(require.resolve('../../sources/work-platform-v1.7.html'),'utf8');
const shipping=fs.readFileSync(require.resolve('../Resources/workspace.html'),'utf8');
for(const match of reference.matchAll(/@keyframes\s+[\w-]+\s*\{/g)){
 let end=match.index+match[0].length,depth=1;while(depth){if(reference[end]==='{')depth++;else if(reference[end]==='}')depth--;end++;}
 const keyframe=reference.slice(match.index,end);assert(shipping.includes(keyframe),'Reference keyframe changed: '+match[0]);assert.equal(shipping.split(match[0]).length,2,'Reference keyframe overridden: '+match[0]);
}
assert(!shipping.includes('node.animate('),'Custom Motion.show animation remains');
(async()=>{
 let active='today';const renders=[];
 const nav=M.create({active:()=>active,render:next=>{active=next;renders.push(next)},host:{animate(){throw Error('Must use reference CSS, not custom WAAPI')}},startViewTransition(){throw Error('Must not snapshot the document')}});
 for(const route of ['tasks','staff','fot','settings','cands']){const done=nav.go(route);assert.equal(active,route,'Single click must commit immediately');assert.equal(nav.busy,false);await done;}
 await nav.go('cands');assert.equal(renders.length,5,'Same section rendered again');nav.cancel();nav.finish();assert.equal(active,'cands');
 console.log('PASS: work-platform reference preference, legacy effect migration, retained off choice, 2x slow/0.5x fast clocks, instant routing without replacement animations or snapshots; no animation-controlled click delays');
})().catch(error=>{console.error(error);process.exitCode=1});
