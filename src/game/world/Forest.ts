import {Scene,Mesh,MeshBuilder,Matrix,StandardMaterial,Color3,DynamicTexture,Quaternion,Vector3,ShadowGenerator} from '@babylonjs/core'
import {Heightfield,random,spawn,noise} from '../../sim/height'
import {Trunks} from '../../sim/motion'
export function forest(scene:Scene,h:Heightfield,shadow:ShadowGenerator){
 const r=random(76),trunks=new Trunks()
 function material(color:string){
 const m=new StandardMaterial(color,scene)
 m.diffuseColor=Color3.FromHexString(color);m.specularColor=Color3.Black()
 return m
 }
 const bark=material('#544538')
 const trees=Array.from({length:3},(_,v)=>{
 const tex=new DynamicTexture('fir',{width:256,height:512},scene,true)
 const c=tex.getContext()
 function stroke(x:number,y:number,u:number,w:number,size:number){
 c.lineWidth=size;c.beginPath();c.moveTo(x,y);c.lineTo(u,w);c.stroke()
 }
 for(let i=0;i<110;i++){
 const y=445-i*3.98,width=(.38+r()*.62)*(y/4+4)*(i%2?1:-1)
 c.strokeStyle=['#485839','#243e33','#384f39','#617046','#435342'][Math.floor(r()*5)]
 const drop=12+r()*38+v*6
 stroke(128,y,128+width,y+drop,3)
 for(let k=0;k<50;k++){
 const t=r(),x=128+t*width,b=y+t*drop
 stroke(x,b,x+(r()-.38)*width*.35,b-12+r()*39,1+r()*3)
 }
 }
 tex.hasAlpha=true;tex.update()
 const m=material(['#cccebf','#a6b8bd','#d9d3bd'][v])
 m.diffuseTexture=tex;m.backFaceCulling=false;m.useAlphaFromDiffuseTexture=true;m.transparencyMode=1;m.alphaCutOff=.39
 const cards=Array.from({length:3},(_,i)=>{
 const a=MeshBuilder.CreatePlane('branch',{width:5.6+v*.81,height:11},scene)
 a.rotation.y=i*Math.PI/3;a.position.y=6.7;a.material=m;return a
 })
 const pine=Mesh.MergeMeshes(cards,true,false,undefined,false,false)!
 pine.material=m;pine.receiveShadows=true
 return pine
 })
 const trunk=MeshBuilder.CreateCylinder('bark',{diameterTop:.09,diameterBottom:.52,height:10,tessellation:4,cap:0},scene)
 trunk.bakeTransformIntoVertices(Matrix.Translation(0,4,0));trunk.material=bark
 const rock=MeshBuilder.CreateIcoSphere('karst',{subdivisions:1,flat:true},scene)
 rock.material=material('#938e82');rock.receiveShadows=true
 const batches:number[][]=[[],[],[],[],[]]
 for(let i=0;i<19400;i++){
 const x=r()*1024-512,z=r()*1024-512,y=h.at(x,z),d=Math.hypot(x,z-spawn)
 if(d<10||Math.abs(x)<13&&z>spawn&&z<spawn+55)continue
 const stone=i%17===0;if(stone&&d>220)continue
 if(!stone&&(h.normal(x,z)[1]<.68||y>234||noise(x/61,z/53)<-.48||d<30&&x>0))continue
 const size=stone?.25+r()**4*3:.44+r()*1.04
 const mat=Matrix.Compose(new Vector3(size,size*(.73+r()*.55),size),Quaternion.RotationYawPitchRoll(r()*6,stone?r():0,0),new Vector3(x,y-.16,z)).asArray()
 if(stone)batches[4].push(...mat)
 else{
 batches[i%3].push(...mat);batches[3].push(...mat);trunks.add(x,z,.25*size)
 }}
 ;[...trees,trunk,rock].forEach((mesh,i)=>{
 mesh.thinInstanceSetBuffer('matrix',new Float32Array(batches[i]),16)
 shadow.addShadowCaster(mesh)
 })
 // Tilt only the card tops in local space.
 trees.forEach((mesh,i)=>{
 const p=mesh.getVerticesData('position')!
 mesh.setVerticesData('position',p,true)
 scene.onBeforeRenderObservable.add(()=>{
 for(let j=0;j<p.length;j+=3)if(p[j+1]>10)p[j]=mesh.metadata[j]+Math.sin(performance.now()*.0013+i)*.13
 mesh.updateVerticesData('position',p)
 })
 mesh.metadata=p.slice()
 })
 return trunks
}
