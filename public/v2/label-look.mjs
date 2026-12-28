// What the photo itself says about its labels (2026-12-28 사용자 '레이블의 화살표랑 레이블이 멀어져버리니까 딱 붙었으면 좋겠고, 다른 빈칸들도 가렸으면 좋겠어 … 최대한 타이트하게 가려서 다른 것들 안 가리게').
// The photo is read once, small, on the device: where its lines arrive, how far the letters of a box really go, and boxes that were already drawn on it (a white box with a number in a black dot).
// Pure arithmetic on pixels (planOf, printedBoxes) apart from pixelsOf; what cannot be told from the pixels stays as the card says it (masks.mjs draws it).
const LONG=1000;
const lum=(p,i)=>(p[i]*77+p[i+1]*150+p[i+2]*29)>>8;
// → {w,h,rgb:RGBA, L:light 0–255}
export function lookOf(rgb,w,h){const L=new Uint8Array(w*h);for(let i=0,j=0;i<L.length;i++,j+=4)L[i]=lum(rgb,j);return{w,h,rgb,L}}
export async function pixelsOf(data,W,H){const im=new Image();im.src=data;await im.decode();const k=Math.min(1,LONG/Math.max(W,H)),w=Math.max(1,Math.round(W*k)),h=Math.max(1,Math.round(H*k)),c=document.createElement('canvas');c.width=w;c.height=h;
 const g=c.getContext('2d',{willReadFrequently:true});g.fillStyle='#fff';g.fillRect(0,0,w,h);g.imageSmoothingQuality='high';g.drawImage(im,0,0,w,h);const out=lookOf(g.getImageData(0,0,w,h).data,w,h);c.width=c.height=0;return out}
const unit=p=>Math.max(p.w,p.h)/1000;
// the dot of such a box: dark, round, at its left; all else inside is white. x0–x1 where it may be, r the inside's right end
function dotIn({w,L,...p},x0,y0,x1,y1,r){const u=Math.max(w,p.h)/1000;let a=w,b=-1,c=1e9,e=-1,m=0;for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(L[y*w+x]<115){m++;if(x<a)a=x;if(x>b)b=x;if(y<c)c=y;if(y>e)e=y}
 const dw=b-a+1,dh=e-c+1;if(m<20*u*u||dw<6*u||dw/dh<.72||dw/dh>1.4||m/(dw*dh)<.42)return null;let clean=0,all=0;for(let y=y0;y<=y1;y++)for(let x=b+3;x<=r;x++){all++;if(L[y*w+x]>200)clean++}
 return all&&clean/all>=.95?{x:a-1,y:c-1,w:dw+2,h:dh+2}:null}
// White boxes with a number in a black dot at their left, drawn into the photo by whoever made it: the letters under them are gone, their length is not. → [{x,y,w,h (outer edge), dot:{x,y,w,h}}]
export function printedBoxes(p){const {w,h,L}=p,u=unit(p),out=[],seen=new Uint8Array(w*h),stack=new Int32Array(w*h),white=200,dark=130,most=.17*w*h;
 for(let s=0;s<seen.length;s++){if(seen[s]||L[s]<=white)continue;let n=0,top=1,l=w,r=0,o=h,d=0;stack[0]=s;seen[s]=1; // one white patch, whole: its extent and how much of it is white
  while(top){const i=stack[--top],x=i%w,y=(i-x)/w;n++;if(x<l)l=x;if(x>r)r=x;if(y<o)o=y;if(y>d)d=y;if(x>0&&!seen[i-1]&&L[i-1]>white){seen[i-1]=1;stack[top++]=i-1}if(x<w-1&&!seen[i+1]&&L[i+1]>white){seen[i+1]=1;stack[top++]=i+1}if(y>0&&!seen[i-w]&&L[i-w]>white){seen[i-w]=1;stack[top++]=i-w}if(y<h-1&&!seen[i+w]&&L[i+w]>white){seen[i+w]=1;stack[top++]=i+w}}
  const W=r-l+1,H=d-o+1;if(n>most||W<20*u||W>w*.72||H<8*u||H>h*.26||W<H*.9||n<W*H*.5||l<1||o<1||r>w-2||d>h-2)continue;
  const dot=dotIn(p,l,o,Math.min(r,l+Math.round(Math.min(H*1.2,62*u))),d,r);if(!dot)continue;
  // a dark edge on all four sides
  const row=(y,x0,x1)=>{let k=0;for(let x=x0;x<=x1;x++)if(L[y*w+x]<dark)k++;return k/(x1-x0+1)},col=(x,y0,y1)=>{let k=0;for(let y=y0;y<=y1;y++)if(L[y*w+x]<dark)k++;return k/(y1-y0+1)},T=Math.max(2,Math.ceil(5*u)),side=(f,q,step,lim)=>{let on=-1;for(let k=1;k<=T;k++){const v=q+step*k;if(v<0||v>=lim)break;if(f(v)>.82)on=v;else if(on>=0)break}return on};
  const t0=side(y=>row(y,l,r),o,-1,h),d0=side(y=>row(y,l,r),d,1,h),l0=side(x=>col(x,o,d),l,-1,w),r0=side(x=>col(x,o,d),r,1,w);if(t0<0||d0<0||l0<0||r0<0)continue;
  out.push({x:l0,y:t0,w:r0-l0+1,h:d0-t0+1,dot})}
 return edgedBoxes(p,out)}
