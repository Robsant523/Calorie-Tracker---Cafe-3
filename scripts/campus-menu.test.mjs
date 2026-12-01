import {test} from 'node:test';
import assert from 'node:assert/strict';
import {LOCATIONS,HALLS,parseMenu} from './parse-menu.mjs';

const recipe=(source,name='Brown Rice',id='10',menu='50')=>'<li class="recip vegan-option" data-location="'+Buffer.from('/code/menus/'+source+'_20261130.xml').toString('base64')+'" data-id="'+id+'" data-menuid="'+menu+'"><span>'+name+'</span></li>';
const station=(name,content)=>'<div class="cat-name"><span>'+name+'</span><ul class="recipe-name">'+content+'</ul></div>';
const service=(name,content)=>'<li class="preiod-name Fall - '+name+'"><span>Fall - '+name+'</span><div class="recipes-main-wrap">'+content+'</div></li>';
const location=(name,content)=>'<li class="location-name '+name+' 20261130"><div class="location-title"><span class="cafe-title">'+name+'</span></div><ul class="meal-period">'+content+'</ul></li>';

test('supported campus restaurant catalog preserves dining hall IDs and includes only real menu locations',()=>{
  assert.equal(HALLS,LOCATIONS);
  assert.deepEqual(LOCATIONS.slice(0,4).map(row=>row.id),['cafe-3','clark-kerr','crossroads','foothill']);
  assert.deepEqual(LOCATIONS.filter(row=>row.kind==='campus-restaurant').map(row=>[row.id,row.name,row.sourceKey]),[
    ['eateries-student-union','The Eateries at Student Union','Eateries_at_the_Student_Union'],
    ['golden-bear-cafe','The Golden Bear Café','Golden_Bear_Cafe'],
    ['local-x-design','Local x Design','Local_x_Design'],
    ['qualcomm-cafe','Qualcomm Café','Qualcomm_Cafe'],
    ['gateway-cafe','Gateway Café','Gateway_Cafe']
  ]);
  const parsed=parseMenu('');
  assert.equal(parsed.schemaVersion,3);
  assert.equal(parsed.diningHalls.length,9);
  assert.ok(parsed.diningHalls.every(row=>row.itemCount===0&&row.kind));
  assert.deepEqual(parsed.items,[]);
});

test('Golden Bear and Gateway keep their exact source references, stations, and distinct recipe IDs',()=>{
  const html=location('Cafe 3',service('Breakfast',station('Center Plate',recipe('Cafe_3'))))+
    location('Golden Bear Cafe',service('Breakfast (ends at 10:30)',station('Breakfast',recipe('Golden_Bear_Cafe'))))+
    location('Gateway Cafe',service('Lunch',station('Bowl - Base',recipe('Gateway_Cafe'))));
  const {items,diningHalls}=parseMenu(html);
  assert.deepEqual(items.map(row=>row.id),['brown-rice','golden-bear-cafe--brown-rice','gateway-cafe--brown-rice']);
  assert.deepEqual(items.map(row=>row.meals),[['Breakfast'],['Breakfast'],['Lunch']]);
  assert.deepEqual(items.map(row=>row.station),['Center Plate','Breakfast','Bowl - Base']);
  assert.deepEqual(items.map(row=>row.diningHall),['Café 3','The Golden Bear Café','Gateway Café']);
  assert.equal(Buffer.from(items[1].sourceRefs[0].location,'base64').toString(),'/code/menus/Golden_Bear_Cafe_20261130.xml');
  assert.deepEqual(items[2].sourceRefs[0],{
    location:Buffer.from('/code/menus/Gateway_Cafe_20261130.xml').toString('base64'),recipeId:'10',menuId:'50',meal:'Lunch'
  });
  assert.ok(items.every(row=>row.calories===null&&row.nutrition==='unavailable'));
  assert.equal(diningHalls.find(row=>row.id==='golden-bear-cafe').itemCount,1);
});

test('all five campus restaurants parse published food and do not invent unoffered meals',()=>{
  const restaurants=LOCATIONS.filter(row=>row.kind==='campus-restaurant');
  const html=restaurants.map(row=>location(row.sourceKey.replaceAll('_',' '),service('Lunch',station('Main Entrees',recipe(row.sourceKey,'Lentil Bowl'))))).join('');
  const {items}=parseMenu(html);
  assert.equal(items.length,5);
  assert.equal(new Set(items.map(row=>row.id)).size,5);
  assert.deepEqual(items.map(row=>row.hallId),restaurants.map(row=>row.id));
  assert.ok(items.every(row=>row.meal==='Lunch'&&row.meals.length===1&&row.stationAssignments[0].meal==='Lunch'));
});

test('known campus containers reject mismatched sources, unknown names, and location-name substrings',()=>{
  const html=location('Golden Bear Cafe',service('Lunch',recipe('Gateway_Cafe')))+
    location('Gateway Cafe',service('Lunch',recipe('Golden_Bear_Cafe')))+
    location('Other Golden Bear Cafe',service('Lunch',recipe('Golden_Bear_Cafe')))+
    location('Not Cafe 3',service('Lunch',recipe('Cafe_3')))+
    location('Unknown Campus Cafe',service('Lunch',recipe('Unknown_Campus_Cafe')))+
    recipe('Gateway_Cafe');
  assert.deepEqual(parseMenu(html).items,[]);
});

test('market location descriptions are not imported as foods or assigned fictional meal services',()=>{
  const html=['Bear_Market','Cub_Market','Den'].map(source=>location(source.replaceAll('_',' '),service('All Day',station('Market',recipe(source,'LOCATIONDESCRIPTION'))))).join('');
  const parsed=parseMenu(html);
  assert.deepEqual(parsed.items,[]);
  assert.ok(parsed.diningHalls.every(row=>!['Bear Market','Cub Market','The Den'].includes(row.name)));
  assert.deepEqual(parseMenu(location('Gateway Cafe',service('All Day',recipe('Gateway_Cafe')))).items,[]);
});

test('repeated restaurant offerings merge only exact sources and retain every published station placement',()=>{
  const item=recipe('Gateway_Cafe','Scrambled Eggs');
  const html=location('Gateway Cafe',service('Breakfast',station('Add Ons',item))+
    service('Lunch',station('Bowl - Protein',item)))+
    location('Golden Bear Cafe',service('Breakfast',station('Breakfast',recipe('Golden_Bear_Cafe','Scrambled Eggs'))));
  const {items}=parseMenu(html);
  assert.equal(items.length,2);
  assert.deepEqual(items[0].meals,['Breakfast','Lunch']);
  assert.deepEqual(items[0].stationAssignments.map(({meal,station})=>({meal,station})),[
    {meal:'Breakfast',station:'Add Ons'},{meal:'Lunch',station:'Bowl - Protein'}
  ]);
  assert.deepEqual(items[1].meals,['Breakfast']);
  assert.notEqual(items[0].id,items[1].id);
});
