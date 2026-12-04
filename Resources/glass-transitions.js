/* Routing is immediate; work-platform CSS owns the animations. */
const GlassTransitions=(()=>{
 function create({render,active}){
  function go(target){try{if(target!==active())render(target);return Promise.resolve();}catch(error){return Promise.reject(error);}}
  return {go,finish(){},cancel(){},get busy(){return false;}};
 }
 return {create};
})();
if(typeof module!=='undefined')module.exports=GlassTransitions;
