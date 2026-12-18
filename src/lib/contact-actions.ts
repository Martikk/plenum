export function teamsVideo(email?:string){
 const address=email?.trim();
 if(!address || !/^[a-z\d._+'-]+@[a-z\d.-]+\.[a-z]{2,}$/i.test(address))return null;
 const url=new URL("https://teams.microsoft.com/l/call/0/0");
 url.searchParams.set("users",address);
 url.searchParams.set("withVideo","true");
 return url.href
}
export function checkPriority(w:{urgency:string;closed?:boolean;kind:string;customerRequest?:string}){
 return w.kind==="WO"&&!w.closed&&w.urgency!=="High"&&/\bemergency\b/i.test(w.customerRequest||"")
}
