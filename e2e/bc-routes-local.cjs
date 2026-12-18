const assert = require("node:assert/strict");
const ts = require("typescript");
require.extensions[".ts"] = (m, path) => m._compile(ts.transpileModule(require("node:fs").readFileSync(path,"utf8"), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,path);
const {directions,stopLocation,routeDay}=require("../src/lib/bc-routes.ts");
assert.equal(routeDay("2026-05-01T03:00:00Z"),"2026-04-30");
assert.equal(routeDay("2026-05-01T00:05"),"2026-05-01");
assert.equal(stopLocation({address:"1 West St",city:"Vancouver"}),"1 West St, Vancouver, BC, Canada");
assert.equal(stopLocation({lat:49,lng:-123}),"49,-123");
assert.deepEqual(directions(["A","","C"]),[]);
assert.equal(new URL(directions(["A & B"])[0]).searchParams.get("destination"),"A & B");
for(let n=2;n<=25;n++){
 const stops=Array.from({length:n},(_,i)=>String(i));
 const result=[];
 for(const url of directions(stops)){
 const q=new URL(url).searchParams;
 assert.equal(q.get("travelmode"),"driving");
 if(result.length)assert.equal(result.at(-1),q.get("origin"));else result.push(q.get("origin"));
 const mid=q.get("waypoints")?.split("|")??[];
 assert.ok(mid.length<=3);
 result.push(...mid,q.get("destination"));
 }
 assert.deepEqual(result,stops);
}
console.log("BC dates, address fallback and routes through 25 stops passed");
