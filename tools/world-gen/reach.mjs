import {regions,manifest,region} from '../../src/sim/reach.ts'
import {noise,clamp} from '../../src/sim/relief.ts'
import {relief,erode} from './generate.mjs'
import {readFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
export function extend(plan,stations,save){
const n=1025, p={...plan,rimStart:9000,droplets:165000}
const a=new Float32Array(n*n)
for(let i=0;i<a.length;i++){
 const x=(i%n-512)*8,z=((i/n|0)-512)*8,d=Math.max(Math.abs(x),Math.abs(z))
 if(d<1480)continue
 const phase=Math.atan2(z,x)*3/Math.PI+6
 const j=Math.floor(phase)%6,k=(j+1)%6,t=clamp((phase%1-.35)/.3)
 const profile=r=>{
 const [,base,amp]=regions[r+1]
 const u=(x*Math.cos(r)+z*Math.sin(r))*(1+.18*r)
 const v=(z*Math.cos(r)-x*Math.sin(r))
 const ridge=1-Math.abs(noise(u/253+noise(v/220,r),v/609))
 const h=relief(.69*u,.65*v,p)
 return base+amp*(.49*ridge**2+.69*h/750+.09*noise(x/58,z/71))
 }
 const height=profile(j)*(1-t)+profile(k)*t
 const wall=clamp((d-3770+40*noise(x/200,z/177))/174)
 a[i]=height+wall*wall*(3-2*wall)*470
}
erode(a,n,p)
const raw=Uint16Array.from(a,v=>Math.round(clamp(v,0,1960)*32))
save('reach.bin',gzipSync(raw))
const marks=JSON.parse(readFileSync('world/landmarks.json'))
return {extent:4096,step:8,cells:manifest(marks,stations)}
}
