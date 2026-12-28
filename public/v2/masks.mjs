// 가림 칸 (2026-12-27): one photo is kept as it is and shared by many cards; each card says which boxes of it are covered (card.masks).
// A covered photo is drawn as ONE picture (an SVG with the photo and the boxes in it), so wherever a photo can be — the card, zoom, the viewer,
// a list's small photo, print — the boxes are part of it: they cannot slip, and the photo is never on screen before its covers.
// {x,y,w,h: 0–1 of the photo, kind:'ask'|'hide', num?, hint?, i?: which question photo (0 when left out)}. A 사진 가리기 card's masks have no kind and are drawn by its own code.
import {photoMasks} from './model.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ASK='rgb(220,0,0)',sizes=new Map(),kinds=new Map(),names=[],made=new Map(),KEEP=typeof matchMedia==='function'&&matchMedia('(hover:none)').matches?40:90;
// A photo's short name, from its length and 400 letters spread over it. The photo's own text (100–300KB) must not be the key of anything kept: every covered card left two or three
// more copies of its photo behind, and a phone going through a deck filled up until the page was thrown away (2026-12-28).
export function idOf(data){let a=0xdeadbeef,b=0x41c6ce57;const n=data.length,step=Math.max(1,n/400),mix=c=>{a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)};for(let i=0;i<n;i+=step)mix(data.charCodeAt(i|0));for(let i=Math.max(0,n-48);i<n;i++)mix(data.charCodeAt(i));return n+'.'+(a>>>0).toString(36)+'.'+(b>>>0).toString(36)}
export {photoMasks};
// width and height written in the file itself: known at once, without waiting for the browser to decode it
export function photoSize(data){
 const id=idOf(data),hit=sizes.get(id);if(hit)return hit;const at=data.indexOf(',')+1;let b=null;const read=n=>{const s=atob(data.slice(at,at+Math.ceil(n/3)*4)),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u};
 const be=(o,n=2)=>{let v=0;for(let k=0;k<n;k++)v=v*256+b[o+k];return v},le=(o,n=2)=>{let v=0;for(let k=n-1;k>=0;k--)v=v*256+b[o+k];return v},is=(o,t)=>[...t].every((c,k)=>b[o+k]===c.charCodeAt(0));let r=null;
 try{b=read(96);
  if(is(1,'PNG'))r=[be(16,4),be(20,4)];else if(is(0,'GIF8'))r=[le(6),le(8)];
  else if(is(0,'RIFF')&&is(8,'WEBP'))r=is(12,'VP8X')?[le(24,3)+1,le(27,3)+1]:is(12,'VP8L')?[1+(le(21,4)&0x3fff),1+(Math.floor(le(21,4)/16384)&0x3fff)]:[le(26)&0x3fff,le(28)&0x3fff];
  else if(b[0]===0xff&&b[1]===0xd8){b=read((data.length-at)*.75);let turn=false;
   for(let p=2;p+9<b.length;){if(b[p]!==0xff){p++;continue}const m=b[p+1];if(m===0xff){p++;continue}if(m>=0xd0&&m<=0xd9||m===1){p+=2;continue}
    if(m===0xe1&&is(p+4,'Exif')){const t=p+10,L=is(t,'II'),g=(o,n)=>L?le(o,n):be(o,n),d=t+g(t+4,4);for(let k=0,n=g(d,2);k<n;k++)if(g(d+2+k*12,2)===0x112)turn=g(d+10+k*12,2)>4}
    if(m>=0xc0&&m<=0xcf&&![0xc4,0xc8,0xcc].includes(m)){r=[be(p+7),be(p+5)];if(turn)r.reverse();break}p+=2+be(p+2)}}
 }catch{}
 if(!r||!(r[0]>0&&r[1]>0))r=[1000,1000];sizes.set(id,r);if(sizes.size>400)sizes.delete(sizes.keys().next().value);return r
}
const n1=v=>Math.round(v*10)/10,wide=s=>[...String(s)].reduce((a,ch)=>a+(ch.charCodeAt(0)>255?1:.58),0);
// 딱 가릴 곳만, 길이는 안 보이게 (2026-12-28 사용자 '다른 구조물들까지 안 보이고 그냥 다 가려지잖아. 딱 가릴 부분만 가리고, 길이 추정 안 되게 ?만 딱 들어갈 작은 사각형'): what is covered is the box the card has and
// never more. It gets no edge and no colour of its own — the photo just outside it is drawn over it from all four sides (thin strips, pulled across). Of two
// opposite sides the lighter wins, of the two pairs the darker: a line or a letter that arrives on one side leaves no streak, on white paper as on a dark photo. On it stands one small square, the same for every name of the photo, so nothing says how long the name was.
// Nothing under the box is ever read for this: the strips lie outside it. A drawn circle or a box far bigger than a name covers a part of the picture, not a name: it stays a plain cover.
export const isName=m=>m.shape!=='ellipse'&&m.w<=.6&&m.h<=.2;
// → {side, spots:[{x,y,at:-1|0|1} — the square begins at, is centred on, or ends at x — or null for a plain cover]} in photo pixels, in the order of masks. Names that begin under each other keep the square where they begin,
// names that end under each other where they end (that is where their lines arrive); a name by itself has it in the middle.
export function markSpots(masks,W,H){const u=Math.max(W,H)/1000,L=masks.map((m,i)=>({i,x:m.x*W,y:m.y*H,w:m.w*W,h:m.h*H,ok:isName(m)&&m.w>0&&m.h>0})),names=L.filter(b=>b.ok),hs=names.map(b=>Math.min(b.h,b.w)).sort((a,b)=>a-b),side=Math.max(18*u,Math.min(40*u,(hs[hs.length>>1]||0)*.92)),spots=L.map(()=>null);
 for(const b of names){const near=k=>names.filter(o=>o!==b&&Math.abs(k(o)-k(b))<9*u).length,l=near(o=>o.x),r=near(o=>o.x+o.w),at=l&&l>=r?-1:r?1:0;
  spots[b.i]={x:at<0?b.x+2*u:at?b.x+b.w-2*u:b.x+b.w/2,y:b.y+b.h/2,at}}
 return{side,spots}}