// the same by the edges: a small box whose dot fills its whole height is no single white patch
function edgedBoxes(p,out){const {w,h,L}=p,u=unit(p),min=Math.max(16,22*u),dark=(x,y)=>L[y*w+x]<120;
 const rowDark=(y,a,b)=>{let n=0;for(let x=a;x<=b;x++)if(dark(x,y))n++;return n/(b-a+1)},colDark=(x,a,b)=>{let n=0;for(let y=a;y<=b;y++)if(dark(x,y)||x+1<w&&dark(x+1,y)||x>0&&dark(x-1,y))n++;return n/(b-a+1)};
 for(let y=0;y<h-8;y++){let x=0;while(x<w){if(!dark(x,y)){x++;continue}let a=x,gap=0,b=x;while(x<w&&gap<2){if(dark(x,y)){b=x;gap=0}else gap++;x++}
   if(b-a<min||b-a>w*.7||out.some(o=>a>=o.x-3&&b<=o.x+o.w+3&&y>=o.y-3&&y<=o.y+o.h+3))continue;
   const low=Math.min(h-1,y+Math.round(h*.24));let end=-1;for(let v=y+Math.max(6,Math.round(8*u));v<=low;v++)if(rowDark(v,a+2,b-2)>.94){end=v;break}else if(!(dark(a,v)||dark(a+1,v)||dark(a+2,v))||!(dark(b,v)||dark(b-1,v)||dark(b-2,v)))break;
   if(end<0||colDark(a+1,y,end)<.9||colDark(b-1,y,end)<.9)continue;while(end+1<h&&rowDark(end+1,a+2,b-2)>.8)end++;
   const t=Math.max(2,Math.ceil(4*u)),H=end-y+1,x0=a+t,x1=b-t,y0=y+t,y1=end-t;if(y1-y0<5||x1-x0<10)continue;
   const dot=dotIn(p,x0,y0,Math.min(x1,a+Math.round(Math.min(H*1.25,62*u))),y1,x1);if(dot)out.push({x:a,y,w:b-a+1,h:H,dot})}}
 return out}
