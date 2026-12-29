(function(root){
'use strict';
const COLS=9, ROWS=6;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const clone=x=>JSON.parse(JSON.stringify(x));
const nid=(c,r)=>r*COLS+c;

function geometry(){
 const nodes=[], edges=[];
 for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){
   nodes.push({id:nid(c,r),c,r,x:65+c*108+((r%2)?5:-4)+Math.sin(r*2+c)*3,y:65+r*96+Math.cos(c*1.3+r)*5});
 }
 function add(a,b){
   const A=nodes[a],B=nodes[b];
   const bridge=A.r===B.r && Math.min(A.c,B.c)===4;
   const km=Math.hypot(A.x-B.x,A.y-B.y)/310;
   edges.push({id:'e'+edges.length,a,b,km:Math.round(km*1000)/1000,bridge,name:bridge?['North bridge','Park bridge','Central bridge','Market bridge','South bridge','Harbor bridge'][A.r]:((A.r===B.r?'East–west ':'North–south ')+(A.r===B.r?(A.r+1)+' / '+(Math.min(A.c,B.c)+1):(A.c+1)+' / '+(Math.min(A.r,B.r)+1)))});
 }
 for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){
   if(c<COLS-1)add(nid(c,r),nid(c+1,r));
   if(r<ROWS-1)add(nid(c,r),nid(c,r+1));
 }
 return {nodes,edges};
}
const GEO=geometry();

const PRESETS={
 moderate:{name:'Warm summer day',offset: -3,humidity:0,hour:14},
 heatwave:{name:'Peak heatwave',offset:1,humidity:5,hour:15},
 outage:{name:'Heatwave + outage',offset:3,humidity:10,hour:15},
 severe:{name:'Record heat',offset:6,humidity:12,hour:15}
};

function defaults(){
 const d=[
 ['North Heights','北岭',1,0,2600,.28,.30,.3],
 ['Cedar Park','雪松园',3,1,2200,.22,.65,-.6],
 ['West End','西城',0,2,3100,.32,.18,1.2],
 ['Old Town','老城',2,2,4200,.38,.12,2.0],
 ['Riverside','河滨',4,3,2900,.25,.48,.1],
 ['Mill District','工坊区',1,4,3500,.35,.16,1.7],
 ['South Gardens','南园',3,5,2100,.30,.60,-.5],
 ['East Market','东市',5,1,3900,.36,.15,1.9],
 ['Maple Hill','枫山',7,0,2400,.20,.55,-.4],
 ['Station Quarter','车站区',6,3,4600,.29,.20,1.5],
 ['Foundry','铸造区',8,3,3300,.33,.10,2.2],
 ['Harbor','港湾',6,5,2800,.24,.40,.4]
 ];
 return {
 version:1,name:'Westbridge synthetic district',
 settings:{hour:15,offset:1,humidity:5,policy:'equity',generalLimit:30,vulnerableLimit:18,budget:6000,shuttle:false},
 preset:'heatwave',
 districts:d.map((x,i)=>({id:'d'+i,name:x[0],zh:x[1],node:nid(x[2],x[3]),population:x[4],vulnerable:x[5],shade:x[6],island:x[7]})),
 centers:[
 {id:'c0',name:'Cedar Library',zh:'雪松图书馆',node:nid(2,0),capacity:150,open:true,backup:true,accessible:true,kind:'permanent'},
 {id:'c1',name:'West Community Hall',zh:'西部社区礼堂',node:nid(0,3),capacity:130,open:true,backup:false,accessible:true,kind:'permanent'},
 {id:'c2',name:'Central Civic Center',zh:'中央市民中心',node:nid(4,1),capacity:170,open:true,backup:true,accessible:false,kind:'permanent'},
 {id:'c3',name:'East Recreation Center',zh:'东部文体中心',node:nid(7,2),capacity:160,open:true,backup:false,accessible:true,kind:'permanent'},
 {id:'c4',name:'Harbor School',zh:'港湾学校',node:nid(5,4),capacity:120,open:true,backup:true,accessible:true,kind:'permanent'}
 ],
 candidates:[
 {id:'p0',name:'Old Town cooling tent',zh:'老城降温帐篷',node:nid(3,2),capacity:100,cost:2500,accessible:true},
 {id:'p1',name:'Mill Street clinic annex',zh:'工坊街医疗附楼',node:nid(1,5),capacity:90,cost:3000,accessible:true},
 {id:'p2',name:'Foundry cooling tent',zh:'铸造区降温帐篷',node:nid(8,4),capacity:110,cost:2800,accessible:true},
 {id:'p3',name:'Station cooling tent',zh:'车站降温帐篷',node:nid(6,2),capacity:120,cost:3500,accessible:true},
 {id:'p4',name:'North Heights church',zh:'北岭教堂',node:nid(0,0),capacity:70,cost:1500,accessible:true},
 {id:'p5',name:'East Market shelter',zh:'东市避暑点',node:nid(5,0),capacity:85,cost:2000,accessible:true}
 ],
 deployed:[],closedEdges:[]
 };
}

