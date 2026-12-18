import assert from "node:assert/strict";
import {checkPriority,teamsVideo} from "../src/lib/contact-actions";
assert.equal(new URL(teamsVideo("ops+dispatch@example.org")!).searchParams.get("users"),"ops+dispatch@example.org")
assert.equal(teamsVideo("a@example.org,b@example.org"),null)
assert.equal(teamsVideo("a@example.org&users=b@example.org"),null)
const w={kind:"WO",urgency:"Medium",customerRequest:"EMERGENCY - check service"}
assert.equal(checkPriority(w),true)
assert.equal(checkPriority({...w,closed:true}),false)
assert.equal(checkPriority({...w,urgency:"High"}),false)
assert.equal(checkPriority({...w,kind:"QO"}),false)
