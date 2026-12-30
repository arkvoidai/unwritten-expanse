import {Shape} from '../../../sim/botany'
import {random} from '../../../sim/height'
export function cover(k:number,level=0){
 const m=new Shape(),r=random(901+k)
 for(let i=0;i<([14,12,6,7,12][k-5]??[24,10,4][level]);i++){
 const a=i*2.4,t=r(),x=Math.cos(a)*t,z=Math.sin(a)*t
 switch(k){
 case 5:m.card([x*.53,-.06,z*.53],a,1.2,1.4-t*.72,16,.94,.34);break
 case 6:m.card([0,-.02,0],a,.26,.65-t*.43,15,1.2,.61);break
 case 7:case 9:{
 const w=k===7?.34:.078
 m.card([x*.47,.018,z*.47],a,w,.014,k===7?14:8,.72,w)
 break
 }
 case 8:{
 const h=.19+r()*.32,X=x*.34,Z=z*.34
 m.tube([X,-.04,Z],[X,h,Z],.007,.004,3,6)
 for(let j=0;j<5;j++)m.card([X,h,Z],j*1.257,.033,.021,9+Math.floor(i/3),1.3,.036)
 break
 }
 default:{
 const w=[.018,.026,.039][level],h=.15+.26*r(),s=Math.sin(a),c=Math.cos(a)
 const b=m.positions.length/3
 for(const j of [-1,1,0]){
 const tip=j===0
 m.vertex([x*.38+(tip?.082:c*j*w),tip?h:-.054,z*.38+(tip?s*.13:s*j*w)],[c*.48,.89,s*.48],.5,tip?.1:.92,6,tip?1.18:.46,tip?1:0)
 }
 m.indices.push(b,b+1,b+2)
 }
 }
 }
 return m
}
