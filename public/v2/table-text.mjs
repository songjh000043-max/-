// Plain-text explanations with optional tables.
// Tables are stored as Markdown pipe tables inside the ordinary text field, so they
// survive JSON import/export, sync and older app versions unchanged:
//   | 구분 | 내치핵 | 외치핵 |
//   |---|---|---|
//   | 위치 | Dentate line 상방 | 하방 |
// Tab-separated rows (e.g. copied from Excel/Sheets) are also shown as a table.

const escHtml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const inline=v=>escHtml(v).replace(/&lt;br\s*\/?&gt;/gi,'<br>').replace(/\*\*([^*\n]+?)\*\*/g,'<strong>$1</strong>');
const isPipeRow=line=>/^\s*\|.*\|\s*$/.test(line)&&splitPipe(line).length>=2;
const isSeparator=line=>/^\s*\|/.test(line)&&splitPipe(line).every(c=>/^:?-{2,}:?$/.test(c));
function splitPipe(line){const body=line.trim().replace(/^\|/,'').replace(/\|$/,'');return body.split(/(?<!\\)\|/).map(c=>c.trim().replace(/\\\|/g,'|'))}
const isTabRow=line=>line.includes('\t')&&line.trim()!=='';

// Uneven rows (user 2026-12-20 '종족값은 한 줄에 여러 칸, 위아래는 많을 필요 없어'): a row with fewer cells lets its last cell fill the rest of the row
// (trailing empty cells — e.g. merged cells pasted from Excel — count as fewer). A cell that is just ^ joins the cell above it; an empty first cell
// does too, so a label can stand beside several rows (특성 → 심록 / 엽록소 with their notes).
function tableHtml(head,rows){
 const trim=r=>{const a=[...r];while(a.length>1&&a[a.length-1]==='')a.pop();return a};
 const H=head?trim(head):null,R=rows.map(trim),width=Math.max(H?.length||0,...R.map(r=>r.length));
 const lay=(list,merge)=>{const grid=[];return list.map((r,ri)=>{grid[ri]=[];return r.map((text,ci)=>{
   const span=ci===r.length-1?width-ci:1,up=ri>0?grid[ri-1][ci]:null,join=merge&&up&&up.col===ci&&up.span===span&&(text==='^'||ci===0&&text==='');
   if(join){up.rows++;for(let k=0;k<span;k++)grid[ri][ci+k]=up;return null}
   const cell={text:text==='^'?'':text,col:ci,span,rows:1};for(let k=0;k<span;k++)grid[ri][ci+k]=cell;return cell})})};
 const html=(list,tag)=>list.map(r=>'<tr>'+r.filter(Boolean).map(c=>'<'+tag+(c.span>1?' colspan="'+c.span+'"':'')+(c.rows>1?' rowspan="'+c.rows+'"':'')+(c.col===0?' class="tc0'+([...c.text].length<=12?' tc-nw':'')+'"':'')+'>'+inline(c.text)+'</'+tag+'>').join('')+'</tr>').join('');
 return '<div class="text-table-wrap"><table class="text-table">'+(H?'<thead>'+html(lay([H],false),'th')+'</thead>':'')+'<tbody>'+html(lay(R,true),'td')+'</tbody></table></div>'
}

/** Splits text into paragraphs and tables. */
export function textBlocks(text){
 const lines=String(text??'').replace(/\r\n?/g,'\n').split('\n'),out=[];let buf=[];
 const flush=()=>{if(buf.length){const t=buf.join('\n').replace(/^\n+|\n+$/g,'');if(t)out.push({kind:'text',text:t});buf=[]}};
 for(let i=0;i<lines.length;){
  if(isPipeRow(lines[i])&&!isSeparator(lines[i])){
   let j=i;const rows=[];let head=null;
   while(j<lines.length&&isPipeRow(lines[j])){if(isSeparator(lines[j])){if(j===i+1&&!head)head=rows.shift()||null}else rows.push(splitPipe(lines[j]));j++}
   if(head||rows.length>=2){flush();out.push({kind:'table',head,rows});i=j;continue}
  }
  if(isTabRow(lines[i])&&isTabRow(lines[i+1]??'')){
   let j=i;const rows=[];while(j<lines.length&&isTabRow(lines[j]))rows.push(lines[j++].split('\t').map(c=>c.trim()));
   flush();out.push({kind:'table',head:null,rows});i=j;continue
  }
  buf.push(lines[i]);i++
 }
 flush();return out
}

export const hasTable=text=>textBlocks(text).some(b=>b.kind==='table');

/** Safe HTML for an explanation: escaped text with line breaks kept, plus tables. */
export function explanationHtml(text){
 return textBlocks(text).map(b=>b.kind==='table'?tableHtml(b.head,b.rows):'<div class="text-block">'+inline(b.text)+'</div>').join('')
}

