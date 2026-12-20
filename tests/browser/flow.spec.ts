import {test,expect} from '@playwright/test'
import {AxeBuilder} from '@axe-core/playwright'
test('installation, recovery and tenant boundaries',async ({page,browser,baseURL})=>{
 const mail='owner@example.org',password='test-long-password',key=process.env.QA_KEY!
 const path='/api/v1/',headers={Origin:baseURL!},p=page.request
 const post=(url:string,data:unknown)=>p.post(path+url,{data,headers})
 const site={name:'Orchid',template:'Studio',kind:'Portfolio',locale:'en',timezone:'UTC'}
 const claim={name:'Admin',email:mail,password,key:'x'.repeat(40),workspace:'Team',site}
 expect((await post('setup',claim)).status()).toBe(403)
 expect((await p.post(path+'setup',{data:claim})).status()).toBe(403)
 await page.goto('/')
 const button=(name:string)=>page.getByRole('button',{name,exact:true}).click()
 const fill=(name:string,value:string)=>page.getByLabel(name,{exact:true}).fill(value)
 await expect(page.getByText('Connected')).toHaveCount(3)
 await page.screenshot({path:'output/playwright/welcome.png'})
 const axe=async()=>expect((await new AxeBuilder({page}).analyze()).violations.map(x=>x.id)).toEqual([])
 await axe()
 await page.setViewportSize({width:390,height:844})
 await button('Get started')
 await fill('Full name','Admin')
 await page.reload()
 await expect(page.getByLabel('Full name')).toHaveValue('Admin')
 await fill('Setup key',key);await fill('Email address',mail);await fill('Password',password)
 await button('Continue')
 await fill('Workspace name','Team');await fill('Website name',site.name)
 await button('Review setup')
 await button('Create workspace')
 await expect(page.getByRole('heading',{name:'All websites'})).toBeVisible()
 await expect(page.getByText('Orchid',{exact:true})).toBeVisible({timeout:7000})
 await page.setViewportSize({width:1400,height:880})
 await page.screenshot({path:'output/playwright/websites.png'})
 await axe()
 expect((await post('setup',{...claim,key})).status()).toBe(409)
 const state=async()=> (await p.get(path+'state')).json()
 const a=(await state()).sites[0].id
 const workspace=(await (await post('workspaces',{name:'Other'})).json()).id
 const b=(await (await post('sites',{...site,workspace})).json()).id
 expect((await state()).sites).toHaveLength(2)
 const guest=await browser.newContext({baseURL})
 const g=(url:string,data:unknown)=>guest.request.post(path+url,{data,headers})
 expect((await g('sites/'+a+'/archive',{archived:true})).status()).toBe(401)
 const {code}=await (await post('sites/'+a+'/invite',{role:'viewer'})).json()
 const join={code,name:'Guest',email:'guest@example.org',password}
 expect((await g('join',join)).ok()).toBeTruthy()
 expect((await g('join',join)).status()).toBe(403)
 expect((await (await guest.request.get(path+'state')).json()).sites.map((s:{id:string})=>s.id)).toEqual([a])
 expect((await g('sites/'+a+'/archive',{archived:true})).status()).toBe(404)
 expect((await g('sites',{...site,workspace})).status()).toBe(404)
 expect((await guest.request.get(path+'sites/'+b+'/history')).status()).toBe(404)
 expect((await post('sites/'+a+'/archive',{archived:true})).ok()).toBeTruthy()
 expect((await post('sites/'+a+'/archive',{archived:false})).ok()).toBeTruthy()
 await guest.close()
 const recovery=await (await post('security',{action:'recovery',password})).json()
 const reset={email:mail,password:password+'1',code:recovery.code}
 expect((await post('recover',reset)).ok()).toBeTruthy()
 expect((await post('recover',reset)).status()).toBe(403)
 expect((await state()).user).toBeNull()
 expect((await post('login',{email:mail,password})).status()).toBe(401)
 expect((await post('login',{email:mail,password:reset.password})).ok()).toBeTruthy()
 expect((await post('logout',{})).ok()).toBeTruthy()
 expect((await state()).user).toBeNull()
})
