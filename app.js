import * as maplibregl from './vendor/maplibre-gl.mjs';
const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const norm=s=>s.normalize('NFKD').toLowerCase().replace(/[æðþœ]/g,c=>({æ:'ae',œ:'oe'})[c]||'th').replace(/[^a-z0-9 ]/g,''), key=s=>norm(s).replace(/ /g,''), fmt=n=>n.toLocaleString('en-GB');
const DOTS=/^(?:(?:[.…·]\s*){3,},?\s*)+/;
const S={q:'',tab:'place',county:'',topic:'',vol:'',inview:false,sound:false,sel:-1,limit:60};
let P=[],M,DD=[],AT=new Map();      // P: places. AT: place key, as BDF.clapham, to its number in P

/* ---- map ---- */
const BASES=[
  {id:'osm',name:'Modern (OpenStreetMap)',tiles:['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],max:19,min:0,at:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'},
  {id:'nls',name:'Ordnance Survey six-inch, c. 1900',tiles:['https://mapseries-tilesets.s3.amazonaws.com/os/6inchsecond/{z}/{x}/{y}.png'],max:17,min:10,under:'osm',at:'Six-inch map: <a href="https://maps.nls.uk/">National Library of Scotland</a> (CC BY-NC-SA)'}];
const PM=new pmtiles.Protocol(); maplibregl.addProtocol('pmtiles',PM.tile);
/* The plain map is never offered: it stands in when a map service does not answer. Its tiles are pieces of one 81 MB file on GitHub Pages, whose machines tag the same file differently; a browser holding a piece under one tag can then be sent the whole file. So the pieces are not cached, and a reply that is not the piece asked for is dropped and asked for again */
const FB='https://docuracy.github.io/britain-basemap/gb-z12.pmtiles', piece={getKey:()=>FB,async getBytes(from,size,signal){let why; for(let i=0;i<4;i++){const c=new AbortController(),stop=()=>c.abort(); signal?.addEventListener('abort',stop);
    try{const a=await fetch(FB,{headers:{Range:`bytes=${from}-${from+size-1}`},cache:'no-store',signal:c.signal}); if(a.status===206)return{data:await a.arrayBuffer()}; why='status '+a.status; c.abort()}catch(e){if(signal?.aborted)throw e; why=e.message}finally{signal?.removeEventListener('abort',stop)}
    await new Promise(z=>setTimeout(z,300*2**i))} throw new Error('plain map: '+why)}};
// The map opens on the whole of Britain, goes out at most one level further, and cannot be moved until no part of Britain is in it.
// LAND, from site/land.py: for each tenth of a degree of latitude, the stretches of longitude that are land. The view is moved as little as will bring one stretch into it, a fifth of its width and height from the edge.
const LAND=[[498,-646,-631],[499,-645,-624,-526,-514],[500,-577,-504],[501,-572,-491],[502,-558,-475,-407,-364],[503,-524,-348],[504,-517,-347],[505,-504,-344,-252,-241,-212,-195,-133,-118],[506,-484,-302,-273,-192,-159,-107],[507,-470,-43,-10,34],[508,-457,73],[509,-459,98],[510,-454,124],[511,-470,-465,-426,141],[512,-470,-468,-426,141],[513,-360,145],[514,-375,95],[515,-495,-492,-434,101],[516,-529,-467,-436,109],[517,-570,119],[518,-542,130],[519,-539,144],[520,-513,158],[521,-479,162],[522,-439,165],[523,-417,173],[524,-411,177],[525,-416,176],[526,-416,175],[527,-481,-447,-417,170],[528,-482,158],[529,-465,139],[530,-440,37],[531,-453,37],[532,-469,35],[533,-470,29],[534,-461,-427,-325,23],[535,-317,15],[536,-310,15],[537,-311,7],[538,-311,-5],[539,-307,-15],[540,-326,-16],[541,-341,-7],[542,-349,-26],[543,-349,-40],[544,-362,-45],[545,-364,-66],[546,-498,-436,-363,-102],[547,-504,-389,-357,-118],[548,-520,-131],[549,-521,-134],[550,-517,-140],[551,-505,-148],[552,-581,-554,-513,-151],[553,-581,-552,-485,-153],[554,-580,-508,-477,-157],[555,-634,-616,-572,-506,-474,-160],[556,-662,-160],[557,-662,-177],[558,-651,-202],[559,-634,-213],[560,-635,-251],[561,-632,-254],[562,-649,-257],[563,-650,-258],[564,-699,-680,-649,-269],[565,-701,-250],[566,-668,-243],[567,-775,-761,-646,-232],[568,-773,-749,-632,-220],[569,-758,-734,-669,-216],[570,-756,-718,-662,-207],[571,-744,-718,-655,-204],[572,-746,-719,-649,-200],[573,-743,-718,-678,-185],[574,-745,-715,-679,-177],[575,-776,-706,-674,-176],[576,-772,-701,-663,-614,-582,-182],[577,-858,-851,-777,-768,-743,-685,-644,-629,-583,-382,-350,-324,-297,-278,-212,-207],[578,-865,-849,-726,-664,-582,-377],[579,-729,-634,-565,-387],[580,-727,-636,-548,-368],[581,-714,-619,-544,-348],[582,-765,-756,-711,-611,-541,-325],[583,-693,-616,-521,-307],[584,-661,-617,-515,-305],[585,-629,-622,-512,-304],[586,-502,-477,-403,-289],[587,-337,-291],[588,-344,-267],[589,-353,-262],[590,-339,-249],[591,-337,-249],[592,-308,-234],[593,-307,-234],[595,-170,-159],[598,-146,-125],[599,-147,-116],[600,-152,-113],[601,-213,-204,-167,-100],[602,-182,-101],[603,-185,-80],[604,-169,-72],[605,-167,-76],[606,-149,-75],[607,-114,-76],[608,-98,-73]].flatMap(([y,...q])=>q.flatMap((a,k)=>k%2?[]:[[y/10,y/10+.1,a/100,Math.max(q[k+1]/100,a/100+.02)]])),BRITAIN=[[-7.7,49.85],[1.8,60.87]],
  mx=x=>(x+180)/360,my=y=>(1-Math.asinh(Math.tan(y*Math.PI/180))/Math.PI)/2,box=()=>{const m=$('#map');return[m.clientWidth||800,m.clientHeight||600]},
  minZ=()=>{const [w,h]=box(),[[a,b],[c,d]]=BRITAIN;return Math.log2(Math.min(Math.max(w-40,80)/(mx(c)-mx(a)),Math.max(h-80,80)/(my(b)-my(d)))/512)-1},
  hold=(at,z)=>{z=Math.min(17,Math.max(minZ(),z??0));const k=512*2**z,[w,h]=box(),X=mx(at.lng)*k,Y=my(Math.max(-85,Math.min(85,at.lat)))*k;let best;
    for(const [s,n,l,r] of LAND){const x=Math.max(mx(l)*k-.3*w,Math.min(mx(r)*k+.3*w,X)),y=Math.max(my(n)*k-.3*h,Math.min(my(s)*k+.3*h,Y)),d=(x-X)**2+(y-Y)**2;if(!best||d<best[0])best=[d,x,y]}
    if(best[0]<1e-6)return{center:at,zoom:z};
    return{center:new maplibregl.LngLat(best[1]/k*360-180,Math.atan(Math.sinh(Math.PI*(1-2*best[2]/k)))*180/Math.PI),zoom:z}};
const map=new maplibregl.Map({container:'map',style:{version:8,glyphs:'https://docuracy.github.io/britain-basemap/fonts/{fontstack}/{range}.pbf',sources:{},layers:[{id:'bg',type:'background',paint:{'background-color':'#e9ebe6'}}]},bounds:BRITAIN,transformConstrain:hold,renderWorldCopies:false,fitBoundsOptions:{padding:{top:20,left:20,right:20,bottom:60}},maxZoom:17,dragRotate:false,pitchWithRotate:false});
map.touchZoomRotate.disableRotation(); map.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-right'); map.addControl(new maplibregl.ScaleControl({unit:'metric'})); if(innerWidth<821)map.once('idle',()=>document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
let base='osm',fbReady=null; const seen={osm:0,nls:0},errs={osm:0,nls:0},dead={},timer={};
function notice(t){const n=$('#notice');n.textContent=t;n.hidden=!t}
function loadFallback(){return fbReady??=(async()=>{const pm=new pmtiles.PMTiles(piece); await pm.getHeader(); PM.add(pm); const st=await(await fetch('britain-basemap.style.json')).json();map.addSource('fb',st.sources.protomaps);
  for(const l of st.layers)if(l.type!=='background')map.addLayer({...l,id:'fb-'+l.id,source:'fb',layout:{...(l.layout||{}),visibility:'none'}},'heat');})().catch(e=>{fbReady=null;throw e})}
async function setBase(id){
  base=id; const real=id==='nls'?['nls',dead.osm?'fb':'osm']:[dead[id]?'fb':id];
  if(real.includes('fb'))try{await loadFallback()}catch{notice('The base maps cannot be loaded. The points still work.')}
  if(base!==id)return;
  for(const b of ['osm','nls'])map.setLayoutProperty(b,'visibility',real.includes(b)?'visible':'none');
  for(const l of map.getStyle().layers)if(l.id.startsWith('fb-'))map.setLayoutProperty(l.id,'visibility',real.includes('fb')?'visible':'none');
  document.querySelectorAll('#bases input').forEach(i=>i.checked=i.value===id); if(id==='nls'&&map.getZoom()<10)notice('Zoom in to see the six-inch map.');else if(!dead[id]&&!real.includes('fb'))notice('');
  document.body.dataset.base=real.join('+'); watch(real[0])}
/* a tile source that gives errors, or nothing at all in 8 seconds, is replaced by the plain map kept on GitHub */
function watch(b){if(b==='fb'||seen[b]||dead[b]||timer[b]||map.getZoom()<(b==='nls'?10:0))return;timer[b]=setTimeout(()=>{if(!seen[b])die(b)},8000)}
function die(b){if(dead[b]||seen[b])return;dead[b]=true;const n=BASES.find(x=>x.id===b).name;if(base===b||base==='nls')setBase(b==='nls'?'osm':base).then(()=>fbReady===null&&dead.osm||notice(`${n} is not loading. Showing ${b==='nls'&&!dead.osm?'the modern map':'a plainer map'} instead.`))}
map.on('error',e=>{const b=e.sourceId;if(b in errs){if(!seen[b]&&++errs[b]>=3)die(b)}else if(e.error&&!/abort/i.test(e.error.message))console.warn(e.error.message)});
map.on('data',e=>{if(e.dataType==='source'&&e.tile&&e.sourceId in seen&&e.tile.state==='loaded')seen[e.sourceId]++});
map.on('zoomend',()=>{if(base==='nls'){if(map.getZoom()>=10&&!dead.nls)notice('');watch('nls')}});
/* a marker grows with the number of mentions, slowly: ten times the mentions is about half as wide again */
const BY=(...v)=>['interpolate',['linear'],['get','z'],...[1,5,25,100,500].flatMap((n,i)=>[n,v[i]])],GROW=BY(.7,1,1.45,1.9,2.5),GR_=r=>['*',r,GROW],SORT={'circle-sort-key':['-',0,['get','z']]};
const COL='#b4541a', R=(a,b,c)=>['interpolate',['linear'],['zoom'],5,a,9,b,14,c];
/* what is drawn at each zoom: up to Z1 a heatmap of index entries, up to Z2 numbered clusters that fan out, then every point with its name. A search that finds FEW places or fewer has points throughout */
const Z1=7.5,Z2=10.5,FEW=150,HEAT=['rgba(240,230,190,0)','#f3dfa2','#eab464','#d97b3a','#b0412f','#6f1d3a'];
/* The heat is scaled to what is on the map, so that it neither fills up as volumes are added nor fades in a narrow search: at each zoom the densest 2% of the ground that has places takes the darkest colour.
   HR: zoom, radius in pixels. .2785 r² is the sum of MapLibre's kernel over its circle */
const HR=[[4,5],[5,7],[6,12],[7,19],[Z1+.5,26]];
function heat(ix,w){const X=[]; for(const [z,r] of HR){const k=512*2**z/360,g=new Map(); let i=0;
    for(const n of ix){const [x,y]=P[n].pt,my=Math.log(Math.tan(Math.PI/4+y*Math.PI/360))*180/Math.PI,c=Math.floor(x*k/r)+','+Math.floor(my*k/r); g.set(c,(g.get(c)||0)+w[i++])}
    const v=[...g.values()].sort((a,b)=>a-b); X.push(z,1/Math.max(.2785*v[Math.floor((v.length-1)*.98)],.3))}
  map.setPaintProperty('heat','heatmap-intensity',['interpolate',['exponential',2],['zoom'],...X])}
let few=false,fan=null;      // fan: the cluster that is open
const mapReady=new Promise(res=>map.once('load',()=>{
  for(const b of BASES){map.addSource(b.id,{type:'raster',tiles:b.tiles,tileSize:256,maxzoom:b.max,minzoom:b.min,attribution:b.at});map.addLayer({id:b.id,type:'raster',source:b.id,layout:{visibility:'none'},paint:b.id==='osm'?{'raster-saturation':-.6,'raster-opacity':.75}:{}})}
  map.addSource('places',{type:'geojson',data:{type:'FeatureCollection',features:[]},attribution:'Points: <a href="https://docuracy.github.io/CAMPOP-Places/">CAMPOP Places</a> (CC BY 4.0); <a href="https://historicplacenames.rcahmw.gov.uk">RCAHMW</a> (OGL 3.0); <a href="https://www.ordnancesurvey.co.uk/products/os-open-names">OS Open Names</a> (OGL 3.0); six-inch map labels (CC0)'});
  map.addSource('groups',{type:'geojson',data:{type:'FeatureCollection',features:[]},cluster:true,clusterRadius:46,clusterMaxZoom:Math.ceil(Z2),clusterProperties:{e:['+',['get','e']]}});
  map.addLayer({id:'heat',type:'heatmap',source:'places',maxzoom:Z1+.5,paint:{'heatmap-weight':['get','w'],'heatmap-radius':['interpolate',['exponential',2],['zoom'],...HR.flat()],
    'heatmap-color':['interpolate',['linear'],['heatmap-density'],...HEAT.flatMap((c,i)=>[[0,.05,.25,.48,.74,1][i],c])],'heatmap-opacity':['interpolate',['linear'],['zoom'],Z1-.3,.85,Z1+.5,0]}});
  map.addLayer({id:'singles',type:'circle',source:'groups',minzoom:Z1,maxzoom:Z2,filter:['!',['has','point_count']],layout:SORT,paint:{'circle-radius':GR_(4.2),'circle-color':COL,'circle-stroke-color':'#fff','circle-stroke-width':1.2}});
  map.addLayer({id:'clusters',type:'circle',source:'groups',minzoom:Z1,maxzoom:Z2,filter:['has','point_count'],paint:{'circle-radius':['interpolate',['linear'],['get','point_count'],2,11,20,16,100,22,400,28],'circle-color':'#3d4a57','circle-opacity':.88,'circle-stroke-color':'#fff','circle-stroke-width':1.5}});
  map.addLayer({id:'cluster-n',type:'symbol',source:'groups',minzoom:Z1,maxzoom:Z2,filter:['has','point_count'],layout:{'text-field':['to-string',['get','point_count']],'text-font':['Noto Sans Medium'],'text-size':12,'text-allow-overlap':true,'text-ignore-placement':true},paint:{'text-color':'#fff'}});
  map.addLayer({id:'places',type:'circle',source:'places',minzoom:Z2,layout:SORT,paint:{'circle-radius':R(GR_(1.8),GR_(3.8),GR_(5.5)),'circle-color':COL,'circle-opacity':.85,'circle-stroke-color':'#fff','circle-stroke-width':R(.2,1,1.5)}});
  map.addLayer({id:'sel',type:'circle',source:'places',filter:['==',['get','i'],-1],paint:{'circle-radius':R(['+',3,GR_(3)],['+',3.5,GR_(3.8)],['+',4,GR_(5.5)]),'circle-color':COL,'circle-stroke-color':'#111','circle-stroke-width':2.5}});
  map.addSource('cands',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
  map.addLayer({id:'cands',type:'circle',source:'cands',paint:{'circle-radius':R(5,8,11),'circle-color':'#fff','circle-opacity':.55,'circle-stroke-color':'#7a2e8e','circle-stroke-width':2.5}});
  map.addLayer({id:'cand-names',type:'symbol',source:'cands',layout:{'text-field':['get','n'],'text-font':['Noto Sans Medium'],'text-size':12,'text-anchor':'bottom','text-offset':[0,-.9],'text-allow-overlap':true},paint:{'text-color':'#5d1f6e','text-halo-color':'#fff','text-halo-width':1.8}});
  map.addLayer({id:'names',type:'symbol',source:'places',minzoom:Z2,layout:{'text-field':['get','n'],'text-font':['Noto Sans Medium'],'text-size':12,'text-anchor':'top','text-offset':BY(...[.45,.55,.75,.95,1.2].map(y=>['literal',[0,y]])),'text-optional':true},paint:{'text-color':'#1b1d22','text-halo-color':'#fff','text-halo-width':1.6}});
  map.addSource('fan',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
  map.addLayer({id:'fan-legs',type:'line',source:'fan',filter:['==',['geometry-type'],'LineString'],paint:{'line-color':'#3d4a57','line-width':1.2}});
  map.addLayer({id:'fan',type:'circle',source:'fan',filter:['==',['geometry-type'],'Point'],paint:{'circle-radius':BY(4,5,6.5,7.5,8.5),'circle-color':COL,'circle-stroke-color':'#fff','circle-stroke-width':1.5}});
  map.addLayer({id:'fan-names',type:'symbol',source:'fan',filter:['==',['geometry-type'],'Point'],layout:{'text-field':['get','n'],'text-font':['Noto Sans Medium'],'text-size':12,'text-anchor':['get','a'],'text-offset':['match',['get','a'],'left',['literal',[.8,0]],['literal',[-.8,0]]],'text-allow-overlap':true},paint:{'text-color':'#1b1d22','text-halo-color':'#fff','text-halo-width':1.8}});
  const top=e=>map.queryRenderedFeatures(e.point,{layers:['fan','fan-names','places','singles','clusters']})[0];
  map.on('click',e=>{const f=top(e);if(!f)return fold();if(f.layer.id==='clusters')return open_(f);if(f.layer.id==='singles')fold();select(f.properties.i,false)});
  map.on('mousemove',e=>{const f=top(e);map.getCanvas().style.cursor=f?'pointer':'';map.getCanvas().title=f?.layer.id==='clusters'?`${fmt(f.properties.point_count)} places, ${fmt(f.properties.e)} mentions`:f?.properties.z?`${f.properties.n}: ${fmt(f.properties.z)} mention${f.properties.z>1?'s':''}`:''});
  map.on('zoomstart',fold); map.on('zoom',legend); legend();
  map.on('moveend',()=>{if(S.inview&&S.sel<0)render()}); const f=$('#bases');
  for(const b of BASES){const l=document.createElement('label');l.innerHTML=`<input type="radio" name="base" value="${b.id}"> ${esc(b.name)}`;l.firstChild.onchange=()=>setBase(b.id);f.append(l)}
  setBase('osm');res()}));

/* a cluster of up to 24 places fans out, each with its name; a larger one is zoomed into until it divides */
const fade=on=>{map.setPaintProperty('clusters','circle-opacity',on?.22:.88);map.setPaintProperty('clusters','circle-stroke-opacity',on?.3:1);map.setPaintProperty('cluster-n','text-opacity',on?.3:1);map.setPaintProperty('singles','circle-opacity',on?.3:1)};
function fold(){if(fan!==null){fan=null;fade(false);map.getSource('fan').setData({type:'FeatureCollection',features:[]})}}
async function open_(f){
  const src=map.getSource('groups'),id=f.properties.cluster_id,n=f.properties.point_count,at=f.geometry.coordinates,was=fan; fold(); if(was===id)return;
  if(n>24){map.easeTo({center:at,zoom:Math.min(await src.getClusterExpansionZoom(id),Z2+.3)});return}
  const L=(await src.getClusterLeaves(id,n,0)).sort((a,b)=>a.properties.n.localeCompare(b.properties.n)),c=map.project(at),half=Math.ceil(n/2),o=[]; fan=id; fade(true);
  L.forEach((l,j)=>{const right=j<half,k=right?j:n-1-j,m=right?half:n-half,rise=Math.max(20,(m-1)*9),y=m>1?-rise+2*rise*(right?k:m-1-(j-half))/(m-1):0,x=(right?1:-1)*(34+34*Math.sqrt(Math.max(0,1-(y/(rise+8))**2))),q=map.unproject([c.x+x,c.y+y]).toArray();
    o.push({type:'Feature',properties:{},geometry:{type:'LineString',coordinates:[at,q]}},{type:'Feature',properties:{...l.properties,a:right?'left':'right'},geometry:{type:'Point',coordinates:q}})});
  map.getSource('fan').setData({type:'FeatureCollection',features:o})}
/* the page notes what is on the map at this zoom: heat, clusters or points */
function legend(){const z=map.getZoom();document.body.dataset.show=few||z>=Z2?'points':z<Z1?'heat':'clusters'}

/* ---- data (what each file holds is said at the top of build.py) ---- */
const files=new Map();      // the last 600 files asked for
function get(f,h){const u=`data/${f}.json`+(h?'?v='+h:'');let r=files.get(u);files.delete(u);
  const ask=()=>fetch(u,h?{}:{cache:'no-cache'}); r??=ask().catch(()=>new Promise(o=>setTimeout(o,700)).then(ask)).then(r=>{if(!r.ok)throw Error(f+' '+r.status);return r.json()}).catch(e=>{files.delete(u);throw e});
  files.set(u,r); if(files.size>600)files.delete(files.keys().next().value); return r}
const A64='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_',C64=new Uint8Array(128);[...A64].forEach((c,i)=>C64[c.charCodeAt(0)]=i);
function nums(s,f){for(let j=0,n=0,b=1;j<s.length;j++){const c=C64[s.charCodeAt(j)];n+=(c&31)*b;if(c>31)b*=32;else{f(n);n=0;b=1}}}
function unpack(s,f){if(s[0]==='!'){for(let j=1;j<s.length;j++)for(let c=C64[s.charCodeAt(j)],i=(j-1)*6;c;c>>=1,i++)if(c&1)f(i)}else{let p=-1;nums(s,d=>f(p+=d+1))}}
const pkey=(c,n)=>c+'.'+n.toLowerCase().replace(/[^a-z]/g,'');
const parts=d=>Promise.all(Array.from({length:M.parts},(_,i)=>get(`${d}/${i}`,M.h)));
let P0=0,spelt=null;      // resolves when the old spellings are here
const ready=(async()=>{
  M=await get('meta'); let at=0; for(const v of M.volumes){v.at=at;at+=v.n} M.segments.forEach((s,i)=>{s.i=i;s.vols=M.volumes.slice(i*M.seg,(i+1)*M.seg);s.at=s.vols[0].at});
  const [all,dom]=await Promise.all([parts('places'),M.sources.length?get('sources',M.h):0]);
  let i0=0;for(const [n,c,x,y,f,t,e] of all){n.forEach((_,i)=>{const k=pkey(c[i],n[i]);AT.set(k,P.length);P.push({n:n[i],c:c[i],k,pt:x[i]||y[i]?[x[i]/1e5,y[i]/1e5]:0,camp:f[i]&1,unsure:f[i]&2,cand:f[i]&4,part:f[i]&8,lead:i0+i,same:[],dd:[],may:[],topics:t[i],e:e[i],s:[],w:''})});i0+=n.length}
  P0=P.length; if(dom)addSources(dom); legend();
  UNSURE=P.filter(p=>p.unsure&&!p.part).length;
  // places that are probably one (groups.json) are shown together, under the first of them; the records stay separate
  spelt=Promise.all([parts('spellings'),get('groups',M.h)]).then(([a,g])=>{a.flat().forEach((s,i)=>{const p=P[i];p.s=s?s.split('\n'):[];p.w='|'+[p.n,...p.s].map(key).join('|')});
    DD.forEach(d=>{if(d.lv===2)spell(P[d.to],d)});
    for(const [l,...o] of g)for(const m of o){const a=P[l],b=P[m];b.lead=l;a.same.push(m);a.w+=b.w;a.e+=b.e;a.topics|=b.topics;a.dd.push(...b.dd);a.may.push(...b.may);a.s.push(...[b.n,...b.s].filter(x=>x!==a.n&&!a.s.includes(x)))}}); spelt.catch(()=>{});
  aboutVolumes();
  const n={};P.forEach(p=>{if(p.c&&!p.part)n[p.c]=(n[p.c]||0)+1});
  for(const [c,t] of Object.entries(M.counties).sort((a,b)=>a[1].localeCompare(b[1])))$('#county').add(new Option(`${t} (${n[c]||0})`,c));
  M.topics.forEach((t,i)=>$('#topic').add(new Option(t,i)));
  $('#vol').options[0].text=`All ${M.volumes.length}`; for(const [t,a] of series()){const g=document.createElement('optgroup');g.label=t;a.forEach(v=>g.append(new Option(v.short,M.volumes.indexOf(v))));$('#vol').add(g)} if(M.sound){$('#sound-mb').textContent=`(fetches ${MB()} MB the first time)`}else $('#sound').closest('label').remove(); $('#vol').options[0].after(...M.sources.map((x,i)=>new Option(x.title,'s'+i)));
  readHash(); await mapReady; const sel=S.sel; render(); if(sel>=0)select(sel,true);
  spelt.then(()=>{if(S.sel<0&&S.tab==='place'&&!S.q)render()}).catch(()=>{});
})().catch(e=>{console.error(e);$('#count').textContent='The index could not be loaded. Please reload the page.'});
/* Domesday Book and the Taxatio. A place that is probably one of ours is shown with it; one that is not, with the same place in an earlier source, or as a place of its own */
const spell=(p,d)=>{const s=d.s.filter(x=>x!==p.n&&!p.s.includes(x)); p.s.push(...s); p.w+=s.map(x=>'|'+key(x)+(/V/.test(x)?'|'+key(x.replace(/V/g,'U')):'')).join('')};      // V is also U: SVTONE
function addSources([n,c,x,y,to,lv,g,e,s,src]){const at=[],seen={},once=k=>(seen[k]=(seen[k]||0)+1)>1?'-'+seen[k]:'';n.forEach((_,j)=>{const d={n:n[j],to:to[j],lv:lv[j],g:g[j],e:e[j],s:s[j]?s[j].split('\n'):[],src:src[j]},pt=x[j]||y[j]?[x[j]/1e5,y[j]/1e5]:0; DD.push(d); d.at=()=>at[j];
  if(d.lv===2||d.lv===4){at[j]=d.lv===2?d.to:at[d.to];const p=P[at[j]];p.dd.push(j);p.e+=d.e;if(!p.pt&&!p.cand&&pt){p.pt=pt;p.dom=d.src+1}if(d.lv===4&&p.only)spell(p,d)}
  else{const i=at[j]=P.length,p={n:d.n,c:c[j],k:'1086.'+j,only:pt?pt.map(v=>v.toFixed(3)).join(','):M.sources[d.src].id+once(c[j]+key(d.n)+d.src),pt,dom:d.src+1,lead:i,same:[],dd:[j],may:[],topics:0,e:d.e,s:[],w:'|'+key(d.n)}; spell(p,d); P.push(p); if(d.lv){p.may.push([d.to,d.lv,d.src]);P[d.to].may.push([i,d.lv,d.src])}}})}
function series(){const o=new Map();M.volumes.forEach(v=>{const t=v.short.replace(/\s*\d.*$/,'');o.has(t)||o.set(t,[]);o.get(t).push(v)});o.forEach(a=>a.sort((x,y)=>x.from_-y.from_));return o}
function aboutVolumes(){const n=M.volumes.length;document.querySelectorAll('.nvol').forEach(x=>x.textContent=n);$('#years').textContent=`${Math.min(...M.volumes.map(v=>v.from_))} to ${Math.max(...M.volumes.map(v=>v.to))}`;document.querySelectorAll('#sources [data-n]').forEach(x=>{const s=M.sources?.find(s=>s.id===x.dataset.n);x.textContent=(s?s.places:x.dataset.n==='rolls'?P.filter(p=>!p.only&&!p.part&&!p.unsure).length:0).toLocaleString('en-GB')});$('#scans').textContent=[...new Set(M.volumes.map(v=>v.hathi?'HathiTrust':'Internet Archive'))].join(' and ');
  $('#volumes').innerHTML=[...series()].map(([t,a])=>`<details${n>12?'':' open'}><summary>${esc(t)} (${a.length})</summary><ul>${a.map(v=>`<li>${esc(v.title)}</li>`).join('')}</ul></details>`).join('')}

/* ---- search ---- */
function lev(a,b,max){if(Math.abs(a.length-b.length)>max)return 99;let p=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){let c=[i],lo=i;for(let j=1;j<=b.length;j++){c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]!==b[j-1]));if(c[j]<lo)lo=c[j]}if(lo>max)return 99;p=c}return p[b.length]}
function rank(p,q){if(!p.w.includes(q.length>2?q:'|'+q))return 9;let r=9;p.w.slice(1).split('|').forEach((x,i)=>{const s=i?1:0;if(x===q)r=Math.min(r,s);else if(x.startsWith(q))r=Math.min(r,2+s);else if(q.length>2&&x.includes(q))r=Math.min(r,4+s)});return r}
let HEARD=null,near=false,UNSURE=0;      // names given with nothing to show that they are places
const segOf=v=>M.segments[Math.floor(v/M.seg)], volOf=i=>{let a=0,b=M.volumes.length-1;while(a<b){const m=(a+b+1)>>1;if(M.volumes[m].at<=i)a=m;else b=m-1}return a};
/* the place of every entry of a volume, as numbers in P, or -1 */
const PV=new Map();
function placesOf(v){const V=M.volumes[v];if(!PV.has(v))PV.set(v,get('v/'+V.id,V.h).then(d=>{const o=new Int32Array(V.n),ix=d.p.map(k=>AT.get(k)??-1);let i=0,n=0,last=0;nums(d.e,c=>{if(c)last=c===1?n++:c===2?last:c-3;o[i++]=c?ix[last]:-1});return o}).catch(e=>{PV.delete(v);throw e}));return PV.get(v)}
/* one segment's entries that have a word beginning with x: 2 where it is the entry's first word, 1 where it comes later, else 0. With exact, only the word x itself */
async function hits(s,x,exact){
  const o=new Uint8Array(s.n),put=t=>{const [a,b]=t.split('|');unpack(a,i=>o[i]||=1);if(b)unpack(b,i=>o[i]=2)},wide=!exact&&s.wide.includes(x),w=wide?x+'*':x,from=Math.max(0,s.first.findLastIndex(f=>f<=w));
  let to=from; if(!exact&&!wide)while(to+1<s.first.length&&s.first[to+1].startsWith(x))to++;
  for(const d of await Promise.all(Array.from({length:to-from+1},(_,j)=>get(`w/${s.i}/${from+j}`,s.h)))){if(exact||wide){if(Object.hasOwn(d,w))put(d[w])}else for(const k in d)if(k.startsWith(x)&&!k.endsWith('*'))put(d[k])}
  return o}