/** Parses tab-separated clipboard text (Excel/Sheets quoting included). */
export function parseTSV(text){
 const src=String(text??'').replace(/\r\n?/g,'\n').replace(/\n+$/,''),rows=[];let row=[],cell='',q=false;
 for(let i=0;i<src.length;i++){const ch=src[i];
  if(q){if(ch==='"'){if(src[i+1]==='"'){cell+='"';i++}else q=false}else cell+=ch;continue}
  if(ch==='"'&&cell==='')q=true;else if(ch==='\t'){row.push(cell);cell=''}else if(ch==='\n'){row.push(cell);rows.push(row);row=[];cell=''}else cell+=ch
 }
 row.push(cell);rows.push(row);return rows
}

/** Converts pasted spreadsheet cells to a pipe table, or null when it is not tabular. */
export function tsvToTable(text){
 if(!String(text??'').includes('\t'))return null;
 const rows=parseTSV(text).filter(r=>r.some(c=>c.trim()));if(rows.length<2)return null;
 const width=Math.max(...rows.map(r=>r.length));if(width<2)return null;
 const cell=c=>String(c??'').trim().replace(/\n+/g,'<br>').replace(/\|/g,'\\|')||' ';
 const line=r=>'| '+Array.from({length:width},(_,i)=>cell(r[i])).join(' | ')+' |';
 return [line(rows[0]),'|'+Array(width).fill('---').join('|')+'|',...rows.slice(1).map(line)].join('\n')
}

export const TABLE_TEMPLATE='| 구분 | 내용 |\n|---|---|\n|  |  |\n|  |  |';
const TABLE_FIELDS='#explanation,#quick-explanation,textarea[data-field="explanation"],#quick-front,textarea[data-field="front"]:not([data-cz-src])'; // questions take tables too (2026-12-17)

function insertAtCursor(el,text,{selectFrom=null}={}){
 el.focus();const start=el.selectionStart??el.value.length,end=el.selectionEnd??start;
 const before=el.value.slice(0,start),lead=before&&!before.endsWith('\n')?'\n':'',after=el.value.slice(end),trail=after&&!after.startsWith('\n')?'\n':'';
 const insert=lead+text+trail;
 // execCommand keeps the browser undo stack; fall back to setRangeText.
 if(!(document.queryCommandSupported?.('insertText')&&document.execCommand('insertText',false,insert))){el.setRangeText(insert,start,end,'end');el.dispatchEvent(new Event('input',{bubbles:true}))}
 if(selectFrom!==null){const p=start+lead.length+selectFrom;el.setSelectionRange(p,p)}
}

/** Paste-from-spreadsheet and the "표" button for every explanation field. */
export function bindTableTools(root=document){
 root.addEventListener('paste',e=>{
  const el=e.target;if(!(el instanceof HTMLTextAreaElement)||!el.matches(TABLE_FIELDS))return;
  const table=tsvToTable(e.clipboardData?.getData('text/plain'));if(!table)return;
  e.preventDefault();e.stopImmediatePropagation();insertAtCursor(el,table)
 },true);
 root.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-insert-table]');if(!b)return;
  e.preventDefault();e.stopImmediatePropagation();
  const field=b.closest('.table-field')?.querySelector('textarea');if(!field)return;
  insertAtCursor(field,TABLE_TEMPLATE,{selectFrom:TABLE_TEMPLATE.indexOf('|  |')+2})
 },true)
}

/** Label row with the table button, placed directly above an explanation textarea. */
export const tableFieldHead=(label,forId='')=>'<div class="table-field-head"><label'+(forId?' for="'+forId+'"':'')+'>'+escHtml(label)+'</label><button type="button" class="table-insert" data-insert-table title="표 넣기 · 엑셀/시트에서 복사해 붙여넣어도 표가 됩니다" aria-label="'+escHtml(label)+'에 표 넣기"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="M3.5 10h17M3.5 14.8h17M10 10v9.5"/></svg>표</button></div>';

/** Plain text for pasting into an AI chat: paragraphs as they are, every table (pipe or tab-separated) as a Markdown table. */
export function textForAI(text){
 const cell=v=>String(v??'').replace(/\|/g,'\\|').replace(/\s*\n\s*/g,' ').trim();
 const table=({head,rows})=>{const h=head||rows[0]||[],body=head?rows:rows.slice(1),n=Math.max(h.length,...body.map(r=>r.length),1),line=r=>'| '+Array.from({length:n},(_,i)=>cell(r[i])).join(' | ')+' |';return [line(h),'|'+Array(n).fill(' --- ').join('|')+'|',...body.map(line)].join('\n')};
 return textBlocks(text).map(b=>b.kind==='table'?table(b):b.text).join('\n\n').trim()
}
