let foods=[];
const previewMode=new URLSearchParams(location.search).get('preview');
const isPreview=CalFuelPreview.isPreview(previewMode);
let state=CalFuelPreview.createState(JSON.parse(localStorage.getItem('calfuel-state')||'{}'),previewMode);
state.goals={calories:2200,protein:160,carbs:240,fat:70,...(state.goals||{})};state.log||=[];state.planFoods=Object.assign({},state.planFoods||{});state.targetMode||='calories';
const $=id=>document.getElementById(id),keys=['calories','protein','carbs','fat'],safe=v=>Number(v)||0,persist=()=>CalFuelPreview.save(localStorage,state,previewMode);
function setupPreview() {
  $('menuPreview').hidden=!isPreview;
  document.querySelectorAll('[data-preview-mode]').forEach(link=>{
    const mode=link.dataset.previewMode,url=new URL(location.href);
    if(mode==='real')url.searchParams.delete('preview');else url.searchParams.set('preview',mode);
    link.href=url.href;
    if(mode===(isPreview?previewMode:'real'))link.setAttribute('aria-current','page');
  });
  if(!isPreview)return;
  $('menuPreview').classList.add('is-preview');
  $('previewTitle').textContent=(previewMode==='weekday'?'Weekday':'Weekend')+' preview — sample data';
  $('previewNotice').textContent='Try the planner, percentages, and portion entries below. These are fictional menus, not Berkeley offerings. Nothing here changes your real menu, targets, or food log. Preview changes reset when you switch modes or reload. Choose Real menu to return.';
  $('dailyTotalLabel').textContent='PREVIEW TOTAL · NOT YOUR FOOD LOG';
  document.querySelector('footer').textContent='Preview only: fictional dishes and estimated nutrition for testing the interface. These are not published Berkeley menus. Return to Real menu for your saved snapshot and food log.';
}
let meals=[];
const macroCalories=g=>safe(g.protein)*4+safe(g.carbs)*4+safe(g.fat)*9;
function recommendedGoals(calories,protein){const fat=Math.round(calories*.275/9),carbs=Math.max(0,Math.round((calories-protein*4-fat*9)/4));return{calories,protein,carbs,fat}}
const logDay=at=>{const d=new Date(at);d.setHours(d.getHours()-5);return d.toLocaleDateString('en-CA')};
function syncTrackingDay() {
  const day=logDay(Date.now());
  if(state.logDay===day)return;
  CalFuelHistory.rollover(state,day);persist();renderDashboard();
}
function resetDailyLog(){CalFuelHistory.rollover(state,logDay(Date.now()));persist();const now=new Date(),next=new Date(now);next.setHours(5,0,0,0);if(next<=now)next.setDate(next.getDate()+1);setTimeout(()=>{resetDailyLog();renderDashboard();$('manualStatus').textContent=''},next-now)}
const category=f=>{const n=f.name.toLowerCase();if(/cookie|cake|dessert|soft serve|ice cream|pudding|brownie|pie/.test(n))return'dessert';if(/avocado|nut|almond|peanut|cashew|seed|olive|guacamole|tahini|oil|butter/.test(n))return'fat';if(/chicken|beef|salmon|turkey|tuna|tofu|bean|lentil|dal|egg|yogurt|brisket|tempeh/.test(n))return'protein';if(/rice|pasta|noodle|potato|bread|waffle|bagel|roll|oatmeal|fries|samosa|cereal/.test(n))return'carb';return'vegetable'};
const grams=f=>Number.isFinite(f.servingGrams)&&f.servingGrams>0?f.servingGrams:isPreview?({protein:120,carb:160,fat:45,vegetable:100,dessert:85}[category(f)]||120):null;
const totals=()=>CalFuelPortions.total(state.log,foods);
let selectedHistoryDay=null;
const historyNumber=value=>Number.isFinite(Number(value))?Number(Number(value).toFixed(1)):'—';
const historyDate=value=>new Date(value+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
function renderWeeklyHistory() {
  const week=CalFuelHistory.week(state,state.logDay,foods),day=selectedHistoryDay||state.logDay;
  $('weeklyTitle').textContent=isPreview?'Preview week':'Your past 7 days';
  $('weeklyRange').textContent=historyDate(week.days[0].day)+' – '+historyDate(state.logDay)+' · includes today';
  $('weeklyCalories').textContent=historyNumber(week.total.calories);
  $('weeklyAverage').textContent=historyNumber(week.averageCalories);
  $('weeklyDaysLogged').textContent=week.daysLogged+' / 7';
  $('weeklyNotice').textContent=isPreview
    ? 'Sample entries only. Nothing here changes your real history. Days run from 5 AM to 5 AM on this device.'
    : 'Includes dining hall and café portions, plus manual foods saved on this device. Days run from 5 AM to 5 AM. Only recorded foods count; days without entries count as 0 in the average.';
  const max=Math.max(1,...week.days.map(row=>row.total.calories));
  $('weeklyDays').innerHTML=week.days.map(row=>{
    const date=new Date(row.day+'T12:00:00'),today=row.day===state.logDay;
    const count=row.entries.length+' '+(row.entries.length===1?'entry':'entries');
    return '<li><a href="#historyTitle" data-history-day="'+row.day+'"'+(row.day===day?' aria-current="true"':'')+' aria-label="View food history for '+escapeHtml(historyDate(row.day))+': '+historyNumber(row.total.calories)+' calories, '+count+'">'+
      '<span class="weekly-day-name">'+(today?'Today':escapeHtml(date.toLocaleDateString(undefined,{weekday:'short'})))+'</span>'+
      '<span class="weekly-day-date">'+escapeHtml(date.toLocaleDateString(undefined,{month:'short',day:'numeric'}))+'</span>'+
      '<span class="weekly-bar" aria-hidden="true"><span style="height:'+Math.round(row.total.calories/max*100)+'%"></span></span>'+
      '<strong>'+historyNumber(row.total.calories)+'<small> calories</small></strong><span class="weekly-day-count">'+(row.entries.length?count:'No entries')+'</span></a></li>';
  }).join('');
  document.querySelectorAll('[data-history-day]').forEach(link=>link.onclick=()=>{
    selectedHistoryDay=link.dataset.historyDay===state.logDay?null:link.dataset.historyDay;
    $('historyStatus').textContent='';renderFoodHistory();
  });
  return week;
}
function historyRecord(entry) {
  const saved=typeof entry==='string'?{id:entry}:entry;
  const food=foods.find(f=>f.id===saved.id);
  const hallNames={'cafe-3':'Café 3','clark-kerr':'Clark Kerr','crossroads':'Crossroads','foothill':'Foothill',
    'golden-bear-cafe':'The Golden Bear Café','gateway-cafe':'Gateway Café','local-x-design':'Local x Design',
    'qualcomm-cafe':'Qualcomm Café','eateries-student-union':'The Eateries at Student Union'};
  return {...saved,name:saved.name||food?.name||'Previously recorded food',
    diningHall:saved.diningHall||hallNames[saved.hallId]||food?.diningHall||'Dining hall',
    nutrition:saved.nutrition||food};
}
function renderFoodHistory() {
  const week=CalFuelHistory.week(state,state.logDay,foods);
  const days=[...new Set([...CalFuelHistory.days(state),...week.days.map(row=>row.day)])].sort().reverse();
  if(selectedHistoryDay&&!days.includes(selectedHistoryDay))selectedHistoryDay=null;
  const day=selectedHistoryDay||state.logDay;
  const dateLabel=historyDate;
  renderWeeklyHistory();
  $('historyTitle').textContent=isPreview?'Preview food history':'Food history';
  $('historyNotice').textContent=isPreview?'Sample entries only. Preview history resets on reload and never changes your real records.':'Dining hall and café portions, plus manual foods, saved on this device. Daily totals reset at 5 AM; past days stay here. New menu entries use nutrition published by Berkeley. Older entries keep their saved estimates.';
  $('historyDay').innerHTML=days.map(value=>'<option value="'+escapeHtml(value)+'">'+(value===state.logDay?'Today · ':'')+escapeHtml(dateLabel(value))+'</option>').join('');
  $('historyDay').value=day;
  const entries=CalFuelHistory.entries(state,day),total=CalFuelPortions.total(entries,foods);
  $('historySummary').textContent=entries.length+' '+(entries.length===1?'entry':'entries')+' · '+historyNumber(total.calories)+' calories · Protein '+historyNumber(total.protein)+'g · Carbs '+historyNumber(total.carbs)+'g · Fat '+historyNumber(total.fat)+'g';
  $('foodHistory').innerHTML=entries.length?'<ul class="history-list">'+entries.map((entry,index)=>{
    const record=historyRecord(entry),n=record.nutrition,manual=record.source==='manual';
    const portion=Number(record.weightGrams)>0?(record.portionUnit==='oz'&&record.portionAmount>0?Number(record.portionAmount)+' oz (≈ '+historyNumber(record.weightGrams)+' g)':historyNumber(record.weightGrams)+' g'):Number(record.servings)>0?historyNumber(record.servings)+' × '+escapeHtml(record.servingSize||'published serving'):'Weight not recorded';
    const time=record.at?new Date(record.at).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'Time not recorded';
    const source=manual?'Manual food':record.diningHall;
    const metrics=[['Calories','calories',''],['Protein','protein',' g'],['Carbs','carbs',' g'],['Fat','fat',' g']].map(([label,key,unit])=>'<div><dt>'+label+'</dt><dd>'+(n?historyNumber(n[key])+unit:'—')+'</dd></div>').join('');
    return '<li class="history-record"><div class="history-food"><span class="history-source">'+escapeHtml(source)+'</span><h3>'+escapeHtml(record.name)+'</h3><p class="muted">'+escapeHtml(time)+(manual?' · Entered nutrition':record.nutritionSource==='berkeley'?' · Berkeley published nutrition':' · Previously estimated nutrition')+'</p></div><dl class="history-nutrition"><div class="history-portion"><dt>Portion eaten</dt><dd>'+portion+'</dd></div>'+metrics+'</dl><button type="button" class="history-remove" data-remove-entry="'+index+'" aria-label="Remove '+escapeHtml(record.name)+' from history">Remove</button></li>';
  }).reverse().join('')+'</ul>':'<p class="history-empty">No food recorded for this day. Record a portion from the dining hall menu or enter a food manually above.</p>';
  document.querySelectorAll('[data-remove-entry]').forEach(button=>button.onclick=()=>{
    const removed=CalFuelHistory.remove(state,day,Number(button.dataset.removeEntry));
    if(removed===undefined)return;
    persist();renderDashboard();
    $('historyStatus').textContent='Removed '+historyRecord(removed).name+' from '+(day===state.logDay?'today’s totals':dateLabel(day))+'.';
  });
}
function setupFoodHistory() {
  $('historyDay').onchange=()=>{
    selectedHistoryDay=$('historyDay').value===state.logDay?null:$('historyDay').value;
    $('historyStatus').textContent='';renderFoodHistory();
  };
  window.addEventListener('focus',syncTrackingDay);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncTrackingDay();});
}
function setupManualEntry() {
  const form=$('manualFoodForm');
  const values=()=>Object.fromEntries(['name','calories','protein','carbs','fat','weightGrams'].map(k=>[k,form.elements.namedItem(k).value]));
  const preview=()=>{
    try {
      const input=values(),n=CalFuelManual.nutrition(input);
      $('manualPreview').textContent=Number(n.calories.toFixed(1))+' calories · Protein '+n.protein+'g · Carbs '+n.carbs+'g · Fat '+n.fat+'g'+(input.calories.trim()===''?' (calories calculated from macros)':' (calories entered from label)');
    } catch(error){$('manualPreview').textContent=error.message;}
  };
  form.oninput=preview;
  form.onsubmit=event=>{
    event.preventDefault();
    if(!form.reportValidity())return;
    try {
      const entry=CalFuelManual.add(state,values(),logDay(Date.now()));
      selectedHistoryDay=null;$('historyStatus').textContent='';
      persist();renderDashboard();form.reset();preview();
      $('manualStatus').textContent='Recorded '+entry.name+' · '+Number(entry.nutrition.calories.toFixed(1))+' calories toward '+(isPreview?'preview':'today’s')+' goals. Your targets are unchanged.';
    } catch(error){$('manualStatus').textContent=error.message;}
  };
  preview();
}
function renderDashboard(){const t=totals(),g=state.goals,p=Math.min(100,Math.round(t.calories/g.calories*100));$('caloriesTotal').textContent=Math.round(t.calories);$('calorieGoalLabel').textContent=g.calories;$('calorieRing').style.background=`conic-gradient(var(--orange) ${p*3.6}deg,#e9eee6 0deg)`;$('statusLine').textContent=t.calories?`${Math.round(Math.max(g.calories-t.calories,0))} kcal left today.`:'Start building your day.';$('macroGrid').innerHTML=[['Protein','protein'],['Carbs','carbs'],['Fat','fat']].map(([l,k])=>`<div class="macro"><b>${Number(t[k].toFixed(1))}<small>g</small></b><span>${l} · ${g[k]}g goal</span></div>`) .join('');renderFoodHistory();renderInsights()}
function renderTargetForm() {
  const mode=state.targetMode;
  $('calorieGoal').disabled=mode==='macros';
  ['proteinGoal','carbGoal','fatGoal'].forEach(id=>$(id).disabled=mode==='calories');
  const {goals,error}=readTargetDraft();
  if(error){
    // Only calculated fields are rewritten. Editable values remain exactly as typed.
    if(mode==='macros')$('calorieGoal').value='';
    else ['proteinGoal','carbGoal','fatGoal'].forEach(id=>$(id).value='');
    $('macroBreakdown').textContent='Complete your targets to preview the calorie breakdown.';
    $('targetGuidance').textContent=error+' Your saved targets stay unchanged until you update them.';
    return;
  }
  if(mode==='macros')$('calorieGoal').value=goals.calories;
  else {
    $('proteinGoal').value=goals.protein;
    $('carbGoal').value=goals.carbs;
    $('fatGoal').value=goals.fat;
  }
  const total=macroCalories(goals),difference=goals.calories-total;
  $('macroBreakdown').innerHTML=`<b>How your macros become calories</b><span>Protein ${goals.protein}g × 4 = ${goals.protein*4} kcal</span><span>Carbs ${goals.carbs}g × 4 = ${goals.carbs*4} kcal</span><span>Fat ${goals.fat}g × 9 = ${goals.fat*9} kcal</span><strong>Macro total: ${total} kcal${mode==='calories'?` · Difference: ${difference>0?'+':''}${difference} kcal`:''}</strong>`;
  $('targetGuidance').textContent=mode==='calories'
    ? `Protein keeps your current target of ${goals.protein}g; change it with Start with macros. Fat uses 27.5% of calories; carbs use the calories left after protein and fat.`
    : 'Your calorie target is calculated from your macros: protein and carbs are 4 kcal/g; fat is 9 kcal/g.';
}
function readTargetDraft() {
  const read=id=>{
    const raw=String($(id).value).trim();
    return raw!==''&&Number.isFinite(Number(raw))?Number(raw):null;
  };
  if(state.targetMode==='calories'){
    const calories=read('calorieGoal');
    if(calories===null||calories<=0)return {error:'Enter a calorie goal greater than 0.'};
    return {goals:recommendedGoals(calories,state.goals.protein)};
  }
  const protein=read('proteinGoal'),carbs=read('carbGoal'),fat=read('fatGoal');
  if([protein,carbs,fat].some(value=>value===null||value<0))
    return {error:'Enter all three macro goals as 0 or greater.'};
  const calories=macroCalories({protein,carbs,fat});
  if(!Number.isFinite(calories)||calories<=0)
    return {error:'Your macro goals must add up to more than 0 calories.'};
  return {goals:{calories,protein,carbs,fat}};
}
function saveGoals() {
  state.targetMode=document.querySelector('input[name="targetMode"]:checked').value;
  const {goals,error}=readTargetDraft();
  if(error){renderTargetForm();return;}
  state.goals=goals;
  persist();renderTargetForm();renderDashboard();generatePlan();
}

