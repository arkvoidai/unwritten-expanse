import {test,expect} from '@playwright/test'
import type {Game} from '../src/game/Game'
declare global{interface Window{game:Game}}
test('phone budgets',async({page})=>{
const errors:string[]=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
await page.addInitScript(()=>{const times:number[]=[];Object.assign(window,{times});new PerformanceObserver(list=>times.push(...list.getEntries().map(e=>e.duration))).observe({type:'longtask'})})
await page.goto('/')
await page.waitForFunction(()=>window.game?.ready,null,{timeout:150000})
console.log('boot',await page.evaluate(()=>{
const g=window.game,s=g.rig.camera.getScene()
s.getEngine().stopRenderLoop()
return {first:s.metadata.first,ready:g.loadMs,...s.metadata.times,long:Math.max(...Reflect.get(window,'times')),memory:g.debug.memory()}
}))
for(const pose of [[0,-246,2.9,.04,.24],[-464,912,1.65,1.2,-.14],[56,0,2,-1.57,.07],[-272,784,1.7,.1,.17],[0,-630,339,0,.115]]){
const m=await page.evaluate(async ([x,z,h,yaw,pitch])=>{
const g=window.game,c=g.rig.camera,s=c.getScene(),v=g.vegetation
g.updateTerrain(x,z)
do{v.tick(x,z)}while(v.stats.busy)
c.position.set(x,z===-630?h:g.field.at(x,z)+h,z)
c.rotation.set(pitch,yaw,0)
s.render();await s.whenReadyAsync();s.render()
return {...g.debug.metrics(),...g.debug.memory()}
},pose)
console.log(pose,m)
}
expect(errors).toEqual([])
})