const median=a=>{a.sort((x,y)=>x-y);return a[a.length>>1]};
// The box as small as its letters: a side moves in over what is plain ground (nothing of a letter can be there) and over a single thin line that comes in from outside (the label's own line).
function tight(p,b){const {w,h,L}=p,u=unit(p),FLAT=26,thin=Math.max(3,6*u),pad=Math.max(1,Math.round(2*u));let l=Math.max(0,Math.round(b.x)),t=Math.max(0,Math.round(b.y)),r=Math.min(w-1,Math.round(b.x+b.w)-1),d=Math.min(h-1,Math.round(b.y+b.h)-1);if(r-l<4||d-t<4)return b;
 const at=(side,q,s)=>side==='x'?L[s*w+q]:L[q*w+s];
 // the ground the letters stand on: what most of the box is (an upright stroke as high as the box is even too, but it is no ground)
 const tally=new Uint32Array(32);for(let y=t;y<=d;y++)for(let x=l;x<=r;x++)tally[L[y*w+x]>>3]++;const ground=tally.indexOf(Math.max(...tally))*8+4;
 // plain: true · {a,b} the one thin run in it · false: letters or drawing
 const line=(side,q,from,to)=>{let lo=255,hi=0;for(let s=from;s<=to;s++){const v=at(side,q,s);if(v<lo)lo=v;if(v>hi)hi=v}if(hi-lo<=FLAT&&Math.abs((hi+lo)/2-ground)<=30)return true;const all=[];for(let s=from;s<=to;s++)all.push(at(side,q,s));const g=ground;let a=-1,z=-1,n=0;for(let s=from;s<=to;s++)if(Math.abs(at(side,q,s)-g)>FLAT*.7){if(a<0)a=s;z=s;n++}return a>=0&&z-a+1<=thin&&n>=(z-a+1)*.6?{a,b:z}:0};
 const comes=(side,q,step,lim,from,to)=>[3,6,10].every(k=>{const v=q-step*Math.round(k*u);if(v<0||v>=lim)return false;const o=line(side,v,Math.max(0,from-Math.round(k*u)),Math.min((side==='x'?h:w)-1,to+Math.round(k*u)));return typeof o==='object'}); // a letter the box cuts through is no line
 const walk=(side,q,step,stop,from,to)=>{let run=null,first=comes(side,q,step,side==='x'?w:h,from,to);while(q!==stop){const k=line(side,q,from,to);if(k===true)run=null;else if(k&&(first||run)){if(run&&(k.a>run.b+2||k.b<run.a-2))break;run=k}else break;first=false;q+=step}return q};
 const r0=r,l0=l,t0=t,d0=d;l=walk('x',l,1,r,t,d);if(l>=r)return b;r=walk('x',r,-1,l,t,d);t=walk('y',t,1,d,l,r);if(t>=d)return b;d=walk('y',d,-1,t,l,r);l=walk('x',l,1,r,t,d);r=walk('x',r,-1,l,t,d);if(r-l<3||d-t<3)return b;
 l=Math.max(l0,l-pad);r=Math.min(r0,r+pad);t=Math.max(t0,t-pad);d=Math.min(d0,d+pad);
 // letters the box cuts through: it grows over them, when what sticks out ends within a few pixels
 const grow=(side,q,step,lim,from,to)=>{if(line(side,q,from,to)===true)return q;for(let k=1;k<=8*u&&q+step*k>=0&&q+step*k<lim;k++)if(line(side,q+step*k,from,to)===true)return q+step*k;return q};
 l=grow('x',l,-1,w,t,d);r=grow('x',r,1,w,t,d);t=grow('y',t,-1,h,l,r);d=grow('y',d,1,h,l,r);return{x:l,y:t,w:r-l+1,h:d-t+1,ground}}