let menuSnapshot;
const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hallFoods = () => foods.filter(f => f.hallId === state.hallId);
const hallName = () => menuSnapshot.diningHalls.find(h => h.id === state.hallId)?.name || 'Dining hall';
const availableAt = CalFuelSchedule.availableAt;
function setupMealSchedule() {
  const snapshotDate=menuSnapshot.items.find(f=>f.menuDate)?.menuDate || new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(menuSnapshot.refreshedAt));
  meals=CalFuelSchedule.mealsFor(hallFoods(),snapshotDate);
  const layout=meals.join('-');
  state.mealSchedules ||= {};
  const defaults=CalFuelSchedule.defaultShares(meals);
  const saved=state.mealSchedules[layout] || {};
  $('schedule').innerHTML=meals.map(meal=>`<label><input type="checkbox" data-meal="${meal}" ${saved[meal]?.enabled===false?'':'checked'}/> ${meal} <input aria-label="${meal} percentage" class="meal-share" data-share="${meal}" type="number" value="${Number.isFinite(saved[meal]?.share)?saved[meal].share:defaults[meal]}" min="0" max="100" step="5"/>%</label>`).join('');
  $('scheduleNote').textContent=meals.length?'Published meals for this location: '+meals.join(', ')+'. Only these meals are included; enabled meals must total 100%.':'No meal services are published for this location in the current snapshot. Choose another location or refresh the menu.';
  const currentFilter=$('mealFilter').value;
  $('mealFilter').innerHTML='<option value="all">All meals</option>'+meals.map(m=>`<option>${m}</option>`).join('');
  $('mealFilter').value=meals.includes(currentFilter)?currentFilter:'all';
  for(const food of hallFoods()) {
    const choice=state.planFoods[food.id];
    if(choice)state.planFoods[food.id]=CalFuelSchedule.migrateChoice(choice,food,meals);
  }
  persist();
  $('schedule').oninput=$('schedule').onchange=()=>{
    const shares=schedule();
    state.mealSchedules[layout]=Object.fromEntries(meals.map(m=>[m,{enabled:shares.enabled.includes(m),share:shares.shares[m]}]));
    persist();generatePlan();
  };
}
function renderHall() {
  $('planTitle').textContent = 'Your ' + hallName() + ' plan';
  $('menuTitle').textContent = 'Browse ' + hallName();
  const count = hallFoods().length;
  const date = new Date(menuSnapshot.refreshedAt).toLocaleDateString(undefined,{month:'short',day:'numeric'});
  const servingDate=hallFoods().find(f=>f.menuDate)?.menuDate;
  const servingLabel=servingDate?new Date(servingDate+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'}):'date unavailable';
  $('menuInfo').textContent = hallName() + ' · menu for '+servingLabel+' · ' + count + ' dishes · updated ' + date + ' · '+hallFoods().filter(CalFuelPortions.hasNutrition).length+' with Berkeley nutrition';
  $('hallStatus').textContent = count
    ? 'Menu and plan choices are limited to ' + hallName() + '. Your daily food log includes all locations.'
    : 'No menu was published for ' + hallName() + ' in this snapshot. Choose another location or refresh the menu.';
  const restaurant=menuSnapshot.diningHalls.find(h=>h.id===state.hallId)?.kind==='campus-restaurant';
  $('locationNotice').hidden=!restaurant;
  $('locationNotice').textContent=restaurant?'Nutrition is per listed food and serving. For a custom bowl, record its base, protein, sides, and sauces separately.':'';
  if(isPreview){
    $('menuInfo').textContent=`Sample ${previewMode} menu · ${count} fictional dishes · estimated nutrition`;
    $('hallStatus').textContent='Sample Café 3 menu for testing only. Your real dining hall, selections, and food log are unchanged.';
  }
}
function locationOptions(locations) {
  const groups=[['dining-commons','Dining commons'],['campus-restaurant','Campus cafés & restaurants']];
  return groups.map(([kind,label])=>{
    const list=locations.filter(location=>(location.kind||'dining-commons')===kind);
    return list.length?'<optgroup label="'+escapeHtml(label)+'">'+list.map(location=>
      '<option value="'+escapeHtml(location.id)+'">'+escapeHtml(location.name)+'</option>').join('')+'</optgroup>':'';
  }).join('');
}
function setupDiningHalls(menu) {
  menuSnapshot = menu;
  menuSnapshot.diningHalls ||= [{id:'cafe-3',name:'Café 3'}];
  foods.forEach(f => { f.hallId ||= 'cafe-3'; f.diningHall ||= 'Café 3'; f.meals ||= [f.meal]; });
  if (!menuSnapshot.diningHalls.some(h => h.id === state.hallId)) state.hallId = 'cafe-3';
  $('hallFilter').innerHTML = locationOptions(menuSnapshot.diningHalls);
  $('hallFilter').value = state.hallId;
  $('hallFilter').onchange = () => {
    state.hallId = $('hallFilter').value;
    persist();
    setupMealSchedule(); renderHall(); renderFoods(); renderSelections(); generatePlan();
  };
  setupMealSchedule(); renderHall();
}

function updateStationFilter() {
  const current=$('stationFilter').value,stations=CalFuelBrowse.stations(hallFoods(),$('mealFilter').value);
  $('stationFilter').innerHTML='<option value="all">All stations</option>'+stations.map(station=>'<option value="'+escapeHtml(station)+'">'+escapeHtml(station)+'</option>').join('');
  $('stationFilter').value=stations.includes(current)?current:'all';
}
function renderFoods() {
  updateStationFilter();
  const query=$('search').value,meal=$('mealFilter').value,station=$('stationFilter').value,filter=$('categoryFilter').value,sort=$('foodSort').value;
  const result=CalFuelBrowse.browse(hallFoods(),{query,meal,station,category:filter,categoryOf:category,sort});
  $('foodResults').textContent=result.items.length+' '+(result.items.length===1?'food':'foods')+' shown in '+hallName()+(meal==='all'?'':' · '+meal)+(station==='all'?'':' · '+station)+(query.trim()?' · Search: '+query.trim():'');
  $('clearFoodFilters').disabled=!query&&meal==='all'&&station==='all'&&filter==='all'&&sort==='station';
  const card=f=>{
    const chosen=state.planFoods[f.id]||'',known=CalFuelPortions.hasNutrition(f),weight=grams(f);
    const canPlan=known&&weight>0;
    const numbers=known?`${f.calories} calories · P ${f.protein}g · C ${f.carbs}g · F ${f.fat}g`:'Nutrition unavailable from Berkeley';
    const serving=isPreview?`Sample estimate: ${weight}g per serving`:known?`Berkeley serving: ${f.servingSize}${weight?' (≈ '+historyNumber(weight)+' g)':''}`:'Use Enter food manually if you have nutrition from a label.';
    const amountLabel=weight?'Portion eaten':'Published servings eaten';
    const portion=known?`<form class="portion-form" data-portion="${escapeHtml(f.id)}">
      <div class="portion-label-row"><label for="portion-${escapeHtml(f.id)}">${amountLabel}</label>${weight?`<select name="unit" aria-label="Weight unit for ${escapeHtml(f.name)}"><option value="g">grams</option><option value="oz">oz</option></select>`:''}</div>
      <div class="portion-input-row"><input id="portion-${escapeHtml(f.id)}" name="weight" type="number" min="0.001" step="any" inputmode="decimal" required placeholder="${weight?'e.g. 150':'e.g. 1'}" aria-label="${weight?'Grams eaten of':'Servings eaten of'} ${escapeHtml(f.name)}"/>
      <button type="submit">Record portion</button></div>
      <p class="portion-feedback" role="status" aria-live="polite">${weight?'Enter the weight you ate to scale the nutrition.':'No gram weight was published. Record a count of the serving shown above.'}</p>
    </form>`:'<p class="portion-feedback">This food is excluded from automatic plans and portion totals until published nutrition is available.</p>';
    const stationLabels=[...new Set(CalFuelBrowse.placements(f,meal).map(row=>row.station))].join(' / ');
    return `<article class="food-card" data-hall="${escapeHtml(f.hallId)}">
      <span class="station">${escapeHtml(f.diningHall)} · ${escapeHtml(f.meals.join(' / '))} · <b>${category(f)}</b></span>
      <span class="food-stations">${escapeHtml(stationLabels)}</span>
      <h3>${escapeHtml(f.name)}</h3><p class="numbers">${numbers}</p>
      <p class="muted">${escapeHtml(serving)}</p>
      <div class="food-actions"><div class="plan-picker">
        <select data-plan-meal="${escapeHtml(f.id)}" aria-label="Meal for ${escapeHtml(f.name)}" ${canPlan?'':'disabled'}>
          <option value="">${canPlan?'Add to plan…':'Gram plan unavailable'}</option>
          ${meals.map(m=>`<option value="${m}" ${chosen===m?'selected':''} ${availableAt(f,m)?'':'disabled'}>${m}${availableAt(f,m)?'':' (not offered)'}</option>`).join('')}
        </select>
      </div></div>${portion}
    </article>`;
  };
  $('foods').innerHTML=result.items.length
    ? sort==='name'?result.items.map(card).join(''):result.groups.map(group=>'<div class="menu-station-heading"><h3>'+escapeHtml(group.station)+'</h3><span>'+group.items.length+' '+(group.items.length===1?'food':'foods')+'</span></div>'+group.items.map(card).join('')).join('')
    : '<p class="menu-empty">No foods match your search and filters. Try another word, meal, or station, or choose Clear filters.</p>';
  document.querySelectorAll('[data-portion]').forEach(form=>{
    const food=foods.find(f=>f.id===form.dataset.portion),input=form.elements.weight,feedback=form.querySelector('.portion-feedback');
    const reference=grams(food),unit=form.elements.namedItem('unit');
    const unitLabel=()=>reference?(unit.value==='oz'?' oz':' g'):' servings';
    const weightInGrams=()=>CalFuelPortions.toGrams(input.value,unit.value);
    const calculate=()=>reference?CalFuelPortions.calculate(food,weightInGrams(),reference):CalFuelPortions.forServings(food,input.value);
    const preview=()=>{
      try {
        const n=calculate();
        feedback.textContent=`${input.value}${unitLabel()} ≈ ${historyNumber(n.calories)} calories · P ${historyNumber(n.protein)}g · C ${historyNumber(n.carbs)}g · F ${historyNumber(n.fat)}g`;
      } catch(error){feedback.textContent=error.message;}
    };
    input.oninput=preview;
    if(unit)unit.onchange=()=>{
      input.setAttribute('aria-label',(unit.value==='oz'?'Ounces eaten of ':'Grams eaten of ')+food.name);
      input.placeholder=unit.value==='oz'?'e.g. 5':'e.g. 150';
      if(input.value!=='')preview();
    };
    form.onsubmit=event=>{
      event.preventDefault();
      try {
        const nutrition=calculate(),amount=Number(input.value),weightGrams=reference?weightInGrams():null;
        const portionUnit=reference?unit.value:null;
        CalFuelHistory.rollover(state,logDay(Date.now()));
        state.log.push({id:food.id,name:food.name,source:'dining',hallId:food.hallId,diningHall:food.diningHall,
          weightGrams,portionAmount:reference?amount:null,portionUnit,servingGrams:reference,servingSize:food.servingSize,
          servings:reference?weightGrams/reference:amount,nutrition,nutritionSource:food.nutrition||'sample',at:Date.now()});
        selectedHistoryDay=null;$('historyStatus').textContent='';
        persist();renderDashboard();input.value='';
        feedback.textContent=`Recorded ${amount}${unitLabel()} of ${food.name} · ${historyNumber(nutrition.calories)} calories. See Food history for this portion.`;
      } catch(error){feedback.textContent=error.message;}
    };
  });
  document.querySelectorAll('[data-plan-meal]').forEach(s=>s.onchange=()=>{
    const id=s.dataset.planMeal;
    if(s.value)state.planFoods[id]=s.value;else delete state.planFoods[id];
    persist();renderSelections();invalidatePlan();
  });
}
function renderSelections(){const selected=Object.entries(state.planFoods).map(([id,meal])=>({food:hallFoods().find(f=>f.id===id),meal})).filter(x=>x.food);$('planSelections').innerHTML=selected.length?meals.map(meal=>{const list=selected.filter(x=>x.meal===meal);return list.length?`<div class="selection-meal"><p class="eyebrow">${meal.toUpperCase()}</p>${list.map(({food})=>`<div class="selected-food"><span><b>${food.name}</b><small>${category(food)} · P ${food.protein}g · C ${food.carbs}g · F ${food.fat}g</small></span><button class="remove-selection" data-remove="${food.id}">Remove</button></div>`).join('')}</div>`:''}).join(''):'<p class="muted">Choose dishes below and assign each to an available meal. Choose whether to use only your foods or fill missing categories.</p>';document.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{delete state.planFoods[b.dataset.remove];persist();renderFoods();renderSelections();invalidatePlan()})}
function schedule(){const enabled=[...document.querySelectorAll('[data-meal]:checked')].map(x=>x.dataset.meal),shares=Object.fromEntries([...document.querySelectorAll('[data-share]')].map(x=>[x.dataset.share,safe(x.value)]));return{enabled,shares,sum:enabled.reduce((a,m)=>a+shares[m],0)}}
function invalidatePlan() {
  $('plan').className='plan empty';
  $('plan').textContent='Choices updated. Create your full-day plan to recalculate portions.';
}
function setupPlanOptions() {
  $('planChoiceMode').value=state.planChoiceMode==='selected'?'selected':'fill';
  $('planChoiceMode').onchange=()=>{
    state.planChoiceMode=$('planChoiceMode').value;persist();invalidatePlan();
  };
}
function generatePlan() {
  const s=schedule();
  try {
    const result=CalFuelDayPlan.build({
      foods,hallId:state.hallId,choices:state.planFoods,enabled:s.enabled,shares:s.shares,
      goals:state.goals,mode:$('planChoiceMode').value,category,grams
    });
    const number=n=>Number(n.toFixed(1));
    const comparison=keys.map(k=>{
      const unit=k==='calories'?'calories':'g',delta=result.differences[k];
      const gap=Math.abs(delta)<0.5?'On target':number(Math.abs(delta))+' '+unit+(delta>0?' over':' under');
      return '<tr><th scope="row">'+k[0].toUpperCase()+k.slice(1)+'</th><td>'+number(result.total[k])+' '+unit+'</td><td>'+number(state.goals[k])+' '+unit+'</td><td>'+gap+'</td></tr>';
    }).join('');
    const summary='<article class="day-summary"><p class="eyebrow">FULL-DAY PLAN · '+(isPreview?'SAMPLE DATA':'BERKELEY NUTRITION')+'</p><h3>'+Math.round(result.total.calories)+' calories planned</h3><p>'+result.selectedCount+' of your choices included · '+result.autoCount+' auto-added foods</p><div class="plan-comparison"><table><caption>Planned totals compared with your daily targets</caption><thead><tr><th scope="col">Nutrient</th><th scope="col">Planned</th><th scope="col">Target</th><th scope="col">Difference</th></tr></thead><tbody>'+comparison+'</tbody></table></div><p class="muted">This plans your whole day, not just calories remaining. It does not record anything as eaten. Portions scale the published serving nutrition; actual preparation and portions may vary.</p>'+(result.warnings.length?'<ul class="plan-warnings">'+result.warnings.map(w=>'<li>'+escapeHtml(w)+'</li>').join('')+'</ul>':'')+'</article>';
    const cards=result.meals.map(m=>'<article class="meal-card"><p class="eyebrow">'+m.meal.toUpperCase()+' · '+m.share+'%</p><h3>'+Math.round(m.total.calories)+' calories</h3>'+(m.rows.length?m.rows.map(row=>'<div class="meal-item"><span><b>'+escapeHtml(row.food.name)+'</b><small>'+row.servings.toFixed(2)+' servings · '+(row.auto?'Auto-added for '+row.reasons.join(' + '):'Your choice')+'</small><small>P '+number(row.nutrition.protein)+'g · C '+number(row.nutrition.carbs)+'g · F '+number(row.nutrition.fat)+'g</small></span><span><strong>'+row.weightGrams+'g</strong><small>'+Math.round(row.nutrition.calories)+' calories</small></span></div>').join(''):'<p class="muted">No foods planned for this meal. See the notes above.</p>')+'<p class="numbers">P '+number(m.total.protein)+'g · C '+number(m.total.carbs)+'g · F '+number(m.total.fat)+'g</p></article>').join('');
    $('plan').className='plan';
    $('plan').innerHTML=summary+cards;
  } catch(error) {
    $('plan').className='plan empty';$('plan').textContent=error.message;
  }
}
let menuRequestActive=false,lastMenuCheck=0;
const menuEntryInProgress=()=>document.activeElement?.matches('input,select,textarea')||
  [...document.querySelectorAll('[data-portion] input')].some(input=>input.value!=='');
