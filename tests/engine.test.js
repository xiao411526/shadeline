const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../engine.js');

function invariants(s,r){
 const o=r.optimized;
 assert.equal(o.served+o.unmet,o.total);
 assert.ok(o.served<=o.capacity);
 for(const c of o.centers)assert.ok(c.used<=c.capacity);
 for(const d of o.districts){assert.ok(d.vulnerableServed<=d.vulnerable);assert.ok(d.generalServed<=d.general);assert.ok(d.unmet>=0);}
 for(const a of o.assignments){
  const c=o.centers[a.center];
  assert.ok(c.open);
  if(a.type==='vulnerable')assert.ok(c.accessible);
  const p=r.routes[a.district].path(c.node);
  assert.equal(p[0],s.districts[a.district].node);
  for(let i=1;i<p.length;i++){
   const e=E.GEO.edges.find(e=>(e.a===p[i-1]&&e.b===p[i])||(e.b===p[i-1]&&e.a===p[i]));
   assert.ok(e&&!s.closedEdges.includes(e.id));
  }
  if(!a.shuttle)assert.ok(a.minutes<=(a.type==='vulnerable'?s.settings.vulnerableLimit:s.settings.generalLimit)+1e-8);
 }
}
test('heat index follows NOAA reference values',()=>{
 // NOAA heat index chart: 90 F / 70% RH = 106 F; 100 F / 40% = 109 F.
 assert.ok(Math.abs((E.heatIndex((90-32)*5/9,70)*9/5+32)-106)<1.2);
 assert.ok(Math.abs((E.heatIndex((100-32)*5/9,40)*9/5+32)-109)<1.2);
 assert.ok(E.heatIndex(20,50)<25);
});
test('all presets and hours satisfy capacity, accessibility and routing constraints',()=>{
 for(const preset of Object.keys(E.PRESETS))for(const policy of ['equity','coverage'])for(const shuttle of [false,true]){
  const s=E.applyPreset(preset);s.settings.policy=policy;s.settings.shuttle=shuttle;
  for(const h of [0,8,12,15,18,23]){s.settings.hour=h;invariants(s,E.run(s));}
 }
});
test('outages and full street closure reduce available options safely',()=>{
 const s=E.defaults();s.centers.forEach(c=>c.open=false);
 assert.equal(E.run(s).optimized.served,0);
 const q=E.defaults();q.closedEdges=E.GEO.edges.map(e=>e.id);
 const r=E.run(q);
 for(const a of r.optimized.assignments)assert.equal(q.districts[a.district].node,r.optimized.centers[a.center].node);
});
test('optimizer matches exhaustive small allocation objective',()=>{
 const s=E.defaults();
 const p=E.prepare(s);
 p.districts=p.districts.slice(0,2).map(d=>({...d,vulnerable:1,general:1,total:2}));
 p.groups=p.groups.slice(0,4).map(g=>({...g,demand:1}));
 p.centers=p.centers.slice(0,2).map(c=>({...c,capacity:1}));
 p.groups.forEach(g=>g.options=g.options.filter(o=>o.center<2));
 for(const policy of ['equity','coverage']){
  const value=a=>a.reduce((sum,x)=>{
   const reward=policy==='coverage'?(x.type==='vulnerable'?102000:100000):(x.type==='vulnerable'?300000:100000);
   const travel=Math.round(x.minutes*10+(x.type==='vulnerable'?x.minutes*x.minutes*.35:0)+(x.shuttle?80:0));
   return sum+reward-travel;
  },0);
  let best=0;
  function visit(i,used,a){
   if(i===p.groups.length){best=Math.max(best,value(a));return;}
   visit(i+1,used,a);
   const g=p.groups[i];
   for(const o of g.options)if(!used.has(o.center)){used.add(o.center);visit(i+1,[...used].length?new Set(used):used,[...a,{type:g.type,...o}]);used.delete(o.center);}
  }
  visit(0,new Set(),[]);
  assert.equal(value(E.optimizePrepared(p,policy).assignments),best);
 }
});
test('recommendation enumerates affordable combinations and improves default plan',()=>{
 const s=E.defaults(),r=E.recommend(s);
 assert.equal(r.method,'exact');assert.ok(r.ids.length>0);assert.ok(r.cost<=s.settings.budget);
 assert.ok(r.result.served>E.run(s).optimized.served);
 s.settings.budget=0;
 const z=E.recommend(s);assert.deepEqual(z.ids,[]);
 s.candidates[0].cost=0;
 assert.ok(E.recommend(s).cost===0);
});
test('validation round trips and rejects malformed imports',()=>{
 const s=E.defaults();assert.deepEqual(E.validate(E.clone(s)),s);
 for(const mutate of [q=>q.districts[0].population=-1,q=>q.centers[0].node=999,q=>q.settings.policy='unknown',q=>q.closedEdges=['missing'],q=>q.districts.pop()]){
  const q=E.clone(s);mutate(q);assert.throws(()=>E.validate(q));
 }
});
test('CSV export neutralizes spreadsheet formulas and quotes text',()=>{
 const out=E.csv([['=SUM(A1)','a"b',-3]]);
 assert.equal(out,'"\'=SUM(A1)","a""b","-3"');
});
