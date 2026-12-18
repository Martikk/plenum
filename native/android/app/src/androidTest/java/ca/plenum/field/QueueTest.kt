package ca.plenum.field

import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONObject
import org.junit.Test
import org.junit.Assume.assumeTrue

class QueueTest {
 @Test fun offlineVisit(){
  val runner=InstrumentationRegistry.getInstrumentation()
  val ctx=runner.targetContext
  val assets=runner.context.assets
  assumeTrue(assets.list("")!!.contains("visit.local.json"))
  val fixture=JSONObject(assets.open("visit.local.json").bufferedReader().use{it.readText()})
  val job=Store(ctx,4187).use{
   check(it.sync(JSONObject().put("email","tech@plenum.demo").put("password",fixture.getString("password")))=="Up to date")
   it.read().jobs.first()
  }
  val items=fixture.getJSONArray("items")
  Store(ctx,1).use{db->
   val t=System.currentTimeMillis()-5000000
   for(i in 0 until items.length()){
    val a=items.getJSONObject(i).put("at",(t+i+(if(i>=3)3600000 else 0)).toString())
    db.add(job,a.getString("kind"),a)
   }
   check(runCatching{db.sync()}.isFailure)
  }
  Store(ctx,4187).use{db->
   check(db.read().notes.size==9)
   check(db.read().jobs.none{it.getInt("id")==job.getInt("id")})
   check(db.sync()=="Up to date")
   check(db.read().notes.isEmpty())
   check(db.sync()=="Up to date")
   check(db.read().jobs.none{it.getInt("id")==job.getInt("id")})
  }
 }
}