const other=()=>/^s\d+$/.test(S.vol)?{...M.sources[+S.vol.slice(1)],i:+S.vol.slice(1)}:null;      // one of the other sources, chosen as a volume
/* 'Sounds like': sound.js, loaded only when it is asked for */
let ear=null,EARS=new Map(),earN=0; const MB=()=>Math.round((M.sound.vectors.reduce((a,x)=>a+x[2],0)+M.sound.names[2]+8472929+2183265+13479978)/1e6);
function listen(){return ear??=new Promise((yes,no)=>{const w=new Worker('sound.js',{type:'module'});w.onmessage=({data:d})=>{if(d.type==='progress'){if(S.sound)say_(d.part<1?`Fetching the sounds of names: ${Math.round(d.part*100)}%`:'Preparing the sounds of names…')}else if(d.type==='ready')yes(w);else if(d.type==='found'){EARS.get(d.id)?.[0](d.rows);EARS.delete(d.id)}else{const e=Error(d.error);EARS.get(d.id)?.[1](e);EARS.delete(d.id);no(e)}};w.onerror=e=>no(Error(e.message||'the sound search did not start'));w.postMessage({type:'load',cfg:M.sound})}).catch(e=>{ear=null;throw e})}
/* the places whose names, old or new, sound like q: place -> [likeness, the name that did]. Best first */
async function sounds(q,pass,limited){const w=await listen(); let ok=null; if(limited){ok=new Uint8Array(P0+DD.length);for(let i=0;i<P0;i++)ok[i]=pass(P[i].lead);DD.forEach((d,j)=>{const i=d.at();ok[P0+j]=pass(P[i].lead)})}
  const rows=await new Promise((y,n)=>{const id=++earN;EARS.set(id,[y,n]);w.postMessage({type:'find',id,q,ok})}), o=new Map(); for(const [n,s,at] of rows)for(const x of at){const i=P[x<P0?x:DD[x-P0].at()].lead;if(!o.has(i)&&!P[i].unsure&&pass(i))o.set(i,[s,n])} return o}
