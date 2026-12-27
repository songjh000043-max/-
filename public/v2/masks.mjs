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
// 글자 길이로 유추되지 않게 (2026-12-28 사용자 '사진 가리기로 만들었을 때 글자의 길이로 유추가 돼버리는 게 아쉬워'): a box fits its name, so a short box is a short name and a tall one a name of
// two lines. Only what is drawn changes, the cards keep their boxes: names that stand in one column all get the column's width and the height of its tallest name, up to half way to the
// next one. It comes from the whole set of boxes, never from which one is asked, so the picture is the same for every card of a photo, and a box always covers what it covered.
// Drawn shapes (원형) and boxes far bigger than a name stay as they are; so does what they cover — nothing grows over them. → [{x,y,w,h}] of the photo, in the order of masks
export function evenBoxes(masks,ratio=1){const all=masks.map((m,i)=>({i,x:m.x,y:m.y,r:m.x+m.w,b:m.y+m.h,w:m.w,h:m.h,name:m.shape!=='ellipse'&&m.w<=.45&&m.w>0&&m.h>0})),out=masks.map(m=>({x:m.x,y:m.y,w:m.w,h:m.h}));
 const hs=all.filter(b=>b.name).map(b=>b.h).sort((a,b)=>a-b),mid=hs[hs.length>>1]||0,tall=b=>b.h>mid*2.3||b.h>.2,cols=[];
 for(const b of all.filter(b=>b.name).sort((a,b)=>b.w-a.w||a.i-b.i)){const c=cols.find(c=>{const s=c[0],both=Math.min(s.r,b.r)-Math.max(s.x,b.x);return both>=b.w*.6||both>0&&(Math.abs(b.x-s.x)<.06||Math.abs(b.r-s.r)<.06)});if(c)c.push(b);else cols.push([b])}
 const spans=cols.map(c=>({x:Math.min(...c.map(b=>b.x)),r:Math.max(...c.map(b=>b.r))})),widest=Math.max(0,...spans.map(s=>s.r-s.x)),line=Math.min(...hs),PAD=.004;
 cols.forEach((c,k)=>{const {x,r}=spans[k],want=c.length>2?r-x:Math.min(.3,Math.max(r-x,widest,line*8/ratio)),more=Math.max(0,want-(r-x)),right=(x+r)/2>.5; // one or two names tell their length by themselves: as wide as the widest column, away from the middle of the photo
  let L=x-(right?0:more),Q=r+(right?more:0);if(Q>1-PAD){L=Math.min(x,Math.max(x-.06,L-(Q-1+PAD)));Q=Math.max(r,1-PAD)}if(L<PAD){Q=Math.max(r,Math.min(r+.06,Q+PAD-L));L=Math.min(x,PAD)}
  const names=c.filter(b=>!tall(b)),H=Math.max(0,...names.map(b=>b.h));c.sort((a,b)=>a.y+a.b-b.y-b.b);
  c.forEach((b,n)=>{const cy=(b.y+b.b)/2,h=tall(b)?b.h:H;let t=cy-h/2,e=cy+h/2;
   for(const [o,up] of [[c[n-1],true],[c[n+1],false]]){if(!o)continue;const om=(o.y+o.b)/2,half=(cy+om)/2;if(up)t=Math.max(t,Math.max(half,o.b)+PAD/2);else e=Math.min(e,Math.min(half,o.y)-PAD/2)}
   t=Math.max(0,Math.min(t,b.y));e=Math.min(1,Math.max(e,b.b));let l=Math.min(L,b.x),q=Math.max(Q,b.r);
   for(const o of all){if(c.includes(o)||o.y>=e||o.b<=t)continue;if(o.x>=b.r-PAD)q=Math.max(b.r,Math.min(q,o.x-PAD));else if(o.r<=b.x+PAD)l=Math.min(b.x,Math.max(l,o.r+PAD));else if(o.y>=b.b-PAD)e=Math.max(b.b,Math.min(e,o.y-PAD/2));else if(o.b<=b.y+PAD)t=Math.min(b.y,Math.max(t,o.b+PAD/2))}
   out[b.i]={x:l,y:t,w:q-l,h:e-t}})});
 return out}