function heatIndex(tempC,rh){
 const t=tempC*9/5+32;
 let hi=.5*(t+61+(t-80)*1.2+(rh-40)*.094);
 if((hi+t)/2>=80){
   hi=-42.379+2.04901523*t+10.14333127*rh-.22475541*t*rh-.00683783*t*t-.05481717*rh*rh+.00122874*t*t*rh+.00085282*t*rh*rh-.00000199*t*t*rh*rh;
   if(rh<13&&t>=80&&t<=112)hi-=((13-rh)/4)*Math.sqrt((17-Math.abs(t-95))/17);
   else if(rh>85&&t>=80&&t<=87)hi+=((rh-85)/10)*((87-t)/5);
 }
 return (hi-32)*5/9;
}

function weather(s,hour=s.settings.hour){
 if(s.forecast&&s.forecast.hours&&s.forecast.hours.length){
   const h=s.forecast.hours[hour];
   return {temp:h.temp+s.settings.offset,rh:clamp(h.rh+s.settings.humidity,5,100)};
 }
 const cycle=Math.cos((hour-15)/24*Math.PI*2);
 return {temp:30+5.5*cycle+s.settings.offset,rh:clamp(52-9*cycle+s.settings.humidity,5,100)};
}

function activeCenters(s){
 const out=s.centers.filter(c=>c.open).map(c=>({...c}));
 for(const p of s.candidates)if(s.deployed.includes(p.id))out.push({...p,open:true,backup:false,kind:'temporary'});
 return out;
}

function shortest(start,closed){
 const n=GEO.nodes.length, dist=Array(n).fill(Infinity),prev=Array(n).fill(-1),done=Array(n).fill(false);
 const adj=Array.from({length:n},()=>[]);
 for(const e of GEO.edges)if(!closed.has(e.id)){adj[e.a].push([e.b,e.km]);adj[e.b].push([e.a,e.km]);}
 dist[start]=0;
 for(let k=0;k<n;k++){
   let u=-1;
   for(let i=0;i<n;i++)if(!done[i]&&(u<0||dist[i]<dist[u]))u=i;
   if(u<0||!isFinite(dist[u]))break;
   done[u]=true;
   for(const [v,w] of adj[u])if(dist[u]+w<dist[v]-1e-12){dist[v]=dist[u]+w;prev[v]=u;}
 }
 return {dist,prev,path(end){if(!isFinite(dist[end]))return [];const p=[];for(let x=end;x!==-1;x=prev[x]){p.push(x);if(x===start)break;}return p.reverse();}};
}

function demand(s,hour=s.settings.hour){
 const w=weather(s,hour);
 return s.districts.map(d=>{
   const temp=w.temp+d.island-(d.shade-.3)*2;
   const hi=heatIndex(temp,w.rh);
   const intensity=clamp((hi-26)/18,0,1.5);
   const vulnerablePopulation=Math.round(d.population*d.vulnerable);
   const generalPopulation=d.population-vulnerablePopulation;
   const vulnerable=Math.round(vulnerablePopulation*.052*intensity);
   const general=Math.round(generalPopulation*.014*intensity);
   return {id:d.id,name:d.name,zh:d.zh,node:d.node,temp,hi,vulnerable,general,total:vulnerable+general};
 });
}