async function places(){
  const q=key(S.q),b=S.inview?map.getBounds():null; let inv=null,nr=false; if(q||S.vol!=='')await spelt;
  const so=other(); if(so){inv=new Map();P.forEach((p,i)=>{const n=p.part?0:p.dd.reduce((a,j)=>a+(DD[j].src===so.i?DD[j].e:0),0);if(n)inv.set(i,n)})}
  else if(S.vol!==''){const v=+S.vol,s=segOf(v),[a,t]=await Promise.all([placesOf(v),S.topic===''?0:hits(s,'@t'+S.topic,true)]),d=M.volumes[v].at-s.at;inv=new Map();a.forEach((p,i)=>{if(p>=0&&(!t||t[d+i])){p=P[p].lead;inv.set(p,(inv.get(p)||0)+1)}})}
  const pass=i=>{const p=P[i];return(!S.county||p.c===S.county)&&(!b||p.pt&&b.contains(p.pt))&&(inv?inv.has(i)&&(!so||S.topic===''||p.topics>>S.topic&1):S.topic===''||p.topics>>S.topic&1)};
  const so_=S.sound&&q.length>2?await spelt.then(()=>sounds(S.q,pass,S.county+S.topic+S.vol!==''||S.inview)):null;
  let o=[]; for(let i=0;i<P.length;i++){if(P[i].part||!q&&P[i].unsure)continue;const r=q?rank(P[i],q):0;if(r<9&&pass(i))o.push([r,i])}
  if(so_){const had=new Map(o.map(([r,i])=>[i,r])),t=[...so_.keys()].filter(i=>!(had.get(i)<2)); return{near:false,heard:so_,count:inv??(S.topic===''?null:'places'),ids:[...o.filter(x=>x[0]<2).sort((x,y)=>x[0]-y[0]||P[y[1]].e-P[x[1]].e).map(x=>x[1]),...t,...o.filter(x=>x[0]>=2&&!so_.has(x[1])).sort((x,y)=>x[0]-y[0]||P[y[1]].e-P[x[1]].e).map(x=>x[1])]}}
  if(q.length>3&&!o.length){const m=q.length<6?1:2;for(let i=0;i<P.length;i++)if(!P[i].part&&pass(i)){let d=99;for(const x of P[i].w.slice(1).split('|'))d=Math.min(d,lev(q,x,m));if(d<=m){o.push([10+d,i]);nr=true}}}
  return{near:nr,count:inv??(S.topic===''?null:'places'),ids:o.sort((x,y)=>x[0]-y[0]||(q?0:P[x[1]].n.localeCompare(P[y[1]].n))||P[y[1]].e-P[x[1]].e).map(x=>x[1])}}
