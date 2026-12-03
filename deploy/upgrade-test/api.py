import json,urllib.request,sys
B="http://127.0.0.1:5055/api/v1"
def call(m,p,body=None,tok=None):
    r=urllib.request.Request(B+p,method=m,data=json.dumps(body).encode() if body is not None else None,headers={"content-type":"application/json",**({"Authorization":"Bearer "+tok} if tok else {})})
    try:
        with urllib.request.urlopen(r,timeout=60) as x: t=x.read(); return x.status,(json.loads(t) if t else None)
    except urllib.error.HTTPError as e: return e.code,e.read().decode()[:400]
def login(company_index=0):
    s,l=call("POST","/auth/login",{"userName":"admin","password":"P@ssword123"})
    return s,l
if __name__=="__main__":
    s,l=login(); print(s, json.dumps(l)[:700])
