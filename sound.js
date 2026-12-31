/* 'Sounds like': a worker that hears a typed name with Symphonym v8 and finds the names nearest to it. Nothing typed leaves the browser.
   Symphonym v8: S. Gadd, CC BY 4.0, https://huggingface.co/docuracy/symphonym-v8. symphonym/preprocess.js, which turns letters into the model's numbers, is WHG's (BSD 3-Clause).
   The names were heard beforehand by the same file (sound.py). The model and its word lists must be of one version, for a mixture gives plausible nonsense and no error: each is checked on arrival. */
import * as ort from './vendor/onnxruntime-web/ort.wasm.min.mjs';
import {tokenise} from './symphonym/preprocess.js';
const SHA={'symphonym.onnx':'b674453fc9d5cc4e5f1a723dba246e0840982d2ab40c575760e3246cee43ddd3','char_vocab.json':'a5a2da8c9161b0d455d437fcedd00e45d96cee72947a8a9d0bbbe1dac1ad9ab9','lang_vocab.json':'cf92fe8a476a4788f0bf3a597ada04a67f593928a84858852817bc05683f6c4b','script_vocab.json':'9be9f820e7abdc498b307ea56ffadddb5e37149e89f7cef037ff3929644dec4b'};
const FLOOR=.7,VETO=.35,ROWS=150;      // least likeness in sound; least likeness in spelling, by pairs of letters, as in WHG: it only withholds a match, and never ranks one. ROWS: names given back
const V8='afc74f102d9ab98e92382dcaed93628c';
let N,AT,B,NORM,VOC,SES,CFG,ready;
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
let done=0; const total=()=>CFG.vectors.reduce((a,x)=>a+x[2],0)+CFG.names[2]+8472929+2137210+46055;
async function bytes(u,sha){const r=await fetch(u);if(!r.ok)throw Error(`${u} ${r.status}`);const R=r.body.getReader(),p=[];let n=0;for(;;){const {done:d,value}=await R.read();if(d)break;p.push(value);n+=value.length;done+=value.length;postMessage({type:'progress',part:Math.min(1,done/total())})}
  const o=new Uint8Array(n);let i=0;for(const x of p){o.set(x,i);i+=x.length} if(!hex(await crypto.subtle.digest('SHA-256',o)).startsWith(sha))throw Error(u+' is not the file expected');return o}
const json=b=>JSON.parse(new TextDecoder().decode(b));
async function load(c){CFG=c; if(c.model!==V8||c.lang!=='en')throw Error('the names were not heard with Symphonym v8'); done=0;
  const data=([f,h])=>bytes(`data/sound/${f}?v=${h}`,h), sym=f=>bytes(`symphonym/${f}?v=${SHA[f].slice(0,16)}`,SHA[f]);
  const [nm,mo,cv,lv,sv,...vec]=await Promise.all([data(c.names),...['symphonym.onnx','char_vocab.json','lang_vocab.json','script_vocab.json'].map(sym),...c.vectors.map(data)]);
  [N,AT]=json(nm); B=new Uint8Array(c.n*64); let i=0; for(const v of vec){B.set(v,i);i+=v.length} if(N.length!==c.n||i!==B.length)throw Error('names and sounds do not match');
  NORM=new Float32Array(c.n); for(let r=0;r<c.n;r++){let s=0;for(let k=r*64;k<r*64+64;k++){const a=(B[k]>>4)-8,b=(B[k]&15)-8;s+=a*a+b*b}NORM[r]=1/Math.sqrt(s)}
  const c_=json(cv),l_=json(lv),s_=json(sv); VOC={charToId:c_.char_to_id||c_,langToId:l_.lang_to_id||l_,scriptToId:s_.script_to_id||s_};
  ort.env.wasm.numThreads=1; const d=new URL('./vendor/onnxruntime-web/',import.meta.url).href; ort.env.wasm.wasmPaths={wasm:d+'ort-wasm-simd-threaded.wasm',mjs:d+'ort-wasm-simd-threaded.mjs'};
  SES=await ort.InferenceSession.create(mo,{executionProviders:['wasm']})}
/* the form given to the model: as heard() in sound.py */
function heard(s){if(s===s.toUpperCase()&&s!==s.toLowerCase())s=s.replace(/V(?![AEIOUY])|(?<=[B-DF-HJ-NP-TV-Z])V/g,'U');
  return s.normalize('NFC').replace(/[()\[\]{}.,;:!?"“”‘’*+/\\|<>=_~`^#%&@]/g,'').replace(/-/g,' ').replace(/'/g,'').replace(/\s+/g,' ').trim().toLowerCase().slice(0,50)}
async function hear(s){const t=tokenise(s,'en',VOC),n=t.charIds.length,i=v=>new ort.Tensor('int64',BigInt64Array.from([BigInt(v)]),[1]);
  return(await SES.run({char_ids:new ort.Tensor('int64',BigInt64Array.from(t.charIds,v=>BigInt(v)),[1,n]),script_id:i(t.scriptId),lang_id:i(t.langId),length:i(n)})).embedding.data}
const pairs=s=>{const o=new Set();for(let i=0;i<s.length-1;i++)o.add(s.slice(i,i+2));return o};
function alike(P,x,q){const w=x.split(' '),v=q.split(' ');if((w.length<v.length?w:v).every(y=>(w.length<v.length?v:w).includes(y)))return 1;const A=pairs(x);let n=0;A.forEach(g=>{if(P.has(g))n++});return 2*n/(A.size+P.size||1)}
/* ok: which places may be shown (a byte for each), or null for all */
async function find(text,ok){const q=heard(text); if(q.length<2)return[]; const v=await hear(q),n=N.length,L=[],A=new Float32Array(16*128); for(let d=0;d<128;d++)for(let x=0;x<16;x++)A[d*16+x]=v[d]*(x-8);
  for(let r=0,k=0;r<n;r++){let s=0;for(let d=0;d<2048;d+=32,k++){const b=B[k];s+=A[d+(b>>4)]+A[d+16+(b&15)]} s*=NORM[r]; if(s>=FLOOR&&(!ok||[AT[r]].flat().some(i=>ok[i])))L.push([s,r])}
  L.sort((a,b)=>b[0]-a[0]); const P=pairs(q),o=[]; for(const [s,r] of L){if(alike(P,N[r],q)<VETO)continue;o.push([N[r],s,[AT[r]].flat()]);if(o.length===ROWS)break} return o}
onmessage=async({data:m})=>{try{if(m.type==='load'){await(ready=load(m.cfg));postMessage({type:'ready'})}else{await ready;postMessage({type:'found',id:m.id,rows:await find(m.q,m.ok)})}}catch(e){postMessage({type:'error',id:m.id,error:String(e?.message||e)})}};