/* the entries that fit the search. For each segment, a mark per entry: 0 no, 1 fits and begins with every word, 2 all but one, and so on: the order they are shown in */
let last={};
function entries(){const w=norm(S.q).split(/\s+/).filter(Boolean),id=JSON.stringify([w,S.county,S.topic,S.vol]);if(last.id!==id){const f=find(w);last={id,f};f.catch(()=>{if(last.f===f)last={}})}return last.f}
async function find(w){
  const v=S.vol===''||other()?null:M.volumes[S.vol],f=[S.topic!==''&&'@t'+S.topic,S.county&&'@c'+S.county].filter(Boolean),o={entry:{n:0,seg:[]},person:{n:0,seg:[]},words:w.length}; if(other())return o;
  await Promise.all((v?[segOf(+S.vol)]:M.segments).map(async s=>{
    const [H,...T]=await Promise.all([hits(s,'@h',true),...f.map(x=>hits(s,x,true)),...w.map(x=>hits(s,x))]),e=new Uint8Array(s.n),h=new Uint8Array(s.n),a=v?v.at-s.at:0,b=v?a+v.n:s.n; let ne=0,nh=0;
    for(let i=a;i<b;i++){let r=1;for(let j=0;j<T.length;j++){const t=T[j][i];if(!t){r=0;break}if(j>=f.length&&t<2)r++}if(r){e[i]=r;ne++;if(H[i]){h[i]=r;nh++}}}
    o.entry.seg[s.i]=e;o.person.seg[s.i]=h;o.entry.n+=ne;o.person.n+=nh}));
  return o}
