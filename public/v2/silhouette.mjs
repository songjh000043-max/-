// 실루엣 맞히기 (user 2026-12-20): a 주관식 photo card with silhouette:true shows its question photo as a black shadow until the answer.
// Photos with a transparent background are used as they are. A photo on one flat background colour (white paper, a plain studio
// backdrop) has that colour removed from the edges inwards (flood fill), so only the object casts the shadow. Anything else
// (a real photo with a busy background) is shown heavily blurred instead. Nothing is stored: the cut-out is made on this device
// when the card is shown and kept for the session.
import {idOf} from './masks.mjs';
const done=new Map(),jobs=new Map(),MAX=1600;
let last=null,kept={key:null,imgs:[]};

function cut(im){
 const W0=im.naturalWidth,H0=im.naturalHeight;if(!W0||!H0)return Promise.resolve({mode:'fail'});
 const k=Math.min(1,MAX/Math.max(W0,H0)),W=Math.max(1,Math.round(W0*k)),H=Math.max(1,Math.round(H0*k));
 const cv=document.createElement('canvas');cv.width=W;cv.height=H;const g=cv.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0,W,H);
 const img=g.getImageData(0,0,W,H),d=img.data,border=[];
 for(let x=0;x<W;x++){border.push(x,(H-1)*W+x)}for(let y=1;y<H-1;y++){border.push(y*W,y*W+W-1)}
 let clear=0;for(const p of border)if(d[p*4+3]<24)clear++;
 if(clear/border.length>.45)return Promise.resolve({mode:'alpha'}); // already cut out: the shadow is just the opaque pixels
 // the most common border colour (5 bits a channel) is the background candidate
 const tally=new Map();let best=0,bk=0;for(const p of border){const i=p*4,key=(d[i]>>3)<<10|(d[i+1]>>3)<<5|(d[i+2]>>3),n=(tally.get(key)||0)+1;tally.set(key,n);if(n>best){best=n;bk=key}}
 let r=0,gg=0,b=0,m=0;for(const p of border){const i=p*4;if(((d[i]>>3)<<10|(d[i+1]>>3)<<5|(d[i+2]>>3))===bk){r+=d[i];gg+=d[i+1];b+=d[i+2];m++}}r/=m;gg/=m;b/=m;
 const TOL=40,near=i=>d[i+3]<24||Math.abs(d[i]-r)<=TOL&&Math.abs(d[i+1]-gg)<=TOL&&Math.abs(d[i+2]-b)<=TOL;
 let same=0;for(const p of border)if(near(p*4))same++;
 if(same/border.length<.62)return Promise.resolve({mode:'fail'}); // no single background colour around the edges
 const seen=new Uint8Array(W*H),q=new Int32Array(W*H);let head=0,tail=0,gone=0;
 for(const p of border)if(!seen[p]&&near(p*4)){seen[p]=1;q[tail++]=p}
 while(head<tail){const p=q[head++];d[p*4+3]=0;gone++;const x=p%W,y=(p-x)/W;
  if(x>0&&!seen[p-1]&&near((p-1)*4)){seen[p-1]=1;q[tail++]=p-1}if(x<W-1&&!seen[p+1]&&near((p+1)*4)){seen[p+1]=1;q[tail++]=p+1}
  if(y>0&&!seen[p-W]&&near((p-W)*4)){seen[p-W]=1;q[tail++]=p-W}if(y<H-1&&!seen[p+W]&&near((p+W)*4)){seen[p+W]=1;q[tail++]=p+W}}
 if(gone>W*H*.985)return Promise.resolve({mode:'fail'}); // nothing would be left to see
 // soften the rim: a pixel next to the removed background that is half background colour keeps half its opacity (no jagged shadow edge)
 for(let p=0;p<W*H;p++){if(seen[p])continue;const x=p%W;if(!(x>0&&seen[p-1]||x<W-1&&seen[p+1]||p>=W&&seen[p-W]||p<W*H-W&&seen[p+W]))continue;
  const i=p*4,md=Math.max(Math.abs(d[i]-r),Math.abs(d[i+1]-gg),Math.abs(d[i+2]-b));if(md<120)d[i+3]=Math.min(d[i+3],Math.round(Math.max(.15,(md-TOL)/(120-TOL))*255))}
 g.putImageData(img,0,0);
 return new Promise(res=>cv.toBlob(bl=>res(bl?{mode:'cut',url:URL.createObjectURL(bl)}:{mode:'fail'}),'image/png'));
}
// the last ones only, by the photo's short name: each is a picture of its own beside the photo, and a phone went on collecting them through a deck (2026-12-28)
const KEEP=typeof matchMedia==='function'&&matchMedia('(hover:none)').matches?16:60,letGo=()=>{for(const [k,r] of done){if(done.size<=KEEP)break;done.delete(k);jobs.delete(k);if(r.url?.startsWith('blob:'))URL.revokeObjectURL(r.url)}};
function prepare(src){const id=idOf(src);
 if(jobs.has(id))return jobs.get(id);
 const job=new Promise(res=>{const im=new Image();if(/^https?:/i.test(src))im.crossOrigin='anonymous';im.onload=()=>{try{cut(im).then(res,()=>res({mode:'fail'}))}catch{res({mode:'fail'})}};im.onerror=()=>res({mode:'fail'});im.src=src})
  .then(r=>{done.set(id,r);letGo();return r});
 jobs.set(id,job);return job;
}
function put(img,r){img.dataset.sil=r.mode;if(r.url&&img.getAttribute('src')!==r.url)img.src=r.url}
const shadowOf=mode=>mode==='fail'?'blur(18px) grayscale(1) brightness(.55)':document.documentElement.dataset.theme==='dark'?'brightness(0) invert(.92)':'brightness(0)';
// Called after every study draw (and on the swipe's stand-in card): swaps in the cut-out photo and plays the shadow fading away on reveal.
export function applySilhouettes(root,key=null){
 // Same card redrawn (answer shown, 다시 풀기): reuse the photo elements already on screen. A freshly made <img> is blank until the browser
 // decodes it again (Safari does that for every new element), which flashed the card once on the first reveal (user 2026-12-20).
 const fresh=key===null?[]:[...root.querySelectorAll('.active-study>.study-stage:not(.swipe-peek-stage)>.question.silhouette .zoom-frame img')];
 if(key!==null&&kept.key===key)fresh.forEach((img,i)=>{const old=kept.imgs[i];if(!old||old===img||old.isConnected||!old.complete||!old.dataset.sil||old.dataset.silSrc!==(img.dataset.silSrc||img.getAttribute('src')))return;
  for(const a of [...old.attributes])if(!['src','data-sil','data-sil-src'].includes(a.name))old.removeAttribute(a.name);for(const a of [...img.attributes])if(a.name!=='src')old.setAttribute(a.name,a.value);img.replaceWith(old)});
 const imgs=[...root.querySelectorAll('.question.silhouette .zoom-frame img,img.sil-thumb')];
 for(const img of imgs){const src=img.dataset.silSrc||img.getAttribute('src');if(!src||src.includes('#cold-'))continue; /* the photo is still on its way (photos.mjs) */img.dataset.silSrc=src;const r=done.get(idOf(src));if(r)put(img,r);else prepare(src).then(x=>{if(img.isConnected)put(img,x)})}
 if(key===null)return;
 kept={key,imgs:[...root.querySelectorAll('.active-study>.study-stage:not(.swipe-peek-stage)>.question.silhouette .zoom-frame img')]};
 const q=root.querySelector('.active-study .question.silhouette:not(.swipe-peek-stage .question)');
 const now=q?{key,shadow:q.classList.contains('sil-shadow')}:null,before=last;last=now;
 if(!now||!before||before.key!==key||before.shadow===now.shadow||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 for(const img of q.querySelectorAll('.zoom-frame img[data-sil]')){const s=shadowOf(img.dataset.sil);
  img.animate(now.shadow?[{filter:'none'},{filter:s}]:[{filter:s},{filter:'none'}],{duration:now.shadow?320:620,easing:'cubic-bezier(.3,.1,.2,1)'})}
}
