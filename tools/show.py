import json,re,sys
d=json.load(open('data/tanach.json',encoding='utf-8'))
T=re.compile(r'[֑-ֽ֯׀]')
for r in sys.stdin.read().split(';'):
    r=r.strip()
    if not r: continue
    *b,c,v=r.split(); b=' '.join(b)
    try: t=T.sub('',re.sub(r'<span[^>]*>.*?</span>','',d[b]['ch'][c][v])).replace('|','')
    except KeyError: t='!!! MISSING'
    print(f"{r} — {t}")
