const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:process.env.CHROME_CHANNEL});
 const base='http://127.0.0.1:3127';
 try{
 for(const width of [1440,390]){
 const page=await b.newPage({viewport:{width,height:900}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
 page.setDefaultTimeout(18000);
 await page.goto(base+'/projects');
 const panel=page.getByRole('region',{name:'Project financial review'});
 await panel.locator('summary').click();
 await panel.getByRole('button',{name:'Losses'}).click();
 await panel.getByRole('button',{name:'All projects'}).click();
 const preview=panel.locator('button[aria-label^="Preview"]').first();
 await preview.click();
 await page.getByRole('dialog').waitFor();
 await page.keyboard.press('Escape');
 assert(await preview.evaluate(el=>document.activeElement===el));
 console.log('Projects',width,await page.evaluate(()=>document.documentElement.scrollWidth));
 await page.getByRole("button",{name:"More filters"}).first().click();
 await page.getByRole("button",{name:/^Deliveries/}).first().click();
 await page.goto(base+'/projects?id=2&view=Timeline');
 const ops=page.getByRole('region',{name:'Project operations'});
 await ops.locator('button[aria-pressed=true]').filter({hasText:'Timeline'}).waitFor();
 for(const name of ['Overview','Purchasing','Finance','Files','Work'])await ops.getByRole('button',{name,exact:true}).first().click();
 console.log('Project detail',width,await page.evaluate(()=>document.documentElement.scrollWidth));
 await page.goto(base+'/work-orders/view?id=43036&tab=materials');
 await page.getByRole('button',{name:'Create PO',exact:true}).first().click();
 const dialog=page.getByRole('dialog',{name:'Supplier purchase order'});
 await dialog.getByPlaceholder('Find or type a supplier').fill('QA supplier');
 await dialog.getByLabel('item 1',{exact:true}).evaluate(el=>{
 const clipboardData=new DataTransfer();clipboardData.setData('text/plain','2 x Valve @ $12\nValve\t3\t10');
 el.dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}));
 });
 await dialog.getByText(/I checked possible duplicates/).waitFor();
 const save=dialog.getByRole('button',{name:/Save & get PO/});
 assert(await save.isDisabled());
 await dialog.getByRole('checkbox').first().check();
 assert(await save.isEnabled());
 await page.keyboard.press('Escape');assert.deepEqual(errors,[]);
 console.log('PO paste and duplicate gate',width);
 await page.close();
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