class Flow{
 constructor(n){this.g=Array.from({length:n},()=>[]);}
 add(u,v,cap,cost){if(cap<=0)return null;const a={to:v,rev:this.g[v].length,cap,cost,initial:cap};const b={to:u,rev:this.g[u].length,cap:0,cost:-cost,initial:0};this.g[u].push(a);this.g[v].push(b);return a;}
 solve(S,T){
   const N=this.g.length;let flow=0,total=0;
   // Potentials convert negative initial costs into nonnegative reduced costs.
   const h=Array(N).fill(0);
   // All demand enters through S; initialize reduced costs using a virtual source.
   // Use Bellman-Ford over a virtual root connected to every node with zero cost.
   for(let it=0;it<N;it++){
     let changed=false;
     for(let u=0;u<N;u++)for(const e of this.g[u])if(e.cap>0&&h[u]+e.cost<h[e.to]-1e-9){h[e.to]=h[u]+e.cost;changed=true;}
     if(!changed)break;
   }
   for(;;){
     const dist=Array(N).fill(Infinity),pu=Array(N).fill(-1),pe=Array(N).fill(-1);
     const heap=new Heap();dist[S]=0;heap.push(0,S);
     while(heap.size){
       const [du,u]=heap.pop();if(du>dist[u]+1e-9)continue;
       for(let j=0;j<this.g[u].length;j++){
         const e=this.g[u][j];if(e.cap<=0)continue;
         let rc=e.cost+h[u]-h[e.to];if(rc<0&&rc>-1e-6)rc=0;
         const nd=du+rc;
         if(nd<dist[e.to]-1e-9){dist[e.to]=nd;pu[e.to]=u;pe[e.to]=j;heap.push(nd,e.to);}
       }
     }
     if(!isFinite(dist[T]))break;
     const actual=dist[T]-h[S]+h[T];
     if(actual>=-1e-9)break;
     // Standard update: use distance to T for nodes not needed beyond the sink.
     for(let i=0;i<N;i++)h[i]+=Math.min(dist[i],dist[T]);
     let add=Infinity;
     for(let v=T;v!==S;v=pu[v])add=Math.min(add,this.g[pu[v]][pe[v]].cap);
     for(let v=T;v!==S;v=pu[v]){const u=pu[v],e=this.g[u][pe[v]];e.cap-=add;this.g[v][e.rev].cap+=add;}
     flow+=add;total+=add*actual;
   }
   return {flow,total};
 }
}
class Heap{
 constructor(){this.a=[];}
 get size(){return this.a.length;}
 push(k,v){const a=this.a;a.push([k,v]);let i=a.length-1;while(i>0){const p=(i-1)>>1;if(a[p][0]<=k)break;[a[p],a[i]]=[a[i],a[p]];i=p;}}
 pop(){const a=this.a,top=a[0],last=a.pop();if(a.length){a[0]=last;let i=0;for(;;){let l=i*2+1,r=l+1,m=i;if(l<a.length&&a[l][0]<a[m][0])m=l;if(r<a.length&&a[r][0]<a[m][0])m=r;if(m===i)break;[a[m],a[i]]=[a[i],a[m]];i=m;}}return top;}
}