function top(r,words,k){const o=[];for(let m=1;m<=words+1;m++)for(const [j,a] of r.seg.entries())if(a)for(let i=a.indexOf(m);i>=0;i=a.indexOf(m,i+1)){o.push(M.segments[j].at+i);if(o.length>=k)return o}return o}
/* the entries themselves, by number */
async function rows(ids){const c=new Map();for(const i of ids){const v=volOf(i),n=i-M.volumes[v].at,k=Math.floor(n/M.chunk);c.set(v+'/'+k,[v,k])}
  const d=new Map(await Promise.all([...c].map(async([u,[v,k]])=>[u,await get(`e/${M.volumes[v].id}/${k}`,M.volumes[v].h)])));
  return ids.map(i=>{const v=volOf(i),n=i-M.volumes[v].at,[page,text,nos,see,k,who,near]=d.get(v+'/'+Math.floor(n/M.chunk))[n%M.chunk];return{v,page,text,nos,see,who,near:near?near.split('|').map(x=>AT.get(x)??-1).filter(x=>x>=0):[],p:k?AT.get(k)??-1:-1}})}
/* the places that the entries found belong to */
async function placesFound(r){
  await spelt; if(!S.q.trim()&&S.vol==='')return{ids:P.map((_,i)=>i).filter(i=>!P[i].part&&(!S.county||P[i].c===S.county)&&(S.topic===''||P[i].topics>>S.topic&1)),count:S.topic===''?null:'places'};
  const o=new Map(); await Promise.all(M.volumes.map(async(V,v)=>{const s=segOf(v),e=r.entry.seg[s.i],h=r.person.seg[s.i],d=V.at-s.at;if(!e)return;let any=false;for(let i=d;i<d+V.n&&!any;i++)any=e[i]&&!h[i];if(!any)return;
    (await placesOf(v)).forEach((p,i)=>{if(p>=0&&e[d+i]){p=P[p].lead;o.set(p,(o.get(p)||0)+1)}})})); return{ids:[...o.keys()],count:o}}
