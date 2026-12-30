import {Scene,Mesh,VertexData,StandardMaterial,Color3} from '@babylonjs/core'
import {Heightfield,spawn,random,noise} from '../../sim/height'
export function grass(scene:Scene,h:Heightfield){
 const r=random(97),p=[],c=[],indices=[],n=[]
 for(let i=0;i<8500;i++){
 const x=r()*36-18,z=spawn+r()*31-10
 if(Math.abs(x-2*Math.sin(z/6))<1+r()*1.4||noise(x/13,z/13)<-.49||h.normal(x,z)[1]<.82)continue
 const size=.06+.29*r(),tone=.6+r()*.54
 for(let j=0;j<7;j++){
 const a=x+r()*.24,b=z+r()*.24,y=h.at(a,b)-.035,k=p.length/3
 p.push(a-.018,y,b,a+.018,y,b+.015,a+r()*.17-.05,y+size*(.65+.46*r()),b+r()*.17)
 n.push(0,1,0,0,1,0,0,1,0)
 c.push(.21,.24,.1,1,.21,.24,.1,1,.64*tone,.65*tone,.32*tone,1)
 indices.push(k,k+1,k+2)
 }}
 const mesh=new Mesh('seed grass',scene),v=new VertexData()
 v.positions=p;v.colors=c;v.normals=n;v.indices=indices;v.applyToMesh(mesh)
 const mat=new StandardMaterial('straw',scene);mat.specularColor=Color3.Black();mat.backFaceCulling=false;mesh.material=mat;mesh.receiveShadows=true
}