function prepare(s,hour=s.settings.hour,centers=activeCenters(s)){
 const closed=new Set(s.closedEdges);
 const districts=demand(s,hour);
 const routes=districts.map(d=>shortest(d.node,closed));
 const groups=[];
 districts.forEach((d,i)=>{
   for(const type of ['vulnerable','general']){
     const options=[];
     centers.forEach((c,j)=>{
       const km=routes[i].dist[c.node];
       if(!isFinite(km))return;
       if(type==='vulnerable'&&!c.accessible)return;
       const speed=type==='vulnerable'?3.2:4.8;
       let minutes=km/speed*60;
       const limit=type==='vulnerable'?s.settings.vulnerableLimit:s.settings.generalLimit;
       let shuttle=false;
       if(minutes>limit&&type==='vulnerable'&&s.settings.shuttle&&km<=2.5){minutes=5+km/15*60;shuttle=true;}
       if(minutes>limit&&!shuttle)return;
       options.push({center:j,km,minutes,shuttle});
     });
     options.sort((a,b)=>a.minutes-b.minutes||a.center-b.center);
     groups.push({district:i,type,demand:d[type],options});
   }
 });
 return {districts,centers,groups,routes,hour};
}

function summarize(p,assignments){
 const centers=p.centers.map(c=>({...c,used:0}));
 const districts=p.districts.map(d=>({...d,served:0,vulnerableServed:0,generalServed:0,unmet:0}));
 let served=0,vulnerableServed=0,personMinutes=0,shuttled=0;
 for(const a of assignments){
   centers[a.center].used+=a.count;
   const d=districts[a.district];d.served+=a.count;
   if(a.type==='vulnerable'){d.vulnerableServed+=a.count;vulnerableServed+=a.count;}else d.generalServed+=a.count;
   served+=a.count;personMinutes+=a.count*a.minutes;if(a.shuttle)shuttled+=a.count;
 }
 districts.forEach(d=>d.unmet=d.total-d.served);
 const total=districts.reduce((x,d)=>x+d.total,0);
 const vulnerable=districts.reduce((x,d)=>x+d.vulnerable,0);
 const vulnerableUnmet=vulnerable-vulnerableServed;
 const fair=districts.filter(d=>d.vulnerable>0);
 return {hour:p.hour,assignments,centers,districts,served,total,unmet:total-served,vulnerable,vulnerableServed,vulnerableUnmet,
 coverage:total?served/total:1,vulnerableCoverage:vulnerable?vulnerableServed/vulnerable:1,
 averageMinutes:served?personMinutes/served:0,shuttled,
 capacity:centers.reduce((x,c)=>x+c.capacity,0),
 personMinutes,
 worstCoverage:fair.length?Math.min(...fair.map(d=>d.vulnerableServed/d.vulnerable)):1};
}

function optimizePrepared(p,policy='equity'){
 const G=p.groups.length,C=p.centers.length,S=0,T=1+G+C;
 const f=new Flow(T+1),links=[];
 // Large service rewards dominate travel costs. Vulnerable-first policy gives
 // vulnerable service priority; coverage policy maximizes people served first.
 p.groups.forEach((g,i)=>{
   f.add(S,1+i,g.demand,0);
   for(const o of g.options){
     const reward=policy==='coverage'?(g.type==='vulnerable'?102000:100000):(g.type==='vulnerable'?300000:100000);
     // Quadratic travel burden discourages very long trips for vulnerable residents.
     const travel=Math.round((o.minutes*10+(g.type==='vulnerable'?o.minutes*o.minutes*.35:0)+(o.shuttle?80:0)));
     const e=f.add(1+i,1+G+o.center,g.demand,-reward+travel);
     if(e)links.push({e,g,o});
   }
 });
 p.centers.forEach((c,j)=>f.add(1+G+j,T,c.capacity,0));
 f.solve(S,T);
 const assignments=[];
 for(const {e,g,o} of links){const count=e.initial-e.cap;if(count>0)assignments.push({district:g.district,center:o.center,type:g.type,count,km:o.km,minutes:o.minutes,shuttle:o.shuttle});}
 return summarize(p,assignments);
}

function greedyPrepared(p){
 const remain=p.centers.map(c=>c.capacity),assignments=[];
 for(const g of p.groups){
   let left=g.demand;
   for(const o of g.options){
     const count=Math.min(left,remain[o.center]);
     if(count>0){assignments.push({district:g.district,center:o.center,type:g.type,count,km:o.km,minutes:o.minutes,shuttle:o.shuttle});remain[o.center]-=count;left-=count;}
     if(!left)break;
   }
 }
 return summarize(p,assignments);
}

