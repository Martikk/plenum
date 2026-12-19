import {ymd,bcStatHolidays} from "./logic";
import type {TimeOff} from "./types";
export function pricingDue(start:Date,days:number,calendar:TimeOff[]){
 const date=new Date(start);
 const holidays=new Set([date.getFullYear(),date.getFullYear()+1].flatMap(y=>bcStatHolidays(y).map(h=>h.date)));
 for(let n=0;n<days;){
  date.setDate(date.getDate()+1);
  const day=ymd(date);
  if(date.getDay()!==6&&date.getDay()!==0&&!holidays.has(day)&&!calendar.some(t=>t.personId===0&&t.kind==="Stat holiday"&&t.start<=day&&day<=t.end))n++;
 }
 return date;
}