let turn=0,busy=0; const wait=ms=>new Promise(r=>setTimeout(r,ms));
const badge=(t,n)=>document.querySelector(`#tabs [data-tab=${t}] b`).textContent=n, say_=t=>$('#count').textContent=t;
async function render(){
  if(!P.length)return; const me=++turn,old=()=>me!==turn,tab=S.tab; busy++;
  document.querySelectorAll('#tabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===tab)); for(const x of ['#inview','#sound'])$(x).closest('label').hidden=tab!=='place';
  const slow=setTimeout(()=>{if(!old())say_('Loading…')},250), put=(n,h)=>{if(S.sel<0)$('#results').innerHTML=(h||'<p class="r">Nothing found. Try fewer letters, or another spelling.</p>')+(n>S.limit?'<button type="button" class="more">Show more</button>':'')};
  try{
    const pl=await places(); if(old())return; const l=pl.ids; near=pl.near; HEARD=pl.heard||null; badge('place',fmt(l.length));
    if(tab==='place'){clearTimeout(slow);const m=l.filter(i=>P[i].pt);draw(m,pl.count);const msg=ready=>`${fmt(l.length)} place${l.length===1?'':'s'}, ${fmt(m.length)} on the map${!near&&l.length&&ready?`, with ${fmt(l.reduce((a,i)=>a+1+P[i].s.length,0))} spellings`:''}. Each place is counted once.${near?' No exact match: these are similar spellings.':''}${HEARD?' Those spelt so come first, then those that sound like it.':''}${S.q.trim()?'':` ${fmt(UNSURE)} names that may not be places are left out here, but a search finds them.`}`;say_(msg(false));spelt.then(()=>{if(!old())say_(msg(true))});put(l.length,l.slice(0,S.limit).map(card).join(''))}
    const sum=k=>M.volumes.reduce((a,v)=>a+v[k],0); if(tab==='place'&&!norm(S.q).trim()&&S.county+S.topic+S.vol===''){badge('person',fmt(sum('people')));badge('entry',fmt(sum('n')));return}
    if(tab==='place'){badge('person','…');badge('entry','…');await wait(300);if(old())return}      // still typing? Then do not fetch the word index yet
    const r=await entries(); if(old())return; badge('person',fmt(r.person.n));badge('entry',fmt(r.entry.n)); if(tab==='place')return;
    if(other()){clearTimeout(slow);draw([]);say_(`The entries of ${other().name} are listed under their places.`);$('#results').innerHTML='';return}
    const n=r[tab].n,e=await rows(top(r[tab],r.words,S.limit)); if(old())return; clearTimeout(slow);
    put(n,e.map(x=>entry(x,true)).join('')); if(tab==='person'){draw([]);say_(`${fmt(n)} entries for people. One person may have several: we have not sorted them into persons, or mapped them.`);return}
    say_(`${fmt(n)} entries. Loading their places…`); const pf=await placesFound(r); if(old())return; const m=pf.ids.filter(i=>P[i].pt);
    draw(m,pf.count);say_(`${fmt(n)} entries. The map shows the ${fmt(m.length)} places they belong to, where known.`)
  }catch(e){console.error(e);if(!old())say_(S.sound&&!ear?'The search by sound could not start. Untick “Sounds like” to search by spelling.':'Part of the index could not be loaded. Please try again.')}finally{clearTimeout(slow);busy--}}
/* count: how many entries of each place fit the search (a Map); null, all its entries; 'places', not known, so each place counts once */
function draw(ix,count=null){if(!map.getSource('places'))return; fold();
  const E=ix.map(i=>count==='places'?1:count?count.get(i):P[i].e),W=E.map(e=>Math.min(e,250)/10); if(ix.length)heat(ix,W);
  const d={type:'FeatureCollection',features:ix.map((i,j)=>({type:'Feature',properties:{i,n:P[i].n,m:P[i].dom?'d':P[i].camp?'c':'l',e:E[j],w:W[j],z:Math.max(1,(count&&count!=='places'?count.get(i):P[i].e)||1)},geometry:{type:'Point',coordinates:P[i].pt}}))};
  map.getSource('places').setData(d);map.getSource('groups').setData(d); few=ix.length<=FEW;
  for(const l of ['heat','clusters','cluster-n','singles'])map.setLayoutProperty(l,'visibility',few?'none':'visible'); map.setLayerZoomRange('places',few?0:Z2,24);map.setLayerZoomRange('names',few?6:Z2,24); legend(); map.setFilter('sel',['==',['get','i'],S.sel])}
const co=p=>M.counties[p.c]||p.c||'no county given';
function card(i){const p=P[i],q=key(S.q),hd=HEARD?.get(i);const s=[...p.s];if(q)s.sort((a,b)=>key(b).includes(q)-key(a).includes(q));return `<button type="button" class="r" data-place="${i}"><h3>${esc(p.n)}</h3><span class="co">${esc(co(p))}</span>${hd&&!p.w.split('|').includes(q)?`<span class="hd">Sounds like: ${esc(hd[1])}</span>`:''}${s.length?`<span class="sp">${esc(s.slice(0,8).join(', '))}${s.length>8?' …':''}</span>`:''}${p.pt?'':`<span class="no">${p.unsure?'May not be a place: the index gives only the name':p.cand?'One of several places':'Not on the map'}</span>`}</button>`}
const WHO=['Forename · surname','Other spellings','Title','Office','Occupation','Rank or status','Where held','Presented to','Relatives','Of or in'];
const leaf=(v,p)=>{let d=0;for(const [a,x] of v.shift)if(p>=a)d=x;return p+v.leaf+d}, url=(v,l)=>v.hathi?`https://babel.hathitrust.org/cgi/pt?id=${v.scan}&seq=${l}`:`https://archive.org/download/${v.scan}/page/leaf${l}.jpg`, yearsOf=(v,ns)=>{const a=ns.map(p=>v.years.findLast(x=>p>=x[0])), d=a.filter(x=>x?.[1]), s=[...new Set(d.map(x=>x[1]===x[2]?`${x[1]}`:`${x[1]}–${x[2]}`))].sort();return s.length?`. ${d.length<a.length?'Some of the':'The'} pages cited are dated ${s.join(', ')}`:''}, cited=(v,p)=>{const x=v.texts?.findLast(x=>p>=x[0]);return x?url({scan:x[1]},p+x[2]):url(v,leaf(v,p))}, ln=(h,t,ti)=>`<a href="${h}" target="_blank" rel="noopener" title="${ti}">${t}</a>`;
function linked(e,text){ // the figures at the end become links to the scanned pages
  const v=M.volumes[e.v]; let t=esc(text);
  if(v.numbers==='pages'){const ns=e.nos?e.nos.split(', '):[];let at=t.length;for(const n of ns.slice().reverse()){const k=t.slice(0,at).search(new RegExp(`(?<!\\d)${n.replace('-','-+')}(?!\\d)(?!.*(?<!\\d)${n.replace('-','-+')}(?!\\d))`));if(k<0)continue;const m=t.slice(k).match(/^[\d-]+/)[0],p=parseInt(n);if(p>v.max)continue;const l=ln(cited(v,p),m,`Page ${p} of the calendar (scan)`);t=t.slice(0,k)+l+t.slice(k+m.length);at=k}}
  else t=t.replace(/\(pp?\. ?[^)]*\)/g,s=>s.replace(/\d+/g,n=>+n>99||s.startsWith('(p.')?ln(cited(v,+n),n,`Page ${n} of the calendar (scan)`):n));
  return t}
