export const cellSize=256,extent=4096,side=32
export const regions=[
 // base elevation, relief, moisture and tree density
 ['Veilspine',0,0,.52,1],
 ['East terraces',90,290,.68,.82],
 ['Southeast folds',150,410,.79,1],
 ['Southern combs',62,235,.45,.69],
 ['West ramparts',320,645,.28,.23],
 ['Northwest ice',512,718,.22,.08],
 ['Northern heath',188,370,.5,.48],
] as const
export function region(x:number,z:number){
 return Math.max(Math.abs(x),Math.abs(z))<2048?0:1+((Math.floor(Math.atan2(z,x)*3/Math.PI+.5)+6)%6)
}
export const cellId=(x:number,z:number)=>Math.min(31,Math.max(0,16+Math.floor(x/256)))+32*Math.min(31,Math.max(0,16+Math.floor(z/256)))
export type Feature={x:number;z:number;name?:string}
export function manifest(rocks:Feature[],river:Feature[]){
 return Array.from({length:1024},(_,id)=>{
 const x=(id%32-16)*256,z=((id>>5)-16)*256
 const biome=region(x+128,z+128)
 const marks=rocks.filter(p=>cellId(p.x,p.z)===id).map(p=>p.name!)
 const vegetation=biome?[id]:[0,1,32,33].map(k=>(x/128+16)+(z/128+16)*32+k)
 return {id,x,z,biome,terrain:biome?[id]:[0,1,2,3].map(k=>id*4+k),vegetation,rocks:marks,water:river.flatMap((p,i)=>cellId(p.x,p.z)===id?[i]:[]),buildings:[] as string[],colliders:['ground','trunks',...marks],poi:marks,indoor:false}
 })
}
export type Cell=ReturnType<typeof manifest>[number]
export function sample(data:Uint16Array,x:number,z:number){
 const u=Math.max(0,Math.min(1024,x/8+512)),v=Math.max(0,Math.min(1024,z/8+512))
 const i=Math.min(1023,Math.floor(u)),j=Math.min(1023,Math.floor(v)),k=i+1025*j,a=u-i,b=v-j
 return ((data[k]*(1-a)+data[k+1]*a)*(1-b)+(data[k+1025]*(1-a)+data[k+1026]*a)*b)/32
}
