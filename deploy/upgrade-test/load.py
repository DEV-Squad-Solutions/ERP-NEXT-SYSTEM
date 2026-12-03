import json,random,sys
from api import *
random.seed(7)
N_INV=int(sys.argv[1]); N_V=int(sys.argv[2])
tot={"inv":0,"vou":0,"err":0}
for cid in (1,2,3):
    s,l=login(); s,t=call("POST","/auth/select-company",{"selectionToken":l["selectionToken"],"companyId":cid}); tok=t["accessToken"]
    s,lst=call("GET","/Invoices?PageSize=50",tok=tok)
    base=[i for i in lst["items"] if i["invoiceType"]=="Sales" and i["contentType"]=="Items"][0]
    s,d=call("GET",f"/Invoices/{base['id']}",tok=tok)
    s,items=call("GET","/Items?PageSize=40",tok=tok); ids=[x["id"] for x in items["items"]]
    for n in range(N_INV):
        typ=random.choice(["Sales","Sales","Purchase"])
        lines=[{"itemId":random.choice(ids),"count":1,"weight":random.randint(1,5),"quantity":random.randint(1,5),"price":random.randint(5,90),"notes":None} for _ in range(random.randint(1,4))]
        body={k:d.get(k) for k in ["itemsCategoryId","contentType","paymentTerm","invoiceDate","dueDate","storeId","businessPartnerId","partnerInvoiceNo","cashboxId","exchangeRate","wbWeight","wbScaleDifference","wbDiscount","containerStoreId","countryId","driverId","actualDriverName","usesExternalDriver","externalDriverName","vehicleNumber","exportInvoiceCode","discountAmount","paidAmount","notes"]}
        body["wbWeight"]=body.pop("wbWeight") or 0; 
        body["wbDiscount"] = body["wbDiscount"] or 0; body["wbScaleDifference"]=body["wbScaleDifference"] or 0
        body["wbWeight"]; body["WBWeight"]=body.pop("wbWeight"); body["WBScaleDifference"]=body.pop("wbScaleDifference"); body["WBDiscount"]=body.pop("wbDiscount")
        body.update(invoiceNumber=f"UPG-{cid}-B{n}",invoiceType=typ,lines=lines,containerLines=[],paidAmount=0,paymentTerm="Credit",dueDate=d["dueDate"])
        s,r=call("POST","/Invoices",body,tok)
        if s in(200,201): tot["inv"]+=1
        else:
            tot["err"]+=1
            if tot["err"]<4: print("INV",s,str(r)[:300])
    s,cl=call("GET","/CashVouchers?PageSize=5",tok=tok)
    vb=cl["items"][0]
    for n in range(N_V):
        b={k:vb.get(k) for k in ["voucherDate","direction","cashboxId","cashMovementTypeId","partyType","employeeId","businessPartnerId","driverId","driverTripId","externalPartyName","referenceNumber","description","notes"]}
        b.update(voucherNumber=f"UPGV-{cid}-B{n}",amount=random.randint(10,500),exchangeRate=None)
        s,r=call("POST","/CashVouchers",b,tok)
        if s in(200,201): tot["vou"]+=1
        else:
            tot["err"]+=1
            if tot["err"]<8: print("VOU",s,str(r)[:300])
print(tot)
