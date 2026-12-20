import json,sys
L=json.load(open(sys.argv[1]))
for r in L[:int(sys.argv[2]) if len(sys.argv)>2 else 40]:
    out=[str(r['t'])]
    for k in ['img','q','ans','head']:
        v=r[k]; out.append(k+'='+('-' if v is None else ','.join(map(str,v))))
    out+=['g'+str(r['ghosts']),'pin='+r.get('pin',''),'sc='+r.get('sc',''),'qs='+r.get('qs','')]
    print(' '.join(out))