function run(s,hour=s.settings.hour){
 const start=(typeof performance!=='undefined'?performance.now():Date.now());
 const p=prepare(s,hour);
 const optimized=optimizePrepared(p,s.settings.policy);
 const baseline=greedyPrepared(p);
 const end=(typeof performance!=='undefined'?performance.now():Date.now());
 return {optimized,baseline,routes:p.routes,runtime:end-start};
}

function score(r){return r.vulnerableServed*1000000+r.served*10000-r.personMinutes*.01;}
function scoreFor(r,policy){
 if(policy==='coverage')return r.served*100000+r.vulnerableServed*100-r.personMinutes*.01;
 return score(r);
}

// Bundle deployment is recommended for the selected hour.
function recommend(s){
 const budget=s.settings.budget;
 const n=s.candidates.length;
 let feasible=[];
 for(let mask=0;mask<(1<<n);mask++){
   let cost=0;const ids=[];
   for(let i=0;i<n;i++)if(mask&(1<<i)){cost+=s.candidates[i].cost;ids.push(s.candidates[i].id);}
   if(cost<=budget)feasible.push({ids,cost});
 }
 // Evaluate every affordable bundle if small; otherwise use deterministic greedy search.
 function evaluate(ids){
   const q={...s,deployed:ids};
   return optimizePrepared(prepare(q,s.settings.hour),s.settings.policy);
 }
 let best=null,evaluated=0,method='exact';
 if(feasible.length<=64){
   for(const b of feasible){const r=evaluate(b.ids);evaluated++;const sc=scoreFor(r,s.settings.policy);
     if(!best||sc>best.score+1e-7||(Math.abs(sc-best.score)<1e-7&&b.cost<best.cost))best={...b,result:r,score:sc};
   }
 }else{
   method='greedy';
   best={ids:[],cost:0,result:evaluate([]),score:0};evaluated++;
   best.score=scoreFor(best.result,s.settings.policy);
   for(;;){
     let next=null;
     for(const c of s.candidates){
       if(best.ids.includes(c.id)||best.cost+c.cost>budget)continue;
       const ids=[...best.ids,c.id],r=evaluate(ids);evaluated++;
       const sc=scoreFor(r,s.settings.policy);
       if(sc>best.score+1e-7&&(!next||sc>next.score))next={ids,cost:best.cost+c.cost,result:r,score:sc};
     }
     if(!next)break;best=next;
   }
 }
 return best?{...best,evaluated,method}:null;
}

function applyPreset(name,base){
 const s=base?clone(base):defaults();
 const p=PRESETS[name];if(!p)throw new Error('Unknown preset');
 s.preset=name;delete s.forecast;
 s.settings.offset=p.offset;s.settings.humidity=p.humidity;s.settings.hour=p.hour;
 s.closedEdges=[];
 s.centers.forEach(c=>c.open=name==='outage'?c.backup:true);
 if(name==='outage')s.closedEdges=GEO.edges.filter(e=>e.bridge&&[2,3,4].includes(GEO.nodes[e.a].r)).map(e=>e.id);
 return s;
}

