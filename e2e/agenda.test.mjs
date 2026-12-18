import test from "node:test"
import assert from "node:assert/strict"
import {agenda,calendar} from "../src/lib/agenda.ts"
test("exports open dates only, excludes dependent work, folds and escapes calendar text",()=>{
 const p={id:7,name:"Фаза".repeat(22),status:"Active",milestones:[{id:1,start:"2026-12-30",due:"2026-12-31",text:"A, B\nEND:VEVENT"},{id:2,due:"2027-01-01",afterId:1,text:"Blocked"},{id:3,status:"On hold",text:"Waiting"},{id:4,text:"Done",done:true,due:"2026-11-02"}]}
 const rows=agenda([p,{...p,status:"Done"}])
 assert.equal(rows.length,3)
 const data=calendar(rows,"office")
 assert.equal(data.match(/BEGIN:VEVENT/g).length,1)
 assert.match(data,/DTEND;VALUE=DATE:20270101/)
 assert.ok(data.split("\r\n").every(x=>Buffer.byteLength(x)<=75))
 assert.ok(data.replaceAll("\r\n ","").includes("A\\, B\\nEND:VEVENT"))
 p.milestones[0].done=true
 assert.equal(agenda([p])[0].blocked,false)
})
