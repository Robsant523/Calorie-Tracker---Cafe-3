import test from 'node:test';
import assert from 'node:assert/strict';
import insights from '../history-insights.js';
const {startDate,summarize}=insights;
const portion=(name,calories,weightGrams)=>({name,id:name,weightGrams,nutrition:{calories}});
test('rolling intervals include today and clamp across leap years and unequal months',()=>{
  assert.equal(startDate('2024-03-31','1m'),'2024-03-01');
  assert.equal(startDate('2024-04-29','2m'),'2024-03-01');
  assert.equal(startDate('2026-01-02','3m'),'2025-10-03');
  assert.equal(startDate('2026-01-02','7d'),'2025-12-27');
  assert.equal(startDate('2026-01-02','all'),null);
});
test('rank repeat foods by frequency, consumed mass or energy and preserve missing measures',()=>{
  const state={logDay:'2026-12-12',log:[portion('Rice',50,70),portion('Apple',200,300)],
    history:{'2026-12-08':[portion('rice',50,70),portion('Oil',300,null)],'2020-01-01':['old-food']}};
  const get=(metric,interval='7d')=>summarize(state,[],interval,metric);
  assert.equal(get('count').ranking[0].name,'Rice');
  assert.equal(get('grams').ranking[0].name,'Apple');
  assert.equal(get('calories').ranking[0].name,'Oil');
  assert.equal(get('count').missingWeight,1);assert.equal(get('count').count,4);
  assert.equal(get('count','all').days.at(-1).day,'2020-01-01');
  assert.equal(get('count','all').missingCalories,1);
  assert.ok(!get('grams').ranking.some(r=>r.name==='Oil'));
  assert.equal(summarize({logDay:state.logDay,log:[]},[]).ranking.length,0);
});
