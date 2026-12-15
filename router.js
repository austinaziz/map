// Off-road router: rig-aware legality + dirt-preference costs over a merged BLM / Forest Service / OSM network.
(function(root){
const RIGS={
  truck:{bit:1,label:'Truck / Jeep',desc:'Street-legal 4x4'},
  sxs:{bit:2,label:'Side-by-side',desc:'UTV over 50", not street legal'},
  moto:{bit:4,label:'Dirt bike',desc:'Green-sticker motorcycle'},
};
const UNVERIFIED_PENALTY=1.35; // prefer designated routes over OSM tracks of unknown status
function factor(kind,dirt){return {paved:1+4*dirt,graded:1+1.5*dirt,easy4wd:1+0.4*dirt,trail:1}[kind];}
function decode(d){
  const nodes=d.nodes.map(p=>[p[0]/1e5,p[1]/1e5]);
  const edges=d.edges.map(r=>{const c=r[9],geom=[];for(let i=0;i<c.length;i+=2)geom.push([c[i+1]/1e5,c[i]/1e5]);
    return {a:r[0],b:r[1],len:r[2],mask:r[3],kind:d.kinds[r[4]],src:d.srcs[r[5]],unver:r[6],name:r[7]<0?null:d.names[r[7]],rule:d.rules[r[8]],geom}});
  const adj=nodes.map(()=>[]);edges.forEach((e,i)=>{adj[e.a].push(i);adj[e.b].push(i)});
  return {nodes,edges,adj,comp:d.comp,main:d.main,meta:d};
}
const legal=(e,rig)=>(e.mask&RIGS[rig].bit)!==0||(!!RIGS[rig].plated&&(e.mask&1)!==0);
class Heap{constructor(){this.a=[]}push(x){const a=this.a;a.push(x);let i=a.length-1;while(i>0){const p=(i-1)>>1;if(a[p][0]<=a[i][0])break;[a[p],a[i]]=[a[i],a[p]];i=p}}
 pop(){const a=this.a,t=a[0],l=a.pop();if(a.length){a[0]=l;let i=0;for(;;){let m=i,L=2*i+1,R=L+1;if(L<a.length&&a[L][0]<a[m][0])m=L;if(R<a.length&&a[R][0]<a[m][0])m=R;if(m===i)break;[a[m],a[i]]=[a[i],a[m]];i=m}}return t}get size(){return this.a.length}}
const SPEED={trail:8,easy4wd:12,graded:25,paved:45}; // mph, rough planning speeds
const speedOf=e=>e.diff>=4?3:e.diff===3?Math.min(6,SPEED[e.kind]):SPEED[e.kind];
const BUILDS={stock:{label:'Stock',max:2,desc:'Easy and moderate'},lifted:{label:'Lifted',max:3,desc:'Up to difficult'},built:{label:'Built',max:4,desc:'Everything incl. extreme'}};
const DIFF=['','Easy','Moderate','Difficult','Extreme'];
const ok=(e,rig,cap)=>legal(e,rig)&&(!cap||(e.diff||1)<=cap);
function tally(g,edges){
  const r={edges,len:0,byKind:{trail:0,easy4wd:0,graded:0,paved:0},bySrc:{},byDiff:[0,0,0,0,0],unver:0,hours:0,maxDiff:1,maxGrade:0,states:new Set(),permits:new Set(),offPaved:0};
  for(const ei of edges){const e=g.edges[ei];r.len+=e.len;if(e.st)r.states.add(e.st);if(e.pm)r.permits.add(e.pm);if(e.kind!=='paved'&&e.kind!=='graded')r.offPaved+=e.len;r.byKind[e.kind]+=e.len;r.bySrc[e.src]=(r.bySrc[e.src]||0)+e.len;r.byDiff[e.diff||1]+=e.len;
    if(e.unver)r.unver+=e.len;r.hours+=e.len/1609.344/speedOf(e);r.maxDiff=Math.max(r.maxDiff,e.diff||1);r.maxGrade=Math.max(r.maxGrade,e.grade||0)}
  return r;
}
function route(g,s,t,rig,dirt,pen,cap){
  const n=g.nodes.length,dist=new Float64Array(n).fill(Infinity),prev=new Int32Array(n).fill(-1),h=new Heap();
  dist[s]=0;h.push([0,s]);
  while(h.size){const [d,u]=h.pop();if(d>dist[u])continue;if(u===t)break;
    for(const ei of g.adj[u]){const e=g.edges[ei];if(!ok(e,rig,cap))continue;const v=e.a===u?e.b:e.a;
      const nd=d+e.len*factor(e.kind,dirt)*(e.unver?UNVERIFIED_PENALTY:1)*(pen&&pen.has(ei)?4:1);if(nd<dist[v]){dist[v]=nd;prev[v]=ei;h.push([nd,v])}}}
  if(!isFinite(dist[t]))return null;
  const path=[];let u=t;while(u!==s){const ei=prev[u];path.push(ei);const e=g.edges[ei];u=e.a===u?e.b:e.a}
  path.reverse();return tally(g,path);
}
function nearestNode(g,lon,lat,ok){let best=-1,bd=Infinity;const k=Math.cos(lat*Math.PI/180);
  g.nodes.forEach((p,i)=>{if(ok&&!ok(i))return;const dx=(p[0]-lon)*k,dy=p[1]-lat,d=dx*dx+dy*dy;if(d<bd){bd=d;best=i}});return best}
// one-to-all: true length and travel time from s over legal edges, up to maxLen metres
function reach(g,s,rig,dirt,maxLen,cap){
  const n=g.nodes.length,cost=new Float64Array(n).fill(Infinity),len=new Float64Array(n).fill(Infinity),h=new Heap();
  cost[s]=0;len[s]=0;h.push([0,s]);
  while(h.size){const [d,u]=h.pop();if(d>cost[u])continue;if(len[u]>maxLen)continue;
    for(const ei of g.adj[u]){const e=g.edges[ei];if(!ok(e,rig,cap))continue;const v=e.a===u?e.b:e.a;
      const nd=d+e.len*factor(e.kind,dirt)*(e.unver?UNVERIFIED_PENALTY:1);if(nd<cost[v]){cost[v]=nd;len[v]=len[u]+e.len;h.push([nd,v])}}}
  return len;
}
function bearing(a,b){return Math.atan2((b[0]-a[0])*Math.cos(a[1]*Math.PI/180),b[1]-a[1])}
// loops: start -> A -> B -> start, each leg penalising edges already used; ranked by time fit, overlap and dirt share
function loops(g,s,rig,dirt,targetHours,cap,count=24){
  const avgMph=dirt>.5?(cap>=3?8:11):16,targetLen=targetHours*avgMph*1609.344;
  const len=reach(g,s,rig,dirt,targetLen*.5,cap);
  const cand=[];for(let i=0;i<len.length;i++){const L=len[i];if(L>targetLen*.18&&L<targetLen*.42&&g.adj[i].length!==2)cand.push(i)}
  if(cand.length<2)return [];
  const S=g.nodes[s];let seed=s+1;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  const out=[],seen=new Set();
  for(let k=0;k<count*4&&out.length<count;k++){
    const A=cand[Math.floor(rnd()*cand.length)],B=cand[Math.floor(rnd()*cand.length)];
    let da=Math.abs(bearing(S,g.nodes[A])-bearing(S,g.nodes[B]));if(da>Math.PI)da=2*Math.PI-da;
    if(da<.6||da>2.6)continue;const key=A<B?A+'_'+B:B+'_'+A;if(seen.has(key))continue;seen.add(key);
    const pen=new Set(),legs=[];
    for(const [a,b] of [[s,A],[A,B],[B,s]]){const r=route(g,a,b,rig,dirt,pen,cap);if(!r){legs.length=0;break}legs.push(r);for(const e of r.edges)pen.add(e)}
    if(legs.length<3)continue;
    const edges=legs.flatMap(r=>r.edges),cnt=new Map();for(const e of edges)cnt.set(e,(cnt.get(e)||0)+1);
    const r=tally(g,edges);r.repeat=0;r.via=[A,B];
    for(const [ei,c] of cnt)if(c>1)r.repeat+=g.edges[ei].len*(c-1);
    const dirtShare=(r.byKind.trail+r.byKind.easy4wd)/r.len;
    r.score=Math.abs(r.hours-targetHours)/targetHours*2+r.repeat/r.len*1.5+(1-dirtShare)*dirt+r.unver/r.len*.8;
    out.push(r);
  }
  out.sort((a,b)=>a.score-b.score);
  // drop near-duplicates (same edges mostly)
  const picked=[];for(const r of out){const S2=new Set(r.edges);if(picked.every(p=>{let o=0;for(const e of p.edges)if(S2.has(e))o+=g.edges[e].len;return o/p.len<.6}))picked.push(r);if(picked.length>=6)break}
  return picked;
}
function profile(g,edges,s){
  const pts=[];let u=s,d=0,climb=0,desc=0,prev=null;
  for(const ei of edges){const e=g.edges[ei];if(!e.elev)continue;const fwd=e.a===u,geo=fwd?e.geom:[...e.geom].reverse(),el=fwd?e.elev:[...e.elev].reverse();
    for(let i=0;i<geo.length;i++){if(i>0){const a=geo[i-1],b=geo[i];d+=Math.hypot((b[1]-a[1])*Math.cos(a[0]*Math.PI/180)*111320,(b[0]-a[0])*110540)}
      const v=el[i];if(prev!=null){const dv=v-prev;if(dv>0)climb+=dv;else desc-=dv}prev=v;pts.push([d,v])}
    u=fwd?e.b:e.a}
  return {pts,climb,desc,max:Math.max(...pts.map(p=>p[1])),min:Math.min(...pts.map(p=>p[1]))};
}
function gpx(g,edges,s,name){
  let u=s;const out=[];for(const ei of edges){const e=g.edges[ei],fwd=e.a===u,geo=fwd?e.geom:[...e.geom].reverse(),el=e.elev?(fwd?e.elev:[...e.elev].reverse()):null;
    geo.forEach((p,i)=>{if(out.length&&i===0)return;out.push(`<trkpt lat="${p[0].toFixed(6)}" lon="${p[1].toFixed(6)}">${el?`<ele>${el[i]}</ele>`:''}</trkpt>`)});u=fwd?e.b:e.a}
  const esc=t=>String(t).replace(/[<&>"]/g,c=>({'<':'&lt;','&':'&amp;','>':'&gt;','"':'&quot;'})[c]);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Dirt-first router" xmlns="http://www.topografix.com/GPX/1/1">\n<trk><name>${esc(name)}</name><trkseg>\n${out.join('\n')}\n</trkseg></trk>\n</gpx>`;
}
// project a GPS point onto a polyline of [lat,lon]: returns {d: metres off route, along: metres from start}
function snapToLine(pts,lat,lon){let best={d:Infinity,along:0},acc=0;const k=Math.cos(lat*Math.PI/180)*111320,ky=110540;
  for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1],ax=(a[1]-lon)*k,ay=(a[0]-lat)*ky,bx=(b[1]-lon)*k,by=(b[0]-lat)*ky,dx=bx-ax,dy=by-ay,L2=dx*dx+dy*dy,
    t=L2?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/L2)):0,d=Math.hypot(ax+t*dx,ay+t*dy),seg=Math.sqrt(L2);if(d<best.d)best={d,along:acc+t*seg,i,t};acc+=seg}
  best.total=acc;return best}