// Thin lines that arrive at a box from outside. → [{side:'l'|'r'|'t'|'b', x, y: where the line begins, thick, color, far}] the best first
function lines(p,b){const {w,h,L,rgb}=p,u=unit(p),reach=Math.round(64*u),near=Math.round(17*u),found=[],x0=Math.round(b.x),y0=Math.round(b.y),x1=Math.round(b.x+b.w)-1,y1=Math.round(b.y+b.h)-1;
 for(const side of ['r','l','b','t']){const across=side==='r'||side==='l',step=side==='r'||side==='b'?1:-1,start=side==='r'?x1:side==='l'?x0:side==='b'?y1:y0,lim=across?w:h,wide=across?h:w,from=Math.max(0,(across?y0:x0)-Math.round(2*u)),to=Math.min(wide-1,(across?y1:x1)+Math.round(2*u)),px=(q,s)=>across?L[s*w+q]:L[q*w+s];
  const runs=(q,a,z)=>{a=Math.max(0,a);z=Math.min(wide-1,z);const all=[];for(let s=a;s<=z;s++)all.push(px(q,s));if(all.length<5)return [];const g=median(all.slice()),R=[];for(const sign of [-1,1]){let s=a;while(s<=z){if((px(q,s)-g)*sign<42){s++;continue}let e=s;while(e+1<=z&&(px(q,e+1)-g)*sign>=30)e++;if(e-s+1<=Math.max(4,8*u)&&s>a&&e<z)R.push({a:s,b:e,m:(s+e)/2,sign});s=e+1}}return R};
  const live=[];for(let k=1;k<=reach;k++){const q=start+step*k;if(q<0||q>=lim)break;
   for(const t of live)if(!t.end){const m=Math.round(t.m+t.slope),R=runs(q,m-Math.round(12*u)-3,m+Math.round(12*u)+3).filter(r=>r.sign===t.sign&&r.a<=t.b+3&&r.b>=t.a-3);const r=R.sort((a,b)=>Math.abs(a.m-m)-Math.abs(b.m-m))[0];if(r){t.slope=t.slope*.7+(r.m-t.m)*.3;t.m=r.m;t.a=r.a;t.b=r.b;t.n++;t.thick.push(r.b-r.a+1);t.miss=0}else if(++t.miss>2)t.end=true}
   if(k<=near)for(const r of runs(q,from,to)){if(live.some(t=>!t.end&&Math.abs(t.m-r.m)<6*u+2))continue;live.push({k,q,m0:r.m,m:r.m,a:r.a,b:r.b,sign:r.sign,slope:0,n:1,miss:0,thick:[r.b-r.a+1],end:false})}}
  const good=live.filter(t=>t.n>=(across?10:30)*u);if(good.length>(across?2:3))good.length=0; // a drawing is all lines: nothing to choose from
  for(const t of good){const s=Math.round(t.m0),q=t.q+step*2,i=((across?s:q)*w+(across?q:s))*4;found.push({side,x:across?t.q:t.m0,y:across?t.m0:t.q,thick:median(t.thick),color:[rgb[i],rgb[i+1],rgb[i+2]],far:t.n+(across?14*u:0)-t.k*1.5,gap:t.k})}}
 // a name's line comes from its side; one from above or below counts only when no side has one, and then only the clearest
 const mid=b.y+b.h/2,own=found.filter(l=>(l.side==='l'||l.side==='r')&&Math.abs(l.y-mid)<=Math.max(b.h*.36,5*u)).sort((a,c)=>Math.abs(a.y-mid)-Math.abs(c.y-mid)).filter((l,i,all)=>all.findIndex(o=>o.side===l.side)===i),rest=found.filter(l=>l.side==='t'||l.side==='b');return (own.length?own:rest).sort((a,b)=>b.far-a.far).slice(0,own.length?2:1).filter((l,i)=>!i||l.gap<=9*u)}