function applyMenu(menu) {
  foods=menu.items;
  setupDiningHalls(menu);
  renderDashboard();renderFoods();renderSelections();generatePlan();
}
async function refreshMenuSnapshot({manual=false}={}) {
  if(isPreview||menuRequestActive)return;
  // Avoid replacing menu forms while someone is entering a portion.
  if(!manual&&(Date.now()-lastMenuCheck<60000||menuEntryInProgress()))return;
  menuRequestActive=true;
  $('refreshMenu').disabled=true;
  $('menuRefreshStatus').textContent='Checking the published menu…';
  try {
    const result=await CalFuelMenuLoader.load({protocol:location.protocol,fallback:menuSnapshot||window.CALFUEL_MENU});
    const changed=!menuSnapshot||JSON.stringify(result.menu)!==JSON.stringify(menuSnapshot);
    if(changed&&!manual&&menuEntryInProgress()){
      $('menuRefreshStatus').textContent='A newer menu is available. Finish recording your portion, then check for menu updates.';
      return;
    }
    if(changed)applyMenu(result.menu);
    const date=new Date(result.menu.refreshedAt).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
    $('menuRefreshStatus').textContent=result.fromFallback
      ? (result.error||'Viewing a local file snapshot. Open the app through npm start to check for updates.')+' Last updated '+date+'.'
      : (changed?'Menu updated.':'You have the latest published menu.')+' Snapshot updated '+date+'.';
  } catch(error){$('menuRefreshStatus').textContent=error.message;}
  finally {
    lastMenuCheck=Date.now();menuRequestActive=false;$('refreshMenu').disabled=false;
  }
}
function setupMenuUpdates() {
  $('refreshMenu').hidden=isPreview;
  if(isPreview)return;
  $('refreshMenu').onclick=()=>refreshMenuSnapshot({manual:true});
  window.addEventListener('focus',()=>refreshMenuSnapshot());
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden)refreshMenuSnapshot();
  });
  setInterval(()=>{if(!document.hidden)refreshMenuSnapshot();},5*60*1000);
}
let archivePage=0;
function renderInsights(){
  const interval=$('insightInterval').value,metric=$('insightMetric').value;
  const result=CalFuelInsights.summarize(state,foods,interval,metric);
  const first=result.since || result.days.at(-1)?.day;
  $('insightSummary').textContent=result.count?historyDate(first)+' – '+historyDate(state.logDay)+' · '+result.count+' portions across '+result.days.length+' recorded days.':'No foods recorded in this interval.';
  const rank=$('foodRanking');rank.replaceChildren();
  for(const item of result.ranking.slice(0,10)){
    const li=document.createElement('li'),amount=document.createElement('strong');
    amount.textContent=historyNumber(item[metric])+(metric==='grams'?' g':metric==='calories'?' calories':item.count===1?' time':' times');
    const row=document.createElement('div'),name=document.createElement('span');
    row.className='ranking-row';name.textContent=item.name;
    row.append(name,amount);li.append(row);rank.append(li);
  }
  const missing=metric==='grams'?result.missingWeight:metric==='calories'?result.missingCalories:0;
  $('metricNote').textContent=result.count?'Top '+Math.min(10,result.ranking.length)+' foods. Matching names are grouped across locations.'+
    (missing?' '+missing+' portions omitted because '+(metric==='grams'?'weight':'calories')+' was unavailable.':''):'';
  const size=7;
  archivePage=Math.max(0,Math.min(archivePage,Math.ceil(result.days.length/size)-1));
  const list=$('archiveDays');list.replaceChildren();
  for(const row of result.days.slice(archivePage*size,(archivePage+1)*size)){
    const link=document.createElement('a'),summary=document.createElement('span');
    link.href='#historyTitle';link.textContent=historyDate(row.day)+' · '+row.count+(row.count===1?' portion':' portions');
    summary.textContent=row.names.join(', ');link.append(summary);
    link.onclick=()=>{selectedHistoryDay=row.day===state.logDay?null:row.day;renderFoodHistory();};
    list.append(link);
  }
  $('archiveNewer').hidden=archivePage===0;
  $('archiveOlder').hidden=(archivePage+1)*size>=result.days.length;
}
function setupInsights(){
  $('insightInterval').onchange=()=>{archivePage=0;renderInsights();};
  $('insightMetric').onchange=renderInsights;
  $('archiveOlder').onclick=()=>{archivePage++;renderInsights();};
  $('archiveNewer').onclick=()=>{archivePage--;renderInsights();};
}
function showRequestedView(){
  const target=document.getElementById(location.hash.slice(1));
  const history=target===$('history') || (target && $('historyView').contains(target));
  $('trackerView').hidden=Boolean(history);
  $('historyView').hidden=!history;
  const active=history?$('history'):$('tracker');
  const inactive=history?$('tracker'):$('history');
  active.setAttribute('aria-current','page');
  inactive.removeAttribute('aria-current');
  // The browser may have tried to jump while the destination was hidden.
  if(target)target.scrollIntoView({block:'start'});
}
async function init() {
  showRequestedView();window.addEventListener('hashchange',showRequestedView);
  setupInsights();setupPreview();setupPlanOptions();setupFoodHistory();setupManualEntry();resetDailyLog();renderDashboard();
  $('calorieGoal').value=state.goals.calories;$('proteinGoal').value=state.goals.protein;
  $('carbGoal').value=state.goals.carbs;$('fatGoal').value=state.goals.fat;
  document.querySelector(`input[name="targetMode"][value="${state.targetMode}"]`).checked=true;
  document.querySelectorAll('#calorieGoal,#proteinGoal,#carbGoal,#fatGoal').forEach(input=>input.oninput=renderTargetForm);
  $('saveGoals').onclick=saveGoals;$('generatePlan').onclick=generatePlan;
  $('search').oninput=renderFoods;
  ['mealFilter','stationFilter','categoryFilter','foodSort'].forEach(id=>$(id).onchange=renderFoods);
  $('clearFoodFilters').onclick=()=>{
    $('search').value='';['mealFilter','stationFilter','categoryFilter'].forEach(id=>$(id).value='all');
    $('foodSort').value='station';renderFoods();$('search').focus();
  };
  renderTargetForm();setupMenuUpdates();
  if(isPreview)applyMenu(CalFuelPreview.createMenu(previewMode));
  else await refreshMenuSnapshot({manual:true});
}
init().catch(e=>$('menuInfo').textContent=`Could not load the menu: ${e.message}`);