// the photo's own surroundings over a box
function blend(b,W,H,u){const g=6*u,s=Math.max(1,2*u),e=2.8*u,X=Math.max(0,b.x-e),Y=Math.max(0,b.y-e),w=Math.min(W,b.x+b.w+e)-X,h=Math.min(H,b.y+b.h+e)-Y, // 2.8 wider than the box (the line of a box that was already drawn on the photo: Safari left a hair of it at 1.5), the strips 6 further out, past that line
  cut=([x,y,cw,ch])=>x<0||y<0||x+cw>W||y+ch>H?'':'<svg x="'+n1(-3*u)+'" y="'+n1(-3*u)+'" width="'+n1(w+6*u)+'" height="'+n1(h+6*u)+'" viewBox="'+[x,y,cw,ch].map(n1).join(' ')+'" preserveAspectRatio="none"><use href="#ph"/></svg>',
  pair=(p,q)=>{const a=cut(p),c=cut(q);return a&&c?a+'<g style="mix-blend-mode:lighten">'+c+'</g>':a+c},group=(t,mode='')=>'<g style="isolation:isolate'+mode+'">'+t+'</g>',tb=pair([X,Y-g-s,w,s],[X,Y+h+g,w,s]),lr=pair([X-g-s,Y,s,h],[X+w+g,Y,s,h]);
 return '<svg x="'+n1(X)+'" y="'+n1(Y)+'" width="'+n1(w)+'" height="'+n1(h)+'">'+group(tb&&lr?group(tb)+group(lr,';mix-blend-mode:darken'):tb||lr||'<rect width="100%" height="100%" fill="#fff"/>')+'</svg>'} // the strips reach 3 past the box and one clip cuts them all: no half-covered last pixel for a line to show in