function boxes(masks,W,H,open,at=null){at??=new Map(evenBoxes(masks,W/H).map((b,i)=>[masks[i],b]));
 const u=Math.max(W,H)/1000,pos=m=>{const b=at.get(m);return{x:b.x*W,y:b.y*H,w:b.w*W,h:b.h*H,round:m.shape==='ellipse'}},rect=(b,fill,line,t)=>b.round?'<ellipse cx="'+n1(b.x+b.w/2)+'" cy="'+n1(b.y+b.h/2)+'" rx="'+n1(b.w/2)+'" ry="'+n1(b.h/2)+'" fill="'+fill+'" stroke="'+line+'" stroke-width="'+n1(t*u)+'"/>':'<rect x="'+n1(b.x)+'" y="'+n1(b.y)+'" width="'+n1(b.w)+'" height="'+n1(b.h)+'" fill="'+fill+'" stroke="'+line+'" stroke-width="'+n1(t*u)+'"/>',
  text=(x,y,size,fill,t,extra='')=>'<text x="'+n1(x)+'" y="'+n1(y+size*.36)+'" font-size="'+n1(size)+'" fill="'+fill+'" text-anchor="middle"'+extra+'>'+t+'</text>';
 if(open)return boxes(masks.filter(m=>m.keep),W,H,false,at)+masks.filter(m=>m.kind==='ask').map(m=>rect(pos(m),'none',ASK,3)).join('');
 return [...masks].sort((a,b)=>(a.kind==='ask')-(b.kind==='ask')).map(m=>{const b=pos(m),ask=m.kind==='ask',cy=b.y+b.h/2;let out=rect(b,ask?'rgb(255,228,228)':'#fff',ask?ASK:'#111',ask?3:2),left=0;
  if(m.num){const r=Math.min(b.h*.38,b.w*.2,20*u),cx=b.x+r+Math.min(b.h*.1,5*u);out+='<circle cx="'+n1(cx)+'" cy="'+n1(cy)+'" r="'+n1(r)+'" fill="#111"/>'+text(cx,cy,r*(String(m.num).length>1?1.1:1.45),'#fff',esc(m.num));left=cx+r-b.x}
  if(ask){const hint=m.hint?'('+m.hint+')':'',room=b.w-left-8*u,size=Math.min(b.h*.78,44*u,room/(hint?.7+.62*wide(hint):.7));
   out+=text(b.x+left+(b.w-left)/2,cy,size,ASK,'?'+(hint?'<tspan font-size="'+n1(size*.6)+'" dx="'+n1(size*.16)+'" dy="'+n1(-size*.07)+'">'+esc(hint)+'</tspan>':''))}
  return out}).join('')
}
// arrows and other marks drawn on the photo go into the same picture (they live in a 0–1 space like the boxes)
const arrows=(marks,W,H)=>marks.map(a=>{const c=/^#[0-9a-f]{6}$/i.test(a.color)?a.color:'#D34B4B',x=a.x*W,y=a.y*H,w=a.w*W,h=a.h*H,u=Math.max(W,H)/1000,line='fill="none" stroke="'+c+'" stroke-width="'+n1(4*u)+'"';if(![x,y,w,h].every(Number.isFinite))return '';
 if(a.type==='rect')return '<rect x="'+n1(Math.min(x,x+w))+'" y="'+n1(Math.min(y,y+h))+'" width="'+n1(Math.abs(w))+'" height="'+n1(Math.abs(h))+'" '+line+'/>';if(a.type==='ellipse')return '<ellipse cx="'+n1(x+w/2)+'" cy="'+n1(y+h/2)+'" rx="'+n1(Math.abs(w/2))+'" ry="'+n1(Math.abs(h/2))+'" '+line+'/>';
 if(a.type==='text')return '<text x="'+n1(x)+'" y="'+n1(y)+'" fill="'+c+'" font-size="'+n1(35*u)+'">'+esc(a.text)+'</text>';
 const L=Math.hypot(w,h)||1,s=Math.min(17*u,L*.6),dx=w/L,dy=h/L,ex=x+w,ey=y+h,bx=ex-dx*s,by=ey-dy*s;return '<path d="M'+n1(x)+' '+n1(y)+'L'+n1(bx)+' '+n1(by)+'" '+line+'/><path d="M'+n1(ex)+' '+n1(ey)+'L'+n1(bx-dy*s*.5)+' '+n1(by+dx*s*.5)+'L'+n1(bx+dy*s*.5)+' '+n1(by-dx*s*.5)+'z" fill="'+c+'"/>'}).join('');
export function coverSvg(data,{masks,marks=[],open=false}){const [W,H]=photoSize(data);
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" font-family="-apple-system,BlinkMacSystemFont,\'Apple SD Gothic Neo\',\'Malgun Gothic\',sans-serif" font-weight="700"><image width="'+W+'" height="'+H+'" href="'+data+'"/>'+arrows(marks,W,H)+boxes(masks,W,H,open)+'</svg>'}
// a set of covers is named by a number, so a photo still on its way can say in its address what must be on it when it comes (app.mjs photos.hear)
export function coverName(o){const k=JSON.stringify([o.masks,o.marks||[],!!o.open]);let n=kinds.get(k);if(n==null){n=names.length;names.push(o);kinds.set(k,n)}return n}
export function coverUrl(data,name){const k=name+'|'+idOf(data),had=made.get(k);if(had){made.delete(k);made.set(k,had);return had}
 const u=URL.createObjectURL(new Blob([coverSvg(data,names[name])],{type:'image/svg+xml'}));made.set(k,u);for(const [o,x] of made){if(made.size<=KEEP)break;made.delete(o);URL.revokeObjectURL(x)}return u}
// for a page of its own (print): the picture itself, nothing to be kept alive
export const coverData=(data,name)=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(coverSvg(data,names[name]));
export const coverMark=n=>'#m'+n,markOf=u=>{const m=/#m(\d+)#cold-/.exec(u||'');return m?Number(m[1]):null};