function orderedLine(g,edges,s){const out=[];let u=s;for(const ei of edges){const e=g.edges[ei],fwd=e.a===u,geo=fwd?e.geom:[...e.geom].reverse();geo.forEach((p,i)=>{if(out.length&&i===0)return;out.push(p)});u=fwd?e.b:e.a}return out}
// nearest node that is part of a real network (a tap can land on an isolated stub)
function goodNode(g,lon,lat,okNode,rig,cap,minNodes=60){
  const k=Math.cos(lat*Math.PI/180),c=[];
  g.nodes.forEach((p,i)=>{if(okNode(i))c.push([i,((p[0]-lon)*k)**2+(p[1]-lat)**2])});
  c.sort((a,b)=>a[1]-b[1]);let best=c.length?c[0][0]:-1,bestN=0;
  for(const [i] of c.slice(0,40)){const L=reach(g,i,rig,0,4000,cap);let n=0;for(const v of L)if(v<Infinity)n++;
    if(n>=minNodes)return i;if(n>bestN){bestN=n;best=i}}
  return best}

// turn cues: where the route leaves a junction or changes trail. along = metres from start (same measure as snapToLine)
function maneuvers(g,edges,s){
  const K=a=>Math.cos(a[0]*Math.PI/180)*111320,dist=(a,b)=>Math.hypot((b[1]-a[1])*K(a),(b[0]-a[0])*110540);
  const brg=(a,b)=>(Math.atan2((b[1]-a[1])*K(a),(b[0]-a[0])*110540)*180/Math.PI+360)%360;
  const back=(geo,m)=>{let d=0;for(let i=geo.length-1;i>0;i--){d+=dist(geo[i],geo[i-1]);if(d>=m)return geo[i-1]}return geo[0]};
  const fwdp=(geo,m)=>{let d=0;for(let i=1;i<geo.length;i++){d+=dist(geo[i-1],geo[i]);if(d>=m)return geo[i]}return geo[geo.length-1]};
  const out=[];let u=s,d=0,prev=null;
  for(const ei of edges){const e=g.edges[ei],fwd=e.a===u,geo=fwd?e.geom:[...e.geom].reverse();
    if(prev){const nm=e.name||null,pn=prev.e.name||null,at=geo[0],inb=brg(back(prev.geo,35),at),tn=x=>((brg(at,x)-inb+540)%360)-180;
      const turn=tn(fwdp(geo,35));
      // other ways out of this junction (not where we came from, not where we go)
      const alts=g.adj[u].filter(id=>id!==ei&&g.edges[id]!==prev.e).map(id=>{const o=g.edges[id],og=o.a===u?o.geom:[...o.geom].reverse();return tn(fwdp(og,35))});
      const straightest=alts.every(t=>Math.abs(t)>Math.abs(turn)+12);
      if(alts.length&&!straightest){const keep=Math.abs(turn)<30?(alts.some(t=>t<turn)?'right':'left'):null;out.push({along:d,turn:Math.round(turn),keep,name:nm,kind:e.kind,diff:e.diff,at})}
      else if(nm&&nm!==pn)out.push({along:d,turn:Math.round(turn),name:nm,kind:e.kind,diff:e.diff,at,soft:true});
      else if(!alts.length&&Math.abs(turn)>=100)out.push({along:d,turn:Math.round(turn),name:nm,kind:e.kind,diff:e.diff,at,bend:true});}
    for(let i=1;i<geo.length;i++)d+=dist(geo[i-1],geo[i]);
    prev={e,geo};u=fwd?e.b:e.a}
  // merge cues closer than 25 m (tiny connector segments): keep the later name, sum the turn
  const m=[];for(const c of out){const l=m[m.length-1];if(l&&c.along-l.along<25){l.turn=Math.max(-180,Math.min(180,l.turn+c.turn));l.name=c.name||l.name;l.kind=c.kind;l.soft=l.soft&&c.soft;l.keep=l.keep||c.keep}else m.push({...c})}
  return m.concat([{along:d,turn:0,arrive:true,at:prev?prev.geo[prev.geo.length-1]:null}]);
}
const turnWord=(t,keep)=>{const a=Math.abs(t),s=t<0?'left':'right';if(keep)return 'Keep '+keep;return a<25?'Continue':a<60?'Bear '+s:a<135?'Turn '+s:'Sharp '+s};
const api={maneuvers,turnWord,goodNode,snapToLine,orderedLine,RIGS,SPEED,BUILDS,DIFF,factor,decode,legal,ok,route,nearestNode,reach,loops,tally,profile,gpx};
if(typeof module!=='undefined')module.exports=api;else root.OffroadRouter=api;
})(this);