function validate(input){
 const fail=m=>{throw new Error(m);};
 if(!input||typeof input!=='object'||Array.isArray(input))fail('Scenario must be a JSON object.');
 if(input.version!==1)fail('Unsupported scenario version. Expected version 1.');
 const base=defaults();
 const num=(v,a,b,label,integer=false)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<a||v>b||(integer&&!Number.isInteger(v)))fail(label+' must be '+(integer?'an integer':'a number')+' between '+a+' and '+b+'.');return v;};
 const str=(v,label)=>{if(typeof v!=='string'||!v.trim()||v.length>100)fail(label+' must be non-empty text of at most 100 characters.');return v.trim();};
 const bool=(v,label)=>{if(typeof v!=='boolean')fail(label+' must be true or false.');return v;};
 const list=(key)=>{if(!Array.isArray(input[key])||input[key].length!==base[key].length)fail(key+' must contain '+base[key].length+' records matching the exported template.');return base[key].map(b=>{const x=input[key].find(y=>y&&y.id===b.id);if(!x)fail('Missing '+key+' id '+b.id);return [b,x];});};
 const s=clone(base);
 s.name=str(input.name,'Scenario name');
 const st=input.settings;if(!st||typeof st!=='object')fail('Missing settings.');
 s.settings={
 hour:num(st.hour,0,23,'Hour',true),offset:num(st.offset,-8,10,'Temperature adjustment'),
 humidity:num(st.humidity,-20,30,'Humidity adjustment'),
 policy:st.policy,generalLimit:num(st.generalLimit,5,60,'General walking limit',true),
 vulnerableLimit:num(st.vulnerableLimit,5,45,'Vulnerable walking limit',true),
 budget:num(st.budget,0,20000,'Budget',true),shuttle:bool(st.shuttle,'Shuttle')
 };
 if(!['equity','coverage'].includes(st.policy))fail('Policy must be equity or coverage.');
 s.districts=list('districts').map(([b,x])=>({...b,name:str(x.name,'District name'),zh:x.name===b.name?b.zh:str(x.name,'District name'),node:num(x.node,0,GEO.nodes.length-1,'District node',true),population:num(x.population,0,10000,'Population',true),vulnerable:num(x.vulnerable,0,1,'Vulnerable share'),shade:num(x.shade,0,1,'Shade'),island:num(x.island,-5,8,'Urban heat island')}));
 s.centers=list('centers').map(([b,x])=>({...b,name:str(x.name,'Center name'),zh:x.name===b.name?b.zh:str(x.name,'Center name'),node:num(x.node,0,GEO.nodes.length-1,'Center node',true),capacity:num(x.capacity,0,2000,'Capacity',true),open:bool(x.open,'Center open'),backup:bool(x.backup,'Backup power'),accessible:bool(x.accessible,'Accessible')}));
 s.candidates=list('candidates').map(([b,x])=>({...b,name:str(x.name,'Candidate name'),zh:x.name===b.name?b.zh:str(x.name,'Candidate name'),node:num(x.node,0,GEO.nodes.length-1,'Candidate node',true),capacity:num(x.capacity,0,2000,'Capacity',true),cost:num(x.cost,0,20000,'Cost',true),accessible:bool(x.accessible,'Accessible')}));
 if(!Array.isArray(input.deployed)||input.deployed.some(id=>!s.candidates.some(c=>c.id===id)))fail('Invalid deployed sites.');
 s.deployed=[...new Set(input.deployed)];
 if(!Array.isArray(input.closedEdges)||input.closedEdges.some(id=>!GEO.edges.some(e=>e.id===id)))fail('Invalid closed streets.');
 s.closedEdges=[...new Set(input.closedEdges)];
 s.preset=typeof input.preset==='string'&&(PRESETS[input.preset]||input.preset==='forecast')?input.preset:'heatwave';
 if(input.forecast!=null){
   const f=input.forecast;
   if(!f||!Array.isArray(f.hours)||f.hours.length!==24)fail('Forecast must contain 24 hours.');
   s.forecast={location:str(f.location,'Forecast location'),date:str(f.date,'Forecast date'),
   hours:f.hours.map(h=>({temp:num(h&&h.temp,-80,80,'Forecast temperature'),rh:num(h&&h.rh,0,100,'Forecast humidity')}))};
 }
 return s;
}

function csv(rows){
 return rows.map(row=>row.map(v=>{let x=String(v??'');if(/^[=+@\-\t\r]/.test(x)&&typeof v!=='number')x="'"+x;return '"'+x.replace(/"/g,'""')+'"';}).join(',')).join('\r\n');
}

const api={GEO,PRESETS,defaults,heatIndex,weather,activeCenters,shortest,demand,prepare,optimizePrepared,greedyPrepared,run,recommend,applyPreset,validate,csv,clone,clamp};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ShadeLine=api;
})(typeof globalThis!=='undefined'?globalThis:this);
