(function(root){
  const dateKey=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  function startDate(end,interval){
    if(interval==='all')return null;
    const d=new Date(end+'T12:00:00');
    if(interval==='7d'||interval==='14d'){
      d.setDate(d.getDate()-(parseInt(interval,10)-1));
    } else {
      if(!['1m','2m','3m','6m','12m'].includes(interval))throw Error('Unknown history interval.');
      const day=d.getDate();
      d.setDate(1);d.setMonth(d.getMonth()-parseInt(interval,10));
      const last=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();
      d.setDate(Math.min(day,last)+1);
    }
    return dateKey(d);
  }
  function summarize(state,foods,interval='all',metric='count'){
    const since=startDate(state.logDay,interval);
    const menu=new Map(foods.map(food=>[food.id,food]));
    const ranks=new Map(), days=[], archive={...state.history,[state.logDay]:state.log||[]};
    let count=0,missingWeight=0,missingCalories=0;
    for(const day of Object.keys(archive).sort().reverse()){
      if(day>state.logDay || (since && day<since) || !archive[day].length)continue;
      const names=new Set();
      for(const record of archive[day]){
        const saved=typeof record==='string'?{id:record}:record,food=menu.get(saved.id);
        const name=String(saved.name || food?.name || saved.id || 'Previously recorded food').trim();
        names.add(name);
        const key=name.normalize('NFKC').toLocaleLowerCase().replace(/\s+/g,' ');
        const item=ranks.get(key) || {name,count:0,grams:0,calories:0,weighted:0,withCalories:0};
        const calories=saved.nutrition?.calories ?? food?.calories;
        if(Number.isFinite(Number(calories)) && calories!=null){item.calories+=Number(calories);item.withCalories++;}
        else missingCalories++;
        if(saved.weightGrams>0){item.grams+=Number(saved.weightGrams);item.weighted++;}
        else missingWeight++;
        item.count++;count++;ranks.set(key,item);
      }
      days.push({day,count:archive[day].length,names:[...names]});
    }
    const ranking=[...ranks.values()].filter(item=>metric==='grams'?item.weighted:metric==='calories'?item.withCalories:true)
      .sort((a,b)=>b[metric]-a[metric] || b.count-a.count || a.name.localeCompare(b.name));
    return {days,ranking,count,missingWeight,missingCalories,since};
  }
  const api={summarize,startDate};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.CalFuelInsights=api;
})(globalThis);
