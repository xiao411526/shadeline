(() => {
'use strict';
const E=window.ShadeLine,$=id=>document.getElementById(id);
const KEY='shadeline-scenario-v1';
let s=E.defaults(),tab='allocations',selected=3,mapMode='heat',routeMode='selected',history=[],rec=null,result,daily=[],playTimer=null,toastTimer=null;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Math.round(n).toLocaleString('en-US');
const pct=n=>Math.round(n*100)+'%';
const money=n=>'$'+fmt(n);
const time=h=>String(h).padStart(2,'0')+':00';
const signed=n=>(n>0?'+':'')+n;
try{const saved=localStorage.getItem(KEY);if(saved)s=E.validate(JSON.parse(saved));}catch(e){console.warn('Saved scenario could not be restored.',e);}

function toast(msg,error=false){const t=$('toast');t.textContent=msg;t.className='show'+(error?' error':'');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.className='',3500);}
function stop(){if(playTimer){clearInterval(playTimer);playTimer=null;}$('play').textContent='▶ Play day';}
function change(fn,{animate=false}={}){
 if(!animate)stop();
 const before=E.clone(s);
 try{fn();s=E.validate(s);}catch(e){s=before;render();toast(e.message,true);return;}
 if(!animate){history.push(before);if(history.length>40)history.shift();rec=null;}
 render();
}
function heatColor(h){if(h<27)return '#75a88b';if(h<32)return '#d5bd63';if(h<39)return '#e89b4f';if(h<46)return '#d96b40';return '#ad3935';}
// NOAA categories are defined in Fahrenheit.
function noaa(h){const f=h*9/5+32;if(f<80)return 'Low';if(f<90)return 'Caution';if(f<103)return 'Extreme caution';if(f<125)return 'Danger';return 'Extreme danger';}

function render(){
 result=E.run(s);
 daily=Array.from({length:24},(_,h)=>h===s.settings.hour?result.optimized:E.optimizePrepared(E.prepare(s,h),s.settings.policy));
 const r=result.optimized,b=result.baseline,st=s.settings;
 $('undo').disabled=!history.length;
 $('presets').innerHTML=Object.entries(E.PRESETS).map(([k,p],i)=>'<button class="preset '+(s.preset===k?'active':'')+'" data-preset="'+k+'" aria-pressed="'+(s.preset===k)+'"><span aria-hidden="true">'+['☀','☼','ϟ','♨'][i]+'</span><b>'+p.name+'</b></button>').join('');
 const notes={moderate:'A warm day with near-complete cooling coverage. A baseline for comparing more severe conditions.',heatwave:'High afternoon heat. Cooling centers are operating normally, but demand exceeds available capacity.',outage:'Two cooling centers lose power and three river crossings close. Backup-powered centers remain open.',severe:'Extreme heat and humidity put nearly every neighborhood under pressure.',forecast:'Using downloaded Open-Meteo forecast data with the current district model.'};
 $('scenarioNote').textContent=notes[s.preset]||'';
 $('dataBadge').textContent=s.forecast?'LIVE-SOURCE FORECAST · DEMO MAP':'SYNTHETIC DEMO DATA';
 $('mapTitle').textContent=s.name===E.defaults().name?'Westbridge district':s.name;
 $('metrics').innerHTML=[
 ['Cooling demand',fmt(r.total),'','Modeled residents seeking cooling at '+time(st.hour),''],
 ['Residents allocated',fmt(r.served),'<small> / '+fmt(r.total)+'</small>',pct(r.coverage)+' of modeled demand','highlight'],
 ['Vulnerable residents served',fmt(r.vulnerableServed),'<small> / '+fmt(r.vulnerable)+'</small>',pct(r.vulnerableCoverage)+' coverage · accessible centers only',''],
 ['Still need assistance',fmt(r.unmet),'',fmt(r.vulnerableUnmet)+' vulnerable residents without allocation','warn'],
 ['Average travel time',r.served?r.averageMinutes.toFixed(1):'—','<small> min</small>',fmt(r.shuttled)+' residents using accessible shuttles','']
 ].map(m=>'<div class="metric '+m[4]+'"><div class="label">'+m[0]+'</div><div class="value">'+m[1]+m[2]+'</div><div class="sub">'+m[3]+'</div></div>').join('');
 const w=E.weather(s),hi=E.heatIndex(w.temp,w.rh);
 $('weatherbox').innerHTML='<div><div class="eyebrow">'+(s.forecast?'FORECAST':'SIMULATED')+' BASE WEATHER</div><div class="temp">'+w.temp.toFixed(1)+'°C</div></div><div class="right">Feels like <b>'+hi.toFixed(1)+'°C</b><br>'+Math.round(w.rh)+'% humidity<br>'+noaa(hi)+'</div>';
 for(const k of ['offset','humidity','policy','generalLimit','vulnerableLimit','hour'])$(k).value=st[k];
 $('shuttle').checked=st.shuttle;
 $('offsetVal').textContent=signed(st.offset)+'°C';
 $('humidityVal').textContent=signed(st.humidity)+' pp';
 $('vlimVal').textContent=st.vulnerableLimit+' min';
 $('glimVal').textContent=st.generalLimit+' min';
 $('hourLabel').textContent=time(st.hour);
 $('policyHint').textContent=st.policy==='equity'?'Serving a vulnerable resident receives three times the weight of serving another resident. Travel burden breaks remaining trade-offs.':'Prioritizes the total number of residents served, with a small preference for vulnerable residents and shorter trips.';
 $('comparison').innerHTML='<table><thead><tr><th>Measure</th><th>ShadeLine</th><th>Nearest-first</th></tr></thead><tbody>'+
 [['Residents served',fmt(r.served),fmt(b.served)],['Vulnerable served',fmt(r.vulnerableServed),fmt(b.vulnerableServed)],['Average travel',r.averageMinutes.toFixed(1)+' min',b.averageMinutes.toFixed(1)+' min'],['Unmet vulnerable',fmt(r.vulnerableUnmet),fmt(b.vulnerableUnmet)]].map(a=>'<tr><td>'+a[0]+'</td><td><b>'+a[1]+'</b></td><td>'+a[2]+'</td></tr>').join('')+
 '</tbody></table><p class="hint" style="margin:12px 0 0">'+comparisonText(r,b)+' Both methods use identical centers, demand, and travel limits.</p>';
 document.querySelectorAll('[data-mode]').forEach(el=>{el.classList.toggle('active',el.dataset.mode===mapMode);el.setAttribute('aria-pressed',el.dataset.mode===mapMode);});
 document.querySelectorAll('[data-tab]').forEach(el=>el.setAttribute('aria-selected',String(el.dataset.tab===tab)));
 renderMap();renderChart();renderTab();renderInsights();
}
function comparisonText(r,b){
 const dv=r.vulnerableServed-b.vulnerableServed,ds=r.served-b.served;
 return '<b>'+signed(dv)+'</b> vulnerable residents and <b>'+signed(ds)+'</b> residents overall, compared with sequential nearest-first allocation.';
}
function renderMap(){
 const N=E.GEO.nodes,r=result.optimized;
 let svg='<defs><pattern id="blocks" width="31" height="31" patternUnits="userSpaceOnUse" patternTransform="rotate(-8)"><rect x="3" y="3" width="20" height="14" rx="2" fill="#dfe4d3"/><rect x="5" y="21" width="12" height="6" rx="1" fill="#e0e4d5"/></pattern><pattern id="closedHatch" width="6" height="6" patternUnits="userSpaceOnUse" rotate="45"><path d="M0 0V6" stroke="#fff" stroke-width="2"/></pattern></defs>';
 svg+='<rect width="1000" height="600" fill="#ebeee1"/><rect width="1000" height="600" fill="url(#blocks)" opacity=".8"/>';
 svg+='<path d="M270 80 Q350 50 390 110 T340 220 Q260 235 235 175Z" fill="#d0dfbd"/><path d="M60 460Q130 430 160 500T70 575L20 540Z" fill="#d0dfbd"/><path d="M730 65Q850 30 920 100T810 180Q720 160 730 65Z" fill="#d0dfbd"/><path d="M650 465Q730 440 790 510T700 580Q620 540 650 465Z" fill="#d0dfbd"/>';
 svg+='<path d="M526 -20 C475 90 555 155 510 250 S465 390 520 470 S555 555 510 620" fill="none" stroke="#c4dfe0" stroke-width="49"/><path d="M526 -20 C475 90 555 155 510 250 S465 390 520 470 S555 555 510 620" fill="none" stroke="#d5e8e6" stroke-width="2" stroke-dasharray="12 18"/>';
 svg+='<text x="515" y="315" transform="rotate(-82 515 315)" text-anchor="middle" fill="#679b9c" font-size="12" letter-spacing="5" pointer-events="none">WESTBRIDGE RIVER</text>';
 const closed=new Set(s.closedEdges);
 for(const e of E.GEO.edges){
  const a=N[e.a],b=N[e.b],c=closed.has(e.id);
  svg+='<g class="street map-item" data-edge="'+e.id+'" tabindex="-1" role="button" aria-label="'+(c?'Reopen ':'Close ')+esc(e.name)+'"><title>'+esc(e.name)+(c?' — closed. Click to reopen.':' — click to simulate a closure.')+'</title><line x1="'+a.x+'" y1="'+a.y+'" x2="'+b.x+'" y2="'+b.y+'" stroke="transparent" stroke-width="18"/><line class="street-base" x1="'+a.x+'" y1="'+a.y+'" x2="'+b.x+'" y2="'+b.y+'" stroke="'+(c?'#c75c45':'#fffdf6')+'" stroke-width="'+(e.bridge?8:5)+'" stroke-linecap="round" '+(c?'stroke-dasharray="5 5"':'')+'/>';
  if(c){const x=(a.x+b.x)/2,y=(a.y+b.y)/2;svg+='<circle cx="'+x+'" cy="'+y+'" r="7" fill="#bd513d"/><path d="M'+(x-3)+' '+(y-3)+'l6 6m0 -6l-6 6" stroke="white" stroke-width="1.7"/>';}
  svg+='</g>';
 }
 if(routeMode!=='none'){
  const seen=new Set();
  for(const a of r.assignments){
   if(routeMode==='selected'&&a.district!==selected)continue;
   const c=r.centers[a.center],key=a.district+'-'+c.id;if(seen.has(key))continue;seen.add(key);
   const path=result.routes[a.district].path(c.node);
   if(path.length<2)continue;
   svg+='<polyline points="'+path.map(i=>N[i].x+','+N[i].y).join(' ')+'" fill="none" stroke="'+(a.shuttle?'#7b5aa6':'#246b59')+'" stroke-width="'+(routeMode==='all'?2.5:4.5)+'" opacity="'+(routeMode==='all'?'.28':'.9')+'" stroke-linecap="round" stroke-linejoin="round" '+(a.shuttle?'stroke-dasharray="7 5"':'')+' pointer-events="none"/>';
  }
 }
 const maxUnmet=Math.max(1,...r.districts.map(d=>d.unmet));
 r.districts.forEach((d,i)=>{
  const n=N[d.node],radius=13+Math.sqrt(s.districts[i].population)/5.2;
  const col=mapMode==='heat'?heatColor(d.hi):(d.unmet===0?'#75a88b':d.unmet/maxUnmet<.4?'#e8b05c':d.unmet/maxUnmet<.7?'#df8245':'#bf4939');
  const labelY=n.y>520?n.y-radius-12:n.y+radius+18;
  const align=n.x<100?'start':n.x>900?'end':'middle';
  const lx=n.x<100?n.x-15:n.x>900?n.x+15:n.x;
  svg+='<g class="map-item" data-district="'+i+'" tabindex="0" role="button" aria-label="'+esc(d.name)+', heat index '+d.hi.toFixed(1)+' degrees, '+d.unmet+' residents unallocated"><title>'+esc(d.name)+' — '+d.total+' demand, '+d.unmet+' unallocated</title>';
  svg+='<circle cx="'+n.x+'" cy="'+n.y+'" r="'+(radius+10)+'" fill="'+col+'" opacity=".17"/>';
  svg+='<circle class="focusring" cx="'+n.x+'" cy="'+n.y+'" r="'+radius+'" fill="'+col+'" stroke="'+(selected===i?'#173f35':'#fffefa')+'" stroke-width="'+(selected===i?3.5:2.5)+'"/>';
  svg+='<text x="'+n.x+'" y="'+(n.y+4)+'" text-anchor="middle" fill="#fff" font-size="11" font-weight="750" pointer-events="none">'+(i+1)+'</text>';
  svg+='<text x="'+lx+'" y="'+labelY+'" text-anchor="'+align+'" fill="#294438" font-size="12" font-weight="700" stroke="#eeefe4" stroke-width="4" paint-order="stroke" pointer-events="none">'+esc(d.name)+'</text></g>';
 });
 // Offset facility markers so co-located neighborhoods remain selectable.
 function facilityPos(c){const n=N[c.node];return {x:n.x+(n.x>900?-30:30),y:n.y-29};}
 for(const c of s.candidates){
  const active=s.deployed.includes(c.id);if(active)continue;
  const p=facilityPos(c);
  svg+='<g class="map-item" data-candidate="'+c.id+'" tabindex="0" role="button" aria-label="Preview candidate '+esc(c.name)+'"><title>'+esc(c.name)+' — candidate site, '+money(c.cost)+'</title><rect class="focusring" x="'+(p.x-9)+'" y="'+(p.y-9)+'" width="18" height="18" rx="3" transform="rotate(45 '+p.x+' '+p.y+')" fill="#f8f8ee" stroke="#617b68" stroke-width="1.7" stroke-dasharray="3 2"/><path d="M'+(p.x-4)+' '+p.y+'h8m-4-4v8" stroke="#456550" stroke-width="1.6"/></g>';
 }
 const facilities=[...s.centers,...s.candidates.filter(c=>s.deployed.includes(c.id)).map(c=>({...c,open:true,kind:'temporary'}))];
 facilities.forEach(c=>{
  const p=facilityPos(c),active=r.centers.find(x=>x.id===c.id);
  const index=s.centers.findIndex(x=>x.id===c.id);
  const label=c.kind==='temporary'?'T':String(index+1);
  svg+='<g class="map-item" data-center="'+c.id+'" tabindex="0" role="button" aria-label="'+esc(c.name)+(c.open?', open. Activate to close.':', closed. Activate to open.')+'"><title>'+esc(c.name)+(c.open?' — '+(active?active.used:0)+'/'+c.capacity+' allocated':' — closed')+'. Click to toggle.</title>';
  svg+='<rect class="focusring" x="'+(p.x-13)+'" y="'+(p.y-13)+'" width="27" height="27" rx="6" fill="'+(c.open?(c.kind==='temporary'?'#3b7190':'#173f35'):'#a45b49')+'" stroke="#fffefa" stroke-width="2.5"/>';
  svg+='<text x="'+(p.x+.5)+'" y="'+(p.y+4)+'" text-anchor="middle" fill="white" font-size="11" font-weight="750" pointer-events="none">'+(c.open?label:'×')+'</text></g>';
 });
 svg+='<g transform="translate(35 575)"><path d="M0 -4V0H155V-4M77.5 0V-3" fill="none" stroke="#65756b"/><text x="0" y="-9" font-size="10" fill="#65756b">500 m</text></g>';
 $('map').innerHTML=svg;
 $('legend').innerHTML=(mapMode==='heat'?'<span><i class="sw" style="background:#75a88b"></i>&lt;27°C</span><span><i class="sw" style="background:#d5bd63"></i>27–32°C</span><span><i class="sw" style="background:#e89b4f"></i>32–39°C</span><span><i class="sw" style="background:#d96b40"></i>39–46°C</span><span><i class="sw" style="background:#ad3935"></i>≥46°C</span>':'<span><i class="sw" style="background:#75a88b"></i>Fully served</span><span><i class="sw" style="background:#e8b05c"></i>Some unmet need</span><span><i class="sw" style="background:#bf4939"></i>Highest unmet need</span>')+
 '<span><i class="sw square"></i>Cooling center</span><span><i class="sw diamond"></i>Candidate site</span><span><i class="sw line"></i>Route</span><span><i class="sw closed"></i>Closed street</span>';
}
function renderChart(){
 const max=Math.max(1,...daily.map(d=>d.total));
 $('chart').innerHTML=daily.map((d,h)=>'<button class="bar '+(h===s.settings.hour?'selected':'')+'" data-hour="'+h+'" title="'+time(h)+': '+d.served+' allocated, '+d.unmet+' unallocated" aria-label="'+time(h)+', '+d.total+' demand, '+d.unmet+' unallocated"><span class="stack" style="height:'+Math.max(2,d.total/max*100)+'%"><span class="filled" style="height:'+(d.total?d.served/d.total*100:0)+'%"></span></span></button>').join('');
 const peak=daily.reduce((a,b)=>b.unmet>a.unmet?b:a,daily[0]);
 $('peakLabel').textContent='Green: allocated · Orange: unmet · Peak gap '+time(peak.hour);
}
function positionSelect(type,id,node,label){
 return '<select aria-label="'+esc(label)+'" data-edit="'+type+'" data-id="'+id+'" data-key="node">'+E.GEO.nodes.map(n=>'<option value="'+n.id+'" '+(n.id===node?'selected':'')+'>'+String.fromCharCode(65+n.c)+(n.r+1)+'</option>').join('')+'</select>';
}
function input(type,obj,key,label,scale=1){
 const value=Math.round(obj[key]*scale*100)/100;
 return '<input class="num '+(key==='name'?'nameinput':'')+'" '+(key==='name'?'type="text" maxlength="100"':'type="number" step="1"')+' value="'+esc(value)+'" aria-label="'+esc(label)+'" data-edit="'+type+'" data-id="'+obj.id+'" data-key="'+key+'" data-scale="'+scale+'">';
}
function check(type,obj,key,label){return '<input type="checkbox" aria-label="'+esc(label)+'" data-edit="'+type+'" data-id="'+obj.id+'" data-key="'+key+'" '+(obj[key]?'checked':'')+'>';}
function renderTab(){
 const r=result.optimized;let h='';
 if(tab==='allocations'){
  const d=r.districts[selected];
  const ass=r.assignments.filter(a=>a.district===selected);
  h='<div class="sectionrow"><div><h2>'+esc(d.name)+'</h2><p>'+fmt(d.total)+' residents need cooling · '+fmt(d.unmet)+' remain unallocated · heat index '+d.hi.toFixed(1)+'°C ('+noaa(d.hi)+')</p></div><div class="actions"><button class="btn" id="exportCsv">Download allocation CSV</button></div></div>';
  h+='<div class="actions" style="margin-bottom:18px">'+(ass.length?ass.map(a=>'<span class="pill"><b>'+fmt(a.count)+'</b>&nbsp;'+(a.type==='vulnerable'?'vulnerable':'other')+' → '+esc(r.centers[a.center].name)+' · '+a.minutes.toFixed(0)+' min '+(a.shuttle?'by shuttle':'walk')+'</span>').join(''):'<span class="muted">'+(d.total?'No reachable cooling capacity remains for this neighborhood.':'No modeled cooling demand at this hour.')+'</span>')+'</div>';
  const sorted=[...r.districts].map((x,i)=>({...x,i})).sort((a,b)=>(b.vulnerable-b.vulnerableServed)-(a.vulnerable-a.vulnerableServed)||b.unmet-a.unmet);
  h+='<div class="tablewrap"><table><thead><tr><th>Neighborhood</th><th>Heat index</th><th>Demand</th><th>Vulnerable served</th><th>Other served</th><th>Coverage</th><th>Unallocated</th><th>Outreach priority</th></tr></thead><tbody>';
  for(const x of sorted){
   const vu=x.vulnerable-x.vulnerableServed;
   h+='<tr class="'+(x.i===selected?'selectedrow':'')+'"><td><button class="linkbtn" data-select="'+x.i+'">'+(x.i+1)+'. '+esc(x.name)+'</button></td><td>'+x.hi.toFixed(1)+'°C</td><td>'+fmt(x.total)+'</td><td>'+fmt(x.vulnerableServed)+' / '+fmt(x.vulnerable)+'</td><td>'+fmt(x.generalServed)+' / '+fmt(x.general)+'</td><td><span class="progress"><i style="width:'+(x.total?x.served/x.total*100:100)+'%"></i></span>'+pct(x.total?x.served/x.total:1)+'</td><td><b>'+fmt(x.unmet)+'</b></td><td><span class="pill '+(vu>30?'red':vu>0?'':'gray')+'">'+(vu>30?'Urgent outreach':vu>0?'Follow up':x.unmet?'Monitor':'Covered')+'</span></td></tr>';
  }
  h+='</tbody></table></div>';
 }else if(tab==='centers'){
  h='<div class="sectionrow"><div><h2>Cooling center operations</h2><p>Close a center to simulate equipment failure. Capacity represents simultaneous places. Backup power determines availability when applying the outage preset.</p></div><button class="btn" id="clearStreets">Reopen all streets ('+s.closedEdges.length+' closed)</button></div>';
  h+='<div class="tablewrap"><table><thead><tr><th>#</th><th>Center</th><th>Grid</th><th>Open</th><th>Capacity</th><th>Allocated</th><th>Accessible</th><th>Backup power</th></tr></thead><tbody>';
  s.centers.forEach((c,i)=>{const a=r.centers.find(x=>x.id===c.id);h+='<tr><td>'+(i+1)+'</td><td>'+input('centers',c,'name',c.name+' name')+'</td><td>'+positionSelect('centers',c.id,c.node,c.name+' location')+'</td><td>'+check('centers',c,'open',c.name+' open')+'</td><td>'+input('centers',c,'capacity',c.name+' capacity')+'</td><td>'+(c.open&&a?'<span class="progress"><i style="width:'+(c.capacity?a.used/c.capacity*100:0)+'%"></i></span>'+a.used+' / '+c.capacity:'<span class="pill red">Closed</span>')+'</td><td>'+check('centers',c,'accessible',c.name+' accessible')+'</td><td>'+check('centers',c,'backup',c.name+' backup power')+'</td></tr>';});
  h+='</tbody></table></div><h3 style="margin:24px 0 10px">Simulate street closures</h3><p class="muted small" style="margin-bottom:10px">Select streets to close or reopen. Grid columns run A–I from west to east; rows run 1–6 from north to south. You can also click a street on the map.</p><div class="street-editor">';
  for(const e of E.GEO.edges){const a=E.GEO.nodes[e.a],b=E.GEO.nodes[e.b];const label=String.fromCharCode(65+a.c)+(a.r+1)+' – '+String.fromCharCode(65+b.c)+(b.r+1)+(e.bridge?' (bridge)':'');h+='<label><input type="checkbox" data-street="'+e.id+'" '+(s.closedEdges.includes(e.id)?'checked':'')+'>'+label+'</label>';}
  h+='</div>';
 }else if(tab==='invest'){
  const spent=s.candidates.filter(c=>s.deployed.includes(c.id)).reduce((a,c)=>a+c.cost,0);
  h='<div class="sectionrow"><div><h2>Where should the next cooling site go?</h2><p>Compare all budget-feasible combinations of six temporary sites for '+time(s.settings.hour)+'. Costs are illustrative daily deployment costs in USD.</p></div></div><div class="invest"><div class="investbox"><div class="eyebrow">EMERGENCY DEPLOYMENT BUDGET</div><h3>'+money(s.settings.budget)+'</h3><div class="budgetrow"><input aria-label="Emergency deployment budget" id="budget" type="range" min="0" max="20000" step="100" value="'+s.settings.budget+'"></div><button class="btn dark" id="recommend" style="width:100%">Find best combination</button>';
  if(rec){
   h+='<div style="margin-top:22px"><div class="eyebrow">RECOMMENDED PLAN</div><div class="recommendation">'+fmt(rec.result.served)+' <span style="font-size:14px;letter-spacing:0;font-weight:500">served</span></div><p>'+money(rec.cost)+' total · '+fmt(rec.result.vulnerableServed)+' vulnerable residents served<br>'+rec.evaluated+' feasible combinations evaluated.</p><button class="btn primary" id="applyRec" style="width:100%">Apply recommended plan</button><p class="small">Applying replaces any currently deployed temporary sites. Current plan serves '+fmt(r.served)+'.</p></div>';
  }else h+='<p>Current temporary spending: <b>'+money(spent)+'</b>. '+(spent>s.settings.budget?'<b style="color:#a54e2c">Current deployment exceeds this budget.</b>':'Run the planner to compare alternatives.')+'</p>';
  h+='</div><div class="tablewrap"><table><thead><tr><th>Deploy</th><th>Temporary site</th><th>Grid</th><th>Places</th><th>Daily cost</th><th>Status</th></tr></thead><tbody>';
  for(const c of s.candidates){const active=s.deployed.includes(c.id),suggested=rec&&rec.ids.includes(c.id);h+='<tr id="candidate-'+c.id+'" class="'+(suggested?'selectedrow':'')+'"><td><input type="checkbox" data-deploy="'+c.id+'" aria-label="Deploy '+esc(c.name)+'" '+(active?'checked':'')+'></td><td><b>'+esc(c.name)+'</b></td><td>'+positionSelect('candidates',c.id,c.node,c.name+' location')+'</td><td>'+input('candidates',c,'capacity',c.name+' capacity')+'</td><td>'+input('candidates',c,'cost',c.name+' cost')+'</td><td>'+(suggested?'<span class="pill">Recommended</span>':active?'<span class="pill">Deployed</span>':'<span class="pill gray">Available</span>')+'</td></tr>';}
  h+='</tbody></table></div></div>';
 }else if(tab==='data'){
  h='<div class="sectionrow"><div><h2>Use your own planning data</h2><p>Imported files stay in this browser. Save a scenario to restore it automatically on this device.</p></div><div class="actions"><button class="btn" id="downloadScenario">Download scenario JSON</button><button class="btn dark" id="importBtn">Import scenario JSON</button></div></div>';
  h+='<div class="datagrid"><div class="subcard"><h3>Load a weather forecast</h3><p>Fetch today’s hourly forecast from Open-Meteo. The district map and population remain unchanged; only weather is replaced.</p><div class="actions"><select id="city" aria-label="Forecast city">'+cities.map((c,i)=>'<option value="'+i+'">'+c[0]+'</option>').join('')+'</select><button class="btn" id="loadForecast">Load forecast</button>'+(s.forecast?'<button class="btn" id="clearForecast">Use simulated weather</button>':'')+'</div><p id="forecastStatus" role="status">'+(s.forecast?esc(s.forecast.location)+' · '+esc(s.forecast.date)+' · Source: Open-Meteo':'No forecast loaded. The app works without network access.')+'</p></div>';
  h+='<div class="subcard"><h3>District data</h3><p>Edit population and site locations below, or download the JSON template and edit it in bulk. Population is limited to 10,000 per neighborhood. Changing presets resets weather and disruptions while retaining edited population, center capacity, and temporary sites.</p><p>Vulnerable share combines elderly residents and others who need accessible cooling. Shade and urban heat values adjust local temperature using a simplified planning model.</p><button class="btn" id="clearSaved">Clear saved scenario</button></div></div>';
  h+='<div class="tablewrap"><table><thead><tr><th>Neighborhood</th><th>Grid</th><th>Population</th><th>Vulnerable %</th><th>Shade %</th><th>Heat island °C</th></tr></thead><tbody>';
  // Heat island supports fractional values; use number input step any below.
  for(const d of s.districts)h+='<tr><td>'+input('districts',d,'name',d.name+' name')+'</td><td>'+positionSelect('districts',d.id,d.node,d.name+' location')+'</td><td>'+input('districts',d,'population',d.name+' population')+'</td><td>'+input('districts',d,'vulnerable',d.name+' vulnerable percentage',100)+'</td><td>'+input('districts',d,'shade',d.name+' shade percentage',100)+'</td><td>'+input('districts',d,'island',d.name+' heat island').replace('step="1"','step="any"')+'</td></tr>';
  h+='</tbody></table></div>';
 }
 const active=document.activeElement;
 let restore=null;
 if(active&&$('tabcontent').contains(active)){
   restore={id:active.id,attrs:[...active.attributes].filter(a=>a.name.startsWith('data-')).map(a=>[a.name,a.value])};
 }
 $('tabcontent').innerHTML=h;
 if(restore){
   let el=restore.id?$(restore.id):null;
   if(!el&&restore.attrs.length)el=[...$('tabcontent').querySelectorAll('*')].find(n=>restore.attrs.every(([k,v])=>n.getAttribute(k)===v));
   if(el)el.focus({preventScroll:true});
 }
  
}
const cities=[['Phoenix, USA',33.4484,-112.0740],['Beijing, China',39.9042,116.4074],['Delhi, India',28.6139,77.2090],['Madrid, Spain',40.4168,-3.7038],['Tokyo, Japan',35.6762,139.6503],['Lagos, Nigeria',6.5244,3.3792],['São Paulo, Brazil',-23.5505,-46.6333]];

function renderInsights(){
 const r=result.optimized;
 const worst=[...r.districts].sort((a,b)=>(b.vulnerable-b.vulnerableServed)-(a.vulnerable-a.vulnerableServed))[0];
 const vu=worst.vulnerable-worst.vulnerableServed;
 const closed=s.centers.filter(c=>!c.open);
 const peak=daily.reduce((a,b)=>b.unmet>a.unmet?b:a,daily[0]);
 $('insights').innerHTML=[
 ['01 / OUTREACH',vu?'Prioritize '+worst.name:'Vulnerable demand covered',vu?'Send welfare checks and arrange assisted transport for '+fmt(vu)+' vulnerable residents who could not be allocated to an accessible cooling center.':'Every modeled vulnerable resident has a cooling allocation in this hour. Maintain monitoring as conditions change.'],
 ['02 / RESILIENCE',closed.length?closed.length+' cooling center'+(closed.length>1?'s':'')+' offline':s.closedEdges.length?s.closedEdges.length+' street closures':'Test a disrupted network',closed.length||s.closedEdges.length?'Routes and allocations reflect the current disruptions. Review backup power and reopen critical connections where possible.':'Switch to “Heatwave + outage” or click a cooling center on the map to see how the plan changes when infrastructure fails.'],
 ['03 / TIMING',peak.unmet?'Largest gap at '+time(peak.hour):'Cooling access throughout the day',peak.unmet?fmt(peak.unmet)+' residents remain unallocated at the most constrained hour. Schedule temporary sites before this period.':'At every hour of this scenario, modeled demand can be allocated under the current settings.']
 ].map(a=>'<article class="insight"><div class="eyebrow">'+a[0]+'</div><h3>'+esc(a[1])+'</h3><p>'+esc(a[2])+'</p></article>').join('');
}
function download(name,content,type){
 const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function allocationRows(){
 const r=result.optimized;
 return [['hour','neighborhood','resident_group','cooling_center','residents','travel_minutes','transport'],...r.assignments.map(a=>[time(r.hour),r.districts[a.district].name,a.type,r.centers[a.center].name,a.count,Number(a.minutes.toFixed(1)),a.shuttle?'shuttle':'walk'])];
}
function toggleEdge(id){change(()=>{s.closedEdges=s.closedEdges.includes(id)?s.closedEdges.filter(x=>x!==id):[...s.closedEdges,id];});}
function toggleCenter(id){change(()=>{const c=s.centers.find(c=>c.id===id);if(c)c.open=!c.open;else s.deployed=s.deployed.filter(x=>x!==id);});}

document.addEventListener('click',ev=>{
 const el=ev.target.closest('button,[data-edge],[data-district],[data-center],[data-candidate]');if(!el)return;
 if(el.dataset.preset){const k=el.dataset.preset;change(()=>{s=E.applyPreset(k,s);});return;}
 if(el.dataset.tab){tab=el.dataset.tab;render();return;}
 if(el.dataset.mode){mapMode=el.dataset.mode;render();return;}
 if(el.dataset.hour!==undefined){change(()=>s.settings.hour=Number(el.dataset.hour));return;}
 if(el.dataset.district!==undefined||el.dataset.select!==undefined){selected=Number(el.dataset.district??el.dataset.select);tab='allocations';render();return;}
 if(el.dataset.center){toggleCenter(el.dataset.center);return;}
 if(el.dataset.edge){toggleEdge(el.dataset.edge);return;}
 if(el.dataset.candidate){tab='invest';render();$('candidate-'+el.dataset.candidate)?.scrollIntoView({block:'center',behavior:'smooth'});return;}
 switch(el.id){
 case 'undo':if(history.length){stop();s=history.pop();rec=null;render();toast('Last change undone.');}break;
 case 'reset':change(()=>{s=E.defaults();selected=3;});toast('Default scenario restored. Undo is available.');break;
 case 'save':try{localStorage.setItem(KEY,JSON.stringify(s));toast('Scenario saved on this device.');}catch(e){toast('Browser storage is unavailable. Download the scenario JSON instead.',true);}break;
 case 'play':
   if(playTimer){stop();break;}
   history.push(E.clone(s));rec=null;
   playTimer=setInterval(()=>change(()=>s.settings.hour=(s.settings.hour+1)%24,{animate:true}),1100);
   $('play').textContent='Ⅱ Pause';break;
 case 'clearStreets':change(()=>s.closedEdges=[]);break;
 case 'recommend':
   el.disabled=true;el.textContent='Evaluating combinations…';
   setTimeout(()=>{try{rec=E.recommend(s);render();toast('Investment plan calculated.');}catch(e){render();toast(e.message,true);}},30);break;
 case 'applyRec':if(rec){const keep=rec;change(()=>s.deployed=[...keep.ids]);rec=keep;render();toast('Recommended cooling sites deployed.');}break;
 case 'exportCsv':download('shadeline-allocation-'+String(s.settings.hour).padStart(2,'0')+'.csv','\ufeff'+E.csv(allocationRows()),'text/csv;charset=utf-8');break;
 case 'downloadScenario':download('shadeline-scenario.json',JSON.stringify(s,null,2),'application/json');break;
 case 'importBtn':$('importFile').click();break;
 case 'clearSaved':try{localStorage.removeItem(KEY);toast('Saved scenario cleared from this device.');}catch(e){toast('Browser storage is unavailable.',true);}break;
 case 'clearForecast':change(()=>{delete s.forecast;Object.assign(s.settings,{offset:E.defaults().settings.offset,humidity:E.defaults().settings.humidity});s.preset='heatwave';});break;
 case 'loadForecast':loadForecast();break;
 case 'help':showHelp();break;
 case 'closeDialog':$('dialog').close();break;
 case 'report':showReport();break;
 case 'printReport':window.print();break;
 case 'downloadReport':download('shadeline-action-plan.html',reportHTML(),'text/html;charset=utf-8');break;
 }
});
document.addEventListener('keydown',ev=>{
 if((ev.key==='Enter'||ev.key===' ')&&ev.target.matches('svg [role=button]')){ev.preventDefault();ev.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));}
});
for(const k of ['offset','humidity','generalLimit','vulnerableLimit','hour','policy','shuttle']){
 const el=$(k);
 el.addEventListener(k==='policy'||k==='shuttle'?'change':'input',()=>{
   const value=k==='policy'?el.value:k==='shuttle'?el.checked:Number(el.value);
   // Do not render intermediate slider events; change commits the final value.
   if(k==='offset')$('offsetVal').textContent=signed(value)+'°C';
   else if(k==='humidity')$('humidityVal').textContent=signed(value)+' pp';
   else if(k==='generalLimit')$('glimVal').textContent=value+' min';
   else if(k==='vulnerableLimit')$('vlimVal').textContent=value+' min';
   else if(k==='hour')$('hourLabel').textContent=time(value);
 });
 el.addEventListener('change',()=>change(()=>s.settings[k]=k==='policy'?el.value:k==='shuttle'?el.checked:Number(el.value)));
}
$('routeMode').addEventListener('change',e=>{routeMode=e.target.value;renderMap();});
$('tabcontent').addEventListener('change',ev=>{
 const el=ev.target;
 if(el.dataset.edit){
  const {edit,id,key,scale}=el.dataset;
  change(()=>{
   const obj=s[edit].find(o=>o.id===id);
   if(el.type==='checkbox')obj[key]=el.checked;
   else if(key==='name'){obj[key]=el.value;obj.zh=el.value;}
   else{if(el.value.trim()==='')throw new Error('Enter a numeric value.');obj[key]=Number(el.value)/Number(scale||1);}
  });
 }else if(el.dataset.deploy){change(()=>{const id=el.dataset.deploy;s.deployed=el.checked?[...new Set([...s.deployed,id])]:s.deployed.filter(x=>x!==id);});}
 else if(el.dataset.street)toggleEdge(el.dataset.street);
 else if(el.id==='budget')change(()=>s.settings.budget=Number(el.value));
});
$('importFile').addEventListener('change',async ev=>{
 const f=ev.target.files[0];if(!f)return;
 try{
  if(f.size>1024*1024)throw new Error('File is too large. Maximum size is 1 MB.');
  const imported=E.validate(JSON.parse(await f.text()));
  change(()=>s=imported);toast('Scenario imported successfully.');
 }catch(e){toast('Import failed: '+e.message,true);}
 ev.target.value='';
});
async function loadForecast(){
 const city=cities[Number($('city').value)];
 const btn=$('loadForecast');btn.disabled=true;
 $('forecastStatus').textContent='Loading forecast for '+city[0]+'…';
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
 try{
  const url='https://api.open-meteo.com/v1/forecast?latitude='+city[1]+'&longitude='+city[2]+'&hourly=temperature_2m,relative_humidity_2m&forecast_days=1&timezone=auto';
  const response=await fetch(url,{signal:controller.signal});
  if(!response.ok)throw new Error('Weather service returned '+response.status);
  const data=await response.json();
  const hours=data.hourly.time.map((t,i)=>({temp:data.hourly.temperature_2m[i],rh:data.hourly.relative_humidity_2m[i]}));
  const candidate=E.clone(s);
  candidate.forecast={location:city[0],date:data.hourly.time[0].slice(0,10),hours};
  candidate.settings.offset=0;candidate.settings.humidity=0;candidate.preset='forecast';
  const valid=E.validate(candidate);change(()=>s=valid);toast('Forecast loaded for '+city[0]+'.');
 }catch(e){
  const message='Could not load forecast. Existing weather data was kept. '+(e.name==='AbortError'?'The request timed out.':e.message);
  if($('forecastStatus'))$('forecastStatus').textContent=message;
  toast(message,true);
 }finally{clearTimeout(timer);if($('loadForecast'))$('loadForecast').disabled=false;}
}
function showHelp(){
 $('dialogContent').innerHTML='<div class="dialoginner"><button class="btn close" id="closeDialog">Close</button><h2>How ShadeLine works</h2><p>ShadeLine helps community coordinators test a heatwave response plan before the hottest part of the day.</p><ul><li><b>Choose a scenario.</b> Use the time slider to inspect any hour. Select a numbered neighborhood to see its routes.</li><li><b>Simulate disruptions.</b> Click a square cooling center to open or close it. Click a street to close or reopen that connection.</li><li><b>Compare allocations.</b> Dijkstra’s algorithm finds shortest street routes. A minimum-cost flow model then assigns residents without exceeding center capacity or travel limits.</li><li><b>Plan investments.</b> Set a budget and compare every affordable combination of temporary cooling sites.</li><li><b>Share the plan.</b> Download CSV allocations, save a JSON scenario, or print an action plan.</li></ul><p>Westbridge is a fictional district with synthetic population and capacity data. Demand coefficients are illustrative assumptions, not epidemiological predictions. Optional weather forecasts come from Open-Meteo; heat index follows the NOAA National Weather Service formula.</p></div>';
 $('dialog').showModal();
}
function reportHTML(){
 const r=result.optimized,b=result.baseline,w=E.weather(s);
 const spent=s.candidates.filter(c=>s.deployed.includes(c.id)).reduce((a,c)=>a+c.cost,0);
 return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ShadeLine action plan</title><style>body{font:14px/1.5 Arial,sans-serif;color:#193b31;max-width:1000px;margin:30px auto;padding:0 20px}h1,h2{line-height:1.2}table{border-collapse:collapse;width:100%;margin:12px 0 24px}td,th{text-align:left;padding:8px;border-bottom:1px solid #ddd}th{background:#eef1e8}tr{break-inside:avoid}@media print{body{margin:0}}</style></head><body><h1>ShadeLine — Heatwave action plan</h1><p>'+esc(s.name)+' · '+time(s.settings.hour)+' · '+(s.forecast?esc('Forecast: '+s.forecast.location+', '+s.forecast.date):'Synthetic demonstration scenario')+'</p><p>Base weather: '+w.temp.toFixed(1)+'°C, '+Math.round(w.rh)+'% humidity. Policy: '+(s.settings.policy==='equity'?'Vulnerable residents first':'Maximum overall coverage')+'.</p><p><b>'+fmt(r.served)+' of '+fmt(r.total)+'</b> residents allocated. <b>'+fmt(r.vulnerableUnmet)+'</b> vulnerable residents still need assistance. Temporary deployment cost: '+money(spent)+'. Closed street segments: '+s.closedEdges.length+'.</p><p>Comparison: sequential nearest-first allocation serves '+fmt(b.served)+' residents, including '+fmt(b.vulnerableServed)+' vulnerable residents. ShadeLine serves '+fmt(r.vulnerableServed)+' vulnerable residents.</p><h2>Neighborhood outreach</h2><table><thead><tr><th>Neighborhood</th><th>Heat index</th><th>Demand</th><th>Allocated</th><th>Unallocated</th><th>Vulnerable unallocated</th></tr></thead><tbody>'+[...r.districts].sort((a,b)=>(b.vulnerable-b.vulnerableServed)-(a.vulnerable-a.vulnerableServed)).map(d=>'<tr><td>'+esc(d.name)+'</td><td>'+d.hi.toFixed(1)+'°C</td><td>'+d.total+'</td><td>'+d.served+'</td><td>'+d.unmet+'</td><td>'+(d.vulnerable-d.vulnerableServed)+'</td></tr>').join('')+'</tbody></table><h2>Cooling assignments</h2><table><thead><tr><th>Neighborhood</th><th>Group</th><th>Cooling center</th><th>People</th><th>Travel</th></tr></thead><tbody>'+r.assignments.map(a=>'<tr><td>'+esc(r.districts[a.district].name)+'</td><td>'+a.type+'</td><td>'+esc(r.centers[a.center].name)+'</td><td>'+a.count+'</td><td>'+a.minutes.toFixed(1)+' min · '+(a.shuttle?'shuttle':'walk')+'</td></tr>').join('')+'</tbody></table><p>Generated by ShadeLine. This prototype supports planning only; verify conditions with local emergency authorities.</p></body></html>';
}
function showReport(){
 const html=reportHTML();
 const doc=new DOMParser().parseFromString(html,'text/html');
 $('printArea').innerHTML=doc.body.innerHTML;
 $('dialogContent').innerHTML='<div class="dialoginner"><div class="actions" style="justify-content:flex-end"><button class="btn" id="closeDialog">Close</button><button class="btn" id="downloadReport">Download HTML</button><button class="btn dark" id="printReport">Print / Save PDF</button></div>'+doc.body.innerHTML+'</div>';
 $('dialog').showModal();
}
function connection(){$('connection').innerHTML='<i></i>'+(navigator.onLine?'Local processing':'Offline · local processing');}
window.addEventListener('online',connection);window.addEventListener('offline',connection);connection();
if('serviceWorker' in navigator&&location.protocol.startsWith('http'))window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
render();
})();