// The ground under a box, from what lies around it: a few colours, drawn smooth. A line or a letter beside the box is narrower than what is looked at, so it leaves no trace. → {w,h,src} a tiny BMP
function ground(p,b,under){const {w,h,rgb,L}=p,u=unit(p),cell=6*u,nx=Math.max(2,Math.min(36,Math.round(b.w/cell))),ny=Math.max(2,Math.min(12,Math.round(b.h/cell))),ring=[],half=Math.max(3,Math.round(9*u)),a=Math.max(1,Math.round(2*u)),z=a+Math.max(2,Math.round(4*u));
 const take=(cx,cy,vert)=>{const list=[];for(let o=a;o<=z;o++)for(let s=-half;s<=half;s+=1){const x=Math.round(vert?(cx<b.x+b.w/2?b.x-o:b.x+b.w-1+o):cx+s),y=Math.round(vert?cy+s:(cy<b.y+b.h/2?b.y-o:b.y+b.h-1+o));if(x>=0&&y>=0&&x<w&&y<h)if(!p.printed.some(o=>x>=o.x-2&&x<o.x+o.w+2&&y>=o.y-2&&y<o.y+o.h+2))list.push(y*w+x)}if(list.length<6)return;list.sort((i,j)=>L[i]-L[j]);
  let R=0,G=0,B=0,n=0;const paper=L[list[Math.floor(list.length*.9)]]>200,lo=Math.floor(list.length*(paper?.75:.5)),hi=Math.ceil(list.length*(paper?.95:.75)); /* on light ground what is dark is ink, however much of it there is */for(let k=lo;k<hi;k++){const i=list[k]*4;R+=rgb[i];G+=rgb[i+1];B+=rgb[i+2];n++}ring.push([cx,cy,R/n,G/n,B/n])};
 for(let i=0;i<nx;i++){const x=b.x+(i+.5)*b.w/nx;take(x,b.y-1,false);take(x,b.y+b.h,false)}for(let j=0;j<ny;j++){const y=b.y+(j+.5)*b.h/ny;take(b.x-1,y,true);take(b.x+b.w,y,true)}
 // letters on one even ground that is not the ground around the box (a grey note on white paper): that colour, one for the whole box, so nothing of a letter's shape is in it
 if(under!=null){const n=new Uint32Array(256);let all=0;for(let y=b.y|0;y<b.y+b.h;y++)for(let x=b.x|0;x<b.x+b.w;x++){n[L[y*w+x]]++;all++}let best=0,at=0;for(let v=0;v<256;v++){let k=0;for(let o=-7;o<=7;o++)k+=n[v+o]||0;if(k>best){best=k;at=v}}
  const same=ring.filter(q=>Math.abs(((q[2]*77+q[3]*150+q[4]*29)>>8)-at)<=9).length;if(best>all*.5&&Math.abs(at-under)<=30&&same<ring.length*.8){const s=[];for(let y=b.y|0;y<b.y+b.h;y++)for(let x=b.x|0;x<b.x+b.w;x++)if(Math.abs(L[y*w+x]-at)<=7)s.push(y*w+x);const mid=c=>median(s.map(i=>rgb[i*4+c]));ring.length=0;ring.push([b.x,b.y,mid(0),mid(1),mid(2)])}}
 const W=nx+2,H=ny+2,row=(W*3+3)&~3,size=54+row*H,o=new Uint8Array(size),v=new DataView(o.buffer);o[0]=66;o[1]=77;v.setUint32(2,size,true);v.setUint32(10,54,true);v.setUint32(14,40,true);v.setInt32(18,W,true);v.setInt32(22,H,true);v.setUint16(26,1,true);v.setUint16(28,24,true);v.setUint32(34,row*H,true);
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){const x=b.x+(i-.5)*b.w/nx,y=b.y+(j-.5)*b.h/ny;let R=0,G=0,B=0,n=0;for(const q of ring){const d=(q[0]-x)**2+(q[1]-y)**2+u*u,k=1/(d*d);R+=q[2]*k;G+=q[3]*k;B+=q[4]*k;n+=k}const at=54+(H-1-j)*row+i*3;if(!n){R=G=B=255;n=1}o[at]=B/n;o[at+1]=G/n;o[at+2]=R/n}
 let s='';for(const c of o)s+=String.fromCharCode(c);return{nx,ny,src:'data:image/bmp;base64,'+btoa(s)}}
const share=(a,b)=>{const x=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x),y=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);return x>0&&y>0?x*y:0};
// masks: the card's (0–1) and which of them are names → in 0–1 of the photo: at[i] {x,y,w,h, lines, ground, dot?} or null (nothing learnt), more: the boxes drawn on the photo that no mask is on
export function planOf(p,masks,isName){p.printed??=printedBoxes(p);const {w,h}=p,free=new Set(p.printed),one=b=>({x:b.x/w,y:b.y/h,w:b.w/w,h:b.h/h}),u=unit(p);
 const learn=(b,dot)=>{const e=dot?Math.max(2,Math.round(3*u)):0,c={x:Math.max(0,b.x-e),y:Math.max(0,b.y-e),w:0,h:0};c.w=Math.min(w,b.x+b.w+e)-c.x;c.h=Math.min(h,b.y+b.h+e)-c.y;const g=ground(p,c,dot?null:b.ground);return{...one(c),ground:g,lines:lines(p,c).map(t=>({side:t.side,x:t.x/w,y:t.y/h,thick:t.thick/Math.max(w,h),color:t.color})),...(dot&&{dot:one(dot)})}};
 const at=masks.map(m=>{if(!isName(m))return null;const b={x:m.x*w,y:m.y*h,w:m.w*w,h:m.h*h},hit=p.printed.filter(q=>share(q,b)>.6*q.w*q.h).sort((a,c)=>share(c,b)-share(a,b))[0];if(hit&&hit.w*hit.h>.35*b.w*b.h){free.delete(hit);return learn(hit,hit.dot)}return learn(tight(p,b))});
 for(const q of [...free])if(masks.some(m=>share(q,{x:m.x*w,y:m.y*h,w:m.w*w,h:m.h*h})>.25*q.w*q.h))free.delete(q); // already under another cover
 return{at,more:[...free].map(q=>learn(q,q.dot))}}
