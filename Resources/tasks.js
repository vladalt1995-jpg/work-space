/* Pure task queries: local calendar boundaries, no persistence or network access. */
const TaskModel = (() => {
  const due = task => task.when ? new Date(task.when).getTime() : NaN;
  const boundaries = now => {
    const start = new Date(now); start.setHours(0,0,0,0);
    const end = new Date(start); end.setDate(end.getDate()+1);
    return [start.getTime(),end.getTime()];
  };
  const matches = (task, filter, now = new Date()) => {
    const time=due(task),[start,end]=boundaries(now);
    switch(filter){
      case 'active': return !task.done && !task.suspended;
      case 'overdue': return !task.done && !task.suspended && !task.blocked && time < +now;
      case 'today': return !task.done && !task.suspended && !task.blocked && time >= start && time < end;
      case 'upcoming': return !task.done && !task.suspended && !task.blocked && time >= end;
      case 'undated': return !task.done && !task.suspended && !Number.isFinite(time);
      case 'done': return !!task.done;
      default: return true;
    }
  };
  function query(tasks,candidates,{filter='active',q='',project='',page=0,size=50,now=new Date(),staff=[]}={}){
    const people=new Map([...candidates,...staff].map(c=>[c.id,c]));
    const needle=q.trim().toLocaleLowerCase('ru');
    const counts=Object.fromEntries(['all','active','overdue','today','upcoming','undated','done'].map(key=>[key,0]));
    const relevant=tasks.filter(t=>{
      const c=people.get(t.staffId||t.candId);
      return (!project || c?.project===project) && (!needle || [t.title,c?.name,c?.project].join(' ').toLocaleLowerCase('ru').includes(needle));
    });
    const [start,end]=boundaries(now),stamp=+now;
    const prepared=[];
    for(const task of relevant){
      const time=due(task),done=!!task.done,active=!task.done&&!task.suspended,valid=Number.isFinite(time);
      const flags={all:true,active,overdue:active&&!task.blocked&&time<stamp,today:active&&!task.blocked&&time>=start&&time<end,upcoming:active&&!task.blocked&&time>=end,undated:active&&!valid,done};
      for(const key of Object.keys(counts))if(flags[key])counts[key]++;
      if(flags[filter]??true)prepared.push({task,time:valid?time:Infinity,completed:Date.parse(task.completedAt)||0});
    }
    prepared.sort((a,b)=>{
      if(!!a.task.done!==!!b.task.done)return a.task.done?1:-1;
      if(a.task.done&&a.completed!==b.completed)return b.completed-a.completed;
      if(a.time!==b.time)return a.time<b.time?-1:1;
      return String(a.task.createdAt||'').localeCompare(String(b.task.createdAt||''))||String(a.task.id).localeCompare(String(b.task.id));
    });
    const ordered=prepared.map(x=>x.task);
    const pages=Math.max(1,Math.ceil(ordered.length/size)),current=Math.min(Math.max(0,page),pages-1);
    return {counts,total:ordered.length,page:current,pages,rows:ordered.slice(current*size,(current+1)*size)};
  }
  function tomorrow(task,now=new Date()){
    const old=new Date(task.when),next=new Date(now);next.setDate(next.getDate()+1);
    next.setHours(Number.isFinite(old.getTime())?old.getHours():9,Number.isFinite(old.getTime())?old.getMinutes():0,0,0);
    const pad=x=>String(x).padStart(2,'0');
    return next.getFullYear()+'-'+pad(next.getMonth()+1)+'-'+pad(next.getDate())+'T'+pad(next.getHours())+':'+pad(next.getMinutes());
  }
  return {due,matches,query,tomorrow};
})();
