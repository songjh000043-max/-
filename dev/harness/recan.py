import json,sys
tl=json.load(open(sys.argv[1]))
t0=tl[0]['t']
def runs(key,pred):
    out=[];start=None
    for i,f in enumerate(tl):
        p=pred(f)
        if p and start is None:start=i
        if not p and start is not None:out.append((start,i));start=None
    return out
print('frames',len(tl),'dur',tl[-1]['t']-t0)
print('== veil episodes')
for a,b in runs('v',lambda f:f['v']==1 and not f['g'] and not f['dl']):
    d=tl[b]['t']-tl[a]['t'];print(f"{tl[a]['t']-t0:6} {d:5}ms  [{tl[a-1]['ti'] if a else ''}] -> [{tl[b]['ti']}] route {tl[a-1]['route'] if a else ''}->{tl[b]['route']}")
print('== tip opacity dips (<.9) not at step change')
for a,b in runs('tp',lambda f:0<=f['tp']<0.9):
    d=tl[b]['t']-tl[a]['t'];same=tl[a-1]['ti']==tl[b]['ti'] if a else False
    print(f"{tl[a]['t']-t0:6} {d:5}ms [{tl[a-1]['ti'] if a else ''}]->[{tl[b]['ti']}] {'SAME-STEP' if same else ''}")
print('== tip hidden toggles')
for a,b in runs('tph',lambda f:f['tp']==-1 and not f['g'] and not f['dl']):
    print(f"{tl[a]['t']-t0:6} {tl[b]['t']-tl[a]['t']:5}ms [{tl[a-1]['ti'] if a else ''}]->[{tl[b]['ti']}]")
print('== mini toggles')
prev=None
for f in tl:
    if prev is not None and f['mi']!=prev['mi']:print(f"{f['t']-t0:6} mini {prev['mi']}->{f['mi']} [{f['ti']}] route {f['route']}")
    prev=f
print('== hole jumps (>50px/frame, not veiled)')
prev=None
for f in tl:
    if prev and f['hr'] and prev['hr'] and not f['v'] and not prev['v'] and not f['g']:
        cx=lambda r:(r[0]+r[2]/2,r[1]+r[3]/2);a,b=cx(prev['hr']),cx(f['hr']);d=((a[0]-b[0])**2+(a[1]-b[1])**2)**.5
        dw=abs(prev['hr'][2]-f['hr'][2])+abs(prev['hr'][3]-f['hr'][3])
        if d>50 or dw>80:print(f"{f['t']-t0:6} jump {d:.0f}px dsize {dw} [{prev['ti']}]->[{f['ti']}] {prev['hr']}->{f['hr']} dt {f['t']-prev['t']}")
    prev=f
print('== ring display toggles while not veiled')
prev=None
for f in tl:
    if prev and f['rd']!=prev['rd'] and not f['g']:print(f"{f['t']-t0:6} ring {prev['rd']}->{f['rd']} [{f['ti']}] v{f['v']}")
    prev=f
