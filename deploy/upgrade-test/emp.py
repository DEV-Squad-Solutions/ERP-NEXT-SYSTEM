import json
from api import *
s,l=login(); s,t=call("POST","/auth/select-company",{"selectionToken":l["selectionToken"],"companyId":3}); tok=t["accessToken"]
ids=[1]
for i in range(2,26):
    s,e=call("POST","/Employees",{"name":f"Upg Emp {i}","jobTitle":"x","phoneNumber":None,"email":None,"address":None,"type":"Monthly" if i%2 else "Daily","salary":3000+i*100,"requiredWorkingDaysPerMonth":26,"isActive":True},tok); ids.append(e["id"]) if s==201 else print(s,e)
ok=0
for k,eid in enumerate(ids):
    for m in (1,2):
        s,r=call("POST","/PayrollEntries",{"startDate":f"2026-0{m+3}-01","endDate":f"2026-0{m+3}-28","employeeId":eid,"bonus":50*m,"deduction":10,"isSalaryMoveToEmployeeAccount":True},tok)
        if s in(200,201): ok+=1
        elif ok<2 and k<2: print("PAY",s,str(r)[:300])
print("payroll",ok,"employees",len(ids))