function boxes(masks,W,H,open,at=null){at??=(({side,spots})=>({side,spot:new Map(masks.map((m,i)=>[m,spots[i]]))}))(markSpots(masks,W,H));
 const u=Math.max(W,H)/1000,pos=m=>({x:m.x*W,y:m.y*H,w:m.w*W,h:m.h*H,round:m.shape==='ellipse'}),rect=(b,fill,line,t)=>b.round?'<ellipse cx="'+n1(b.x+b.w/2)+'" cy="'+n1(b.y+b.h/2)+'" rx="'+n1(b.w/2)+'" ry="'+n1(b.h/2)+'" fill="'+fill+'" stroke="'+line+'" stroke-width="'+n1(t*u)+'"/>':'<rect x="'+n1(b.x)+'" y="'+n1(b.y)+'" width="'+n1(b.w)+'" height="'+n1(b.h)+'"'+(b.soft?' rx="'+n1(b.h*.16)+'"':'')+' fill="'+fill+'" stroke="'+line+'" stroke-width="'+n1(t*u)+'"/>',
  text=(x,y,size,fill,t,extra='')=>'<text x="'+n1(x)+'" y="'+n1(y+size*.36)+'" font-size="'+n1(size)+'" fill="'+fill+'" text-anchor="middle"'+extra+'>'+t+'</text>';
 if(open)return boxes(masks.filter(m=>m.keep),W,H,false,at)+masks.filter(m=>m.kind==='ask').map(m=>rect(pos(m),'none',ASK,3)).join('');
 const list=[...masks].sort((a,b)=>(a.kind==='ask')-(b.kind==='ask'));
 return list.filter(m=>at.spot.get(m)).map(m=>blend(pos(m),W,H,u)).join('')+list.map(m=>{const ask=m.kind==='ask',spot=at.spot.get(m),hint=ask&&m.hint?'('+m.hint+')':'';let b=pos(m);
  if(spot){const S=at.side,w=S*((m.num?.9:0)+(ask||!m.num?1:.1))+(hint?S*.5*wide(hint):0);b={x:Math.max(u,Math.min(W-w-u,spot.x-w*(spot.at+1)/2)),y:Math.max(u,Math.min(H-S-u,spot.y-S/2)),w,h:S,soft:true}} // a hint or a number makes it wider: both are there to be read
  const cy=b.y+b.h/2;let out=rect(b,ask?'rgb(255,228,228)':'#fff',ask?ASK:'#111',ask?3:2),left=0;
  if(m.num){const r=Math.min(b.h*.38,spot?b.h:b.w*.2,20*u),cx=b.x+r+Math.min(b.h*.1,5*u);out+='<circle cx="'+n1(cx)+'" cy="'+n1(cy)+'" r="'+n1(r)+'" fill="#111"/>'+text(cx,cy,r*(String(m.num).length>1?1.1:1.45),'#fff',esc(m.num));left=cx+r-b.x}
  if(ask){const room=b.w-left-(spot?3:8)*u,size=Math.min(b.h*.78,44*u,room/(hint?.7+.62*wide(hint):.7));
   out+=text(b.x+left+(b.w-left)/2,cy,size,ASK,'?'+(hint?'<tspan font-size="'+n1(size*.6)+'" dx="'+n1(size*.16)+'" dy="'+n1(-size*.07)+'">'+esc(hint)+'</tspan>':''))}
  return out}).join('')
}
// arrows and other marks drawn on the photo go into the same picture (they live in a 0–1 space like the boxes)
const arrows=(marks,W,H)=>marks.map(a=>{const c=/^#[0-9a-f]{6}$/i.test(a.color)?a.color:'#D34B4B',x=a.x*W,y=a.y*H,w=a.w*W,h=a.h*H,u=Math.max(W,H)/1000,line='fill="none" stroke="'+c+'" stroke-width="'+n1(4*u)+'"';if(![x,y,w,h].every(Number.isFinite))return '';
 if(a.type==='rect')return '<rect x="'+n1(Math.min(x,x+w))+'" y="'+n1(Math.min(y,y+h))+'" width="'+n1(Math.abs(w))+'" height="'+n1(Math.abs(h))+'" '+line+'/>';if(a.type==='ellipse')return '<ellipse cx="'+n1(x+w/2)+'" cy="'+n1(y+h/2)+'" rx="'+n1(Math.abs(w/2))+'" ry="'+n1(Math.abs(h/2))+'" '+line+'/>';
 if(a.type==='text')return '<text x="'+n1(x)+'" y="'+n1(y)+'" fill="'+c+'" font-size="'+n1(35*u)+'">'+esc(a.text)+'</text>';
 const L=Math.hypot(w,h)||1,s=Math.min(17*u,L*.6),dx=w/L,dy=h/L,ex=x+w,ey=y+h,bx=ex-dx*s,by=ey-dy*s;return '<path d="M'+n1(x)+' '+n1(y)+'L'+n1(bx)+' '+n1(by)+'" '+line+'/><path d="M'+n1(ex)+' '+n1(ey)+'L'+n1(bx-dy*s*.5)+' '+n1(by+dx*s*.5)+'L'+n1(bx+dy*s*.5)+' '+n1(by-dx*s*.5)+'z" fill="'+c+'"/>'}).join('');
export function coverSvg(data,{masks,marks=[],open=false}){const [W,H]=photoSize(data);
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" font-family="-apple-system,BlinkMacSystemFont,\'Apple SD Gothic Neo\',\'Malgun Gothic\',sans-serif" font-weight="700"><defs><image id="ph" width="'+W+'" height="'+H+'" href="'+data+'"/></defs><use href="#ph"/>'+arrows(marks,W,H)+boxes(masks,W,H,open)+'</svg>'}
// a set of covers is named by a number, so a photo still on its way can say in its address what must be on it when it comes (app.mjs photos.hear)
export function coverName(o){const k=JSON.stringify([o.masks,o.marks||[],!!o.open]);let n=kinds.get(k);if(n==null){n=names.length;names.push(o);kinds.set(k,n)}return n}
export function coverUrl(data,name){const k=name+'|'+idOf(data),had=made.get(k);if(had){made.delete(k);made.set(k,had);return had}
 const u=URL.createObjectURL(new Blob([coverSvg(data,names[name])],{type:'image/svg+xml'}));made.set(k,u);for(const [o,x] of made){if(made.size<=KEEP)break;made.delete(o);URL.revokeObjectURL(x)}return u}
// for a page of its own (print): the picture itself, nothing to be kept alive
export const coverData=(data,name)=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(coverSvg(data,names[name]));
export const coverMark=n=>'#m'+n,markOf=u=>{const m=/#m(\d+)#cold-/.exec(u||'');return m?Number(m[1]):null};