function entry(e,wrap){const v=M.volumes[e.v],p=e.p>=0&&wrap?P[e.p]:0,to=e.see?e.see.split(/[,;(\[]/)[0]:'';const see=to&&(wrap||key(to)!==key(P[e.p]?.n||''))?` <button type="button" class="link" data-see="${esc(e.see)}">Find ${esc(to)}</button>`:'';
  const w=(e.who||e.near.length)&&wrap?`<dl class="who">${e.who?WHO.map((t,j)=>{let x=j?e.who[j+1]:[e.who[0],e.who[1]].filter(Boolean).join(' · ');if(j===1&&x[0]==='*'){t='Spellings of the family name';x=x.slice(1)}return x?`<dt>${t}</dt><dd>${esc(x)}</dd>`:''}).join(''):''}${e.near.length?`<dt>Places</dt><dd>${[...new Set(e.near.map(i=>P[i].lead))].map(i=>`<button type="button" class="link" data-place="${i}">${esc(P[i].n)}${P[i].c?', '+esc(co(P[i])):''}</button>`).join('; ')}</dd>`:''}</dl>`:'';
  return `<${wrap?'div class="r"':'li'}><p>${linked(e,e.text)}</p>${w}<p class="src">${esc(v.short)}, ${ln(url(v,leaf(v,e.page)),'index p. '+e.page,'The index page (scan)')}${v.numbers==='pages'?(v.years&&e.nos?yearsOf(v,e.nos.split(', ').map(n=>parseInt(n))):''):v.numbers==='volume and page'?'. Numbers are pages; a Roman numeral before them is the volume':(v.id.startsWith('IPM')?'. Numbers are inquisitions, not pages':'. Numbers are entries, not pages')}${p?` · <button type="button" class="link" data-place="${e.p}">${esc(p.n)}${p.c?', '+esc(co(p)):''}</button>`:''}${see}</p></${wrap?'div':'li'}>`}
const HOW={judged:'chosen by a language model from the evidence in the indexes; not checked by a person',ruled:'settled one by one','ruled-near':'a known place close to this one, which is lost or has no point of its own',parish:'the name, inside the parish the index gives','parish-similar':'nearly the same name, inside the parish the index gives',name:'the settlement of this name in the county','longer-name':'the one parish in the county whose name adds to this one','old-spelling':'the index’s heading is an old spelling of this place, according to the English Place-Name Survey','index-spelling':'the old spellings in the index fit this place, according to the English Place-Name Survey','welsh-list':'the one place of this name in the county, according to the List of Historic Place Names of Wales','welsh-list-spelling':'one of the index’s spellings is this place’s, according to the List of Historic Place Names of Wales','near-spelling':'the one name in the county spelt nearly like this','divided-spelling':'chosen from the places below by an old spelling in the index','divided-people':'chosen from the places below because the same people are listed with both','divided-series':'chosen from the places below because the same people are listed with both, in two volumes of the Patent Rolls','divided-neighbours':'chosen from the places below because it is nearest to other places on the same pages','several-neighbours':'chosen from the places below because it is nearest to other places on the same pages'};
const WHY={divided:'the county has no place of just this name, but it has those below. The rolls may mean either, or both before they were told apart',several:'more than one place in the county fits','not-a-settlement':'the entry is for a hundred, forest, river or the like','deep-only':'the English Place-Name Survey has this place, but no open source gives a point'};
const AGREE=['The name is not found as printed, so take more care.','Only one source has the name.','Another source has the same name in the same spot.'];
const FACT=['In','Near','Now called'], say=x=>{const m=x.match(/^(\w+): (.*)$/);return m?(m[1]==='place'||m[1]==='region'||m[1]==='isle'?m[2]:`${m[2]} (${m[1]})`):x};
const SECT=ids=>rows(ids).then(r=>r.map(e=>entry(e)).join(''));
let SEL=null;      // the place that is open: its number, candidates, and entries by volume
/* the entries of Domesday Book and the Taxatio under a place */
const FOLIO=l=>{const m=l.match(/^([GL])DB (\d+)([ab])(\d)?/);return m?`${m[1]==='G'?'Great':'Little'} Domesday, folio ${m[2]}${m[3]==='b'?' verso':''}${m[1]==='G'&&m[4]?`, column ${m[4]}`:''}`:l}, GR=['certain','probable','possible','not known'];
const srcs=p=>[...new Set(p.dd.map(j=>DD[j].src))].sort(),LEAF=(id,n)=>{if(id[1]!=='steps')return +n+id[1]; const s=M.steps[id[0]]; if(s.two)return +n+s.two>>1; let o=s.from_[0][1]; for(const[a,b]of s.from_)if(+n>=a)o=b; return s.lost.includes(+n)?0:+n+o},LINE=(t,id)=>Array.isArray(id)?t.replace(/(, p\. )(.*)$/,(m,a,b)=>a+b.replace(/\d+/g,n=>!LEAF(id,n)?n:ln(id[0].startsWith('hathi:')?`https://babel.hathitrust.org/cgi/pt?id=${id[0].slice(6)}&seq=${LEAF(id,n)}`:`https://archive.org/download/${id[0]}/page/leaf${LEAF(id,n)}.jpg`,n,'The printed page'))):id?.includes('/page/')?ln(`https://archive.org/download/${id}.jpg`,t,'The printed page'):id?.startsWith('deep:')?t:id?.startsWith('valor:')?ln('https://w3id.org/valor/inst/'+encodeURIComponent(id.slice(6)),t,'This entry in the published table of the Valor'):id?ln('https://w3id.org/taxatio/line/'+encodeURIComponent(id),t,'This line in the published table of the Taxatio'):t;
async function others(p){if(!p.dd.length&&!p.may.length)return'';
  const one=async j=>{const d=DD[j],[why,,rolls,ev,E]=(await get('d/'+(j>>7),M.h))[j&127],dom=M.sources[d.src].id==='domesday',nv=M.sources[d.src].id==='nomina',pr=M.sources[d.src].id==='pipe',ch=M.sources[d.src].id==='charters',jo=M.sources[d.src].id==='john',wa=M.sources[d.src].id==='wales',sc=M.sources[d.src].id==='scotland',bk=sc||M.sources[d.src].id==='books',li=M.sources[d.src].id==='lists',row=([s,l,g,,id,h])=>`<tr><td>${s?esc(s):`<small>${dom?'no name at its head':bk?'modern name only':'not named'}</small>`}</td><td>${LINE(esc(FOLIO(l)),id)}${h?`, under “${esc(h)}”`:''}${g!==d.g?` <small>(${GR[g]})</small>`:''}</td></tr>`,named=dom?E:E.filter(e=>e[0]),rest=dom?[]:E.filter(e=>!e[0]),notes=ev.map(x=>x.replace('as linked in the published table of Parochiae','').replace(/^; /,'')).filter(Boolean);
    const first=named.length>12?`<table class="dom">${named.slice(0,8).map(row).join('')}</table><details class="how"><summary>${named.length-8} more</summary><table class="dom">${named.slice(8).map(row).join('')}</table></details>`:named.length?`<table class="dom">${named.map(row).join('')}</table>`:'';
    return `<p class="hu">${d.lv===2||d.lv===4?`Here as <b>${esc(d.n)}</b>: ${esc(why)}. `:''}${dom?`The identification of the Domesday name is ${GR[d.g]}.`:nv?d.g===3?'No modern place was found for it, so it stands under its spelling of 1316.':`Its modern place is ${GR[d.g]}: a program looked for a name like it where the rest of its hundred lies.`:ch?`Its modern place is ${GR[d.g]}: ${d.g===1?'Kemble names it, writing in 1848':'a guess of Kemble’s in 1848, or he gives a name that may fit other places too'}. The spelling is the regular one of his index, not always that of the charter.`:jo?`Its modern place is ${GR[d.g]}: ${d.g===1?'the editor names it, or editors of other rolls give the same spelling to it.':'found by spelling and county, or by spelling alone where only one place is known by it.'}`:bk?`Its modern place is ${GR[d.g]}: ${d.g===1?'the printed index names it.':'found by spelling and county, or by a bare name.'} An index often gives several spellings together, and does not say which of its pages has which.${sc?' Scottish places are sorted by program alone.':''}`:M.sources[d.src].id==='deep'?`Dates and short names of sources are the Survey’s own. ${ln('https://w3id.org/whg-epns/'+E[0][4].slice(5),'The full record','DEEP, the Survey as data')} explains them. Our point for the place is not the Survey’s.`:M.sources[d.src].id==='parishes'?`Its modern place is ${GR[d.g]}: a program linked the line to its parish. These are the names of the 16th to 18th centuries, not medieval ones.`:M.sources[d.src].id==='lewis'?`Its place is ${GR[d.g]}. Lewis wrote in the 1840s: his names lead from the old spellings to the modern ones, and are not medieval.`:li?`Its modern place is ${GR[d.g]}: a program found it by its name, and by where the map or the list puts it.`:wa?`Its modern place is ${GR[d.g]}: ${d.g===1?'the index gives the name in its later form.':'a place of the same name, or once spelt so, in the counties surveyed.'}`:pr?`Its modern place is ${GR[d.g]}: ${d.g===1?'the editors of these rolls name it.':'found by spelling and county.'}`:`Its place is ${GR[d.g]}, as linked in the published table.`}${rolls?' It was found through a spelling in these indexes, so the two do not confirm each other.':''}</p>${first}${rest.length?`<details class="how"><summary>${rest.length} ${bk?rest.length>1?'entries that give':'entry that gives':rest.length>1?'lines that do':'line that does'} ${bk?'only the modern name':'not name it in a form a program could pick out'}</summary><table class="dom">${rest.map(row).join('')}</table></details>`:''}${notes.length?`<details class="how"><summary>${dom||nv||pr||ch||jo||wa||bk||li?'How it was identified':'Churches and places within it'}</summary><ul>${notes.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></details>`:''}`};
  const o=await Promise.all(srcs(p).map(async i=>`<h4>In ${M.sources[i].name}, ${M.sources[i].title.split(', ')[1]}</h4>${(await Promise.all(p.dd.filter(j=>DD[j].src===i).map(one))).join('')}`));
  const may=[...new Map(p.may.map(x=>[P[x[0]].lead,x.slice(1)]))].map(([i,[l,k]])=>`<li><button type="button" class="link" data-place="${i}">${esc(P[i].n)}, ${esc(co(P[i]))}</button>, in ${p.only?'the rolls':M.sources[k].name}: ${l===1?'may be the same place':'another place of the name, or one of the two points is wrong'}</li>`).join('');
  return o.join('')+(may?`<h4>Compare</h4><ul class="may">${may}</ul>`:'')}
async function detail(i){await spelt; const p=P[i],here=()=>S.sel===i&&SEL?.i===i; SEL={i,cand:0,by:[]}; busy++;
  const head=`<div class="det"><button type="button" class="link" id="back">Back to the list</button><h2>${esc(p.n)}</h2><div>${esc(co(p))}</div>`; $('#results').innerHTML=head+'<p>Loading…</p></div>'; $('#results').scrollTop=0;
  if(p.only){try{const d=await others(p);if(here())$('#results').innerHTML=head+`<p class="pt dd">Not found in the indexes of the rolls${p.may.length?' as this place':''}: from ${srcs(p).map(i=>M.sources[i].name).join(' and ')} only. ${p.pt?'Its point is a suggestion, from a map of about 1900 or a modern one.':'No point was found for it.'}</p>${d}</div>`}catch(e){console.error(e);if(here())$('#results').innerHTML=head+'<p>This place could not be loaded. Please try again.</p></div>'}finally{busy--}return}
  try{
    let h=0;for(const c of p.k)h=(h*31+c.codePointAt(0))%65521;
    const [sp,m,camp,agree,facts,hund,edge,deep,open,cand,by,ref,welsh,why,same,folk]=(await get('p/'+h%M.shards,M.h))[p.k]; if(!here())return; SEL.cand=cand||[];
    const lists=a=>(a||[]).map(([v,s])=>{const o=[];unpack(s,n=>o.push(M.volumes[v].at+n));return[v,o]}), nb=by.length, nf=folk?folk.length:0;
    SEL.by=[...lists(by),...lists(folk)]; if(same)for(const x of same){let h=0;for(const c of x[0])h=(h*31+c.codePointAt(0))%65521;const r=(await get('p/'+h%M.shards,M.h))[x[0]];x.at=SEL.by.length;SEL.by.push(...lists(r[10]));x.end=SEL.by.length;x.sp=r[0].map(y=>y[0])} if(!here())return;
    const isOpen=([v],j)=>j<nb&&(nb<=12||j<5||v===+S.vol&&S.vol!==''), html=await Promise.all(SEL.by.map((x,j)=>isOpen(x,j)?SECT(x[1]):'')); if(!here())return;
    const sv=deep?` ${ln('https://w3id.org/whg-epns/'+deep,'English Place-Name Survey record','DEEP, the Survey as data')}.`:'', cp=camp?` ${ln('https://w3id.org/campop/place/'+camp,'CAMPOP Places '+esc(camp),'CAMPOP Places record')}.`:'', wl=welsh?` ${ln('https://historicplacenames.rcahmw.gov.uk/placenames/recordedname/'+welsh[0],'Welsh place-name record','List of Historic Place Names of Wales')}.`:'';
    const dh=await others(p); if(!here())return;
    const pt=p.dom&&p.pt?`<p class="pt dd">The rolls’ place has no point of its own (${WHY[m]||'no match found for this name'}). The one shown is that of the place in ${M.sources[p.dom-1].name}.${sv}${wl}</p>`:p.pt?`<p class="pt ${camp?'campop':''}">Suggested place: <b>${esc(open||p.n)}</b>, ${HOW[m]||m}. ${why?`Reason: ${esc(why)}`:AGREE[agree]} Point from ${camp?'CAMPOP Places':m?.startsWith('welsh')?'the List of Historic Place Names of Wales':'lettering on the six-inch map of about 1900'}.${cp}${sv}${wl}</p>`:`<p class="pt">No point: ${WHY[m]||'no match found for this name'+(p.c?' in the county':'')}.${why?` ${esc(why)}`:''}${sv}${wl}</p>`;
    const ca=cand?`<h4>${p.pt?'Chosen from':'It may be'}</h4><p class="cands">${cand.map((c,j)=>`<button type="button" class="link" data-cand="${j}">${esc(c[0])}</button>${c[3]?' (chosen)':''}`).join(', ')}</p>`:'';
    const f=facts?`<div class="hu">The index says: ${facts.map((x,j)=>x.length?`${FACT[j].toLowerCase()} ${x.map(y=>esc(say(y))).join('; ')}`:'').filter(Boolean).join('. ')}.</div>`:'';
    const vols=b=>{const t=b.map(v=>esc(M.volumes[v].short)).join('; ');return b.length>12?`<details><summary>${b.length} volumes</summary>${t}</details>`:t};
    const volumes=(a,b)=>SEL.by.slice(a,b).map(([v,o],k)=>{const j=a+k;return `<details class="vol" data-j="${j}"${html[j]?' open':''}><summary>${esc(M.volumes[v].title)} (${o.length})</summary><ul>${html[j]||''}</ul></details>`}).join('');
    $('#results').innerHTML=`${head}${f}${hund?`<div class="hu">Hundred in 1086, from the point: ${esc(hund)}${edge?' (near its edge, so uncertain)':''}</div>`:''}${pt}${ca}${dh}${sp.length?`<h4>Other spellings in the indexes</h4><table>${sp.map(([s,b,o])=>`<tr><td>${esc(s)}${o?` <small>(more often ${esc(o)})</small>`:''}</td><td>${vols(b)}</td></tr>`).join('')}</table>`:''}${ref?`<h4>Other names the indexes refer here</h4><p class="hu">Places in it, things about it, or other names for it: the index does not say which.</p><table>${ref.map(([s,b])=>`<tr><td>${esc(s)}</td><td>${vols(b)}</td></tr>`).join('')}</table>`:''}${welsh&&welsh[1].length?`<h4>Old spellings in the List of Historic Place Names of Wales</h4><p class="hu">${welsh[1].map(([s,y])=>`${esc(s)} (${y})`).join(', ')}. The year is that of the list’s earliest source for the spelling.</p>`:''}${volumes(0,nb)}${same?`<h4>Probably the same place</h4><p class="hu">No index says so. A program joined them because their names are alike in spelling and sound.</p>${same.map(x=>`<details class="same"><summary>${esc(x[1])} (${fmt(x[2])})</summary><p class="hu">Why: ${esc(x[3])}.${x.sp.length?` Other spellings: ${esc(x.sp.join(', '))}.`:''}</p>${volumes(x.at,x.end)}</details>`).join('')}`:''}${nf?`<h4>People named with this place</h4><p class="hu">They lived there, held office there or were presented to its church.</p>${volumes(nb,nb+nf)}`:''}</div>`;
    cands(SEL.cand)
  }catch(e){console.error(e);if(here())$('#results').innerHTML=head+'<p>This place could not be loaded. Please try again.</p></div>'}finally{busy--}}
$('#results').addEventListener('toggle',async e=>{const d=e.target,u=d.querySelector('ul');if(!d.matches('.vol')||!d.open||u.innerHTML)return;busy++;u.innerHTML='<li>Loading…</li>';try{u.innerHTML=await SECT(SEL.by[d.dataset.j][1])}catch(x){console.error(x);u.innerHTML='';d.open=false}finally{busy--}},true);
function cands(c){map.getSource('cands')?.setData({type:'FeatureCollection',features:c.map(x=>({type:'Feature',properties:{n:x[0]},geometry:{type:'Point',coordinates:x[1]}}))})}
async function select(i,fly=true){await spelt;i=P[i].lead;S.sel=i;cands([]);if(fly)fold();map.setFilter('sel',['==',['get','i'],i]);if(fly&&P[i].pt)map.flyTo({center:P[i].pt,zoom:Math.max(map.getZoom(),11),duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:900});writeHash();
  await detail(i);if(S.sel===i&&fly&&!P[i].pt&&SEL.cand.length){const b=new maplibregl.LngLatBounds();SEL.cand.forEach(c=>b.extend(c[1]));map.fitBounds(b,{padding:80,maxZoom:12,duration:0})}}
function search(){S.sel=-1;cands([]);S.limit=60;$('#results').scrollTop=0;render();writeHash()}
/* ---- state in the address ---- */
const addr=p=>`${p.c}.${p.n}${p.only?'@'+p.only:''}`;
function writeHash(){const h=new URLSearchParams();if(S.q)h.set('q',S.q);if(S.tab!=='place')h.set('t',S.tab);for(const k of ['county','topic','vol'])if(S[k]!=='')h.set(k,S[k]);if(S.sound)h.set('sound',1);if(S.sel>=0)h.set('place',addr(P[S.sel]));history.replaceState(null,'','#'+h)}
function readHash(){const h=new URLSearchParams(location.hash.slice(1));S.q=h.get('q')||'';S.tab=['person','entry'].includes(h.get('t'))?h.get('t'):'place';for(const k of ['county','topic','vol']){$('#'+k).value=h.get(k)||'';S[k]=$('#'+k).value||''}$('#q').value=S.q;S.sound=$('#sound').checked=h.get('sound')==='1';const p=h.get('place');S.sel=p?P.findIndex(x=>addr(x)===p):-1}
let t;$('#q').oninput=e=>{S.q=e.target.value;clearTimeout(t);t=setTimeout(search,160)};
for(const k of ['county','topic','vol'])$('#'+k).onchange=e=>{S[k]=e.target.value;search();if(k==='county'&&S.county){const b=new maplibregl.LngLatBounds();P.forEach(p=>{if(p.c===S.county&&p.pt)b.extend(p.pt)});if(!b.isEmpty())map.fitBounds(b,{padding:40,duration:600})}};
$('#inview').onchange=e=>{S.inview=e.target.checked;search()};
$('#sound').onchange=e=>{S.sound=e.target.checked;if(S.sound)listen().then(()=>{if(key(S.q).length<3)say_('Ready. Type a name to find those that sound like it.')},()=>{});search()};
$('#tabs').onclick=e=>{const b=e.target.closest('button');if(b){S.tab=b.dataset.tab;search()}};
$('#results').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.cand)map.flyTo({center:SEL.cand[+b.dataset.cand][1],zoom:Math.max(map.getZoom(),12)});else if(b.id==='back'){S.sel=-1;cands([]);render();writeHash()}else if(b.dataset.place)select(+b.dataset.place);else if(b.dataset.see){S.q=$('#q').value=b.dataset.see.split(/[,;(\[]/)[0].trim();search()}else if(b.classList.contains('more')){S.limit+=120;const y=$('#results').scrollTop;render().then(()=>$('#results').scrollTop=y)}};
document.querySelectorAll('dialog').forEach(d=>d.addEventListener('mousedown',e=>{const r=d.getBoundingClientRect();if(e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)){e.preventDefault();d.close()}}));      // a click outside closes it
document.addEventListener('click',e=>{const b=e.target.closest('[data-open]');if(!b)return;document.querySelectorAll('dialog[open]').forEach(d=>d.close());const d=document.getElementById(b.dataset.open);d.showModal();d.scrollTop=0});
window._t={S,map,LEAF,seen,dead,get sound(){return M.sound},get P(){return P},get busy(){return busy},ready};
