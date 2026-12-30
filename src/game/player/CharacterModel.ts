import {Scene,MeshBuilder,Mesh,Vector3,StandardMaterial,TransformNode,Color3,ShadowGenerator,LoadAssetContainerAsync,Skeleton,Bone,Matrix} from '@babylonjs/core'
export async function character(scene:Scene,shadow:ShadowGenerator){
 const root=new TransformNode('Blank-born',scene)
 const hero=Object.keys(import.meta.glob('/public/assets/characters/*.glb')).find(f=>f.endsWith('/hero.glb'))
 if(hero){
 await import('@babylonjs/loaders/glTF')
 const asset=await LoadAssetContainerAsync('./assets/characters/hero.glb',scene)
 asset.addAllToScene()
 const model=asset.meshes[0];model.parent=root
 const {min,max}=model.getHierarchyBoundingVectors()
 const scale=1.75/(max.y-min.y)
 model.scaling.scaleInPlace(scale);model.position.y=-min.y*scale
 shadow.addShadowCaster(model,true)
 let playing=''
 return (speed:number,air:boolean)=>{
 const name=air?'jump':speed>3?'run':speed?'walk':'idle'
 if(name!==playing){
 asset.animationGroups.forEach(g=>g.name.toLowerCase()===name?g.start(name!=='jump'):g.stop())
 playing=name
 }
 return root
 }
 }
 const rig=new Skeleton('traveller','rig',scene)
 const body=new TransformNode('body',scene);body.parent=root
 const spine=new Bone('spine',rig,null,Matrix.Identity());spine.linkTransformNode(body)
 function cloth(color:string){
 const m=new StandardMaterial(color,scene);m.diffuseColor=Color3.FromHexString(color);m.specularColor=Color3.Black();return m
 }
 const hair=cloth('#211e20'),robe=cloth('#38434b'),lining=cloth('#b8afa0'),belt=cloth('#533a31'),skin=cloth('#c38c6c'),silk=cloth('#69777a')
 function place(mesh:Mesh,m:StandardMaterial,y:number,x=0,z=0,parent=body){
 mesh.parent=parent;mesh.position.set(x,y,z);mesh.material=m;shadow.addShadowCaster(mesh);return mesh
 }
 function oval(m:StandardMaterial,y:number,w:number,h:number,d:number,x=0,z=0,parent=body){
 const mesh=place(MeshBuilder.CreateSphere('detail',{segments:10},scene),m,y,x,z,parent)
 mesh.scaling.set(w,h,d);return mesh
 }
 function lathe(m:StandardMaterial,profile:number[][],parent=body){
 const mesh=place(MeshBuilder.CreateLathe('silk',{shape:profile.map(([y,r])=>new Vector3(r,y,0)),tessellation:32,sideOrientation:Mesh.DOUBLESIDE},scene),m,0,0,0,parent)
 mesh.scaling.z=.74;return mesh
 }
 const coat=lathe(robe,[[.18,.335],[.25,.33],[.7,.235],[.96,.17],[1.27,.235],[1.36,.19],[1.42,.08]])
 const folds=coat.getVerticesData('position')!
 for(let i=0;i<folds.length;i+=3){
 const ripple=1+.044*Math.sin(14*Math.atan2(folds[i],folds[i+2]))
 folds[i]*=ripple;folds[i+2]*=ripple
 }
 coat.setVerticesData('position',folds);coat.createNormals(false)
 lathe(silk,[[.205,.349],[.225,.348]])
 lathe(belt,[[.92,.19],[1.02,.192]])
 lathe(lining,[[1.35,.195],[1.43,.114],[1.45,.106]])
 oval(skin,1.53,.25,.31,.255,0,.015)
 oval(hair,1.587,.276,.245,.274,0,-.02)
 const straw=cloth('#b4996e')
 const hat=lathe(straw,[[1.54,.43],[1.56,.425],[1.73,.083],[1.75,0]])
 hat.scaling.z=1
 lathe(belt,[[1.535,.432],[1.548,.431]]).scaling.z=1
 for(let i=1;i<=7;i++){
 const y=1.56+i*.02,r=.426-i*.0402
 lathe(straw,[[y,r],[y+.004,r+.002],[y+.006,r-.013]]).scaling.z=1
 }
 
 oval(hair,1.37,.18,.47,.125,0,-.125).rotation.x=.24
 for(const side of [-1,1]){
 const ribbon=oval(silk,.74,.065,.59,.038,.058*side,-.18)
 ribbon.rotation.z=.16*side;ribbon.rotation.x=.15
 }
 const limbs=[-1,1].map(s=>{
 function joint(name:string,x:number,y:number){
 const pivot=new TransformNode(name,scene);pivot.parent=body;pivot.position.set(x,y,0)
 new Bone(name,rig,spine,Matrix.Translation(x,y,0)).linkTransformNode(pivot)
 return pivot
 }
 const arm=joint('arm',.212*s,1.31),leg=joint('leg',.104*s,.77)
 arm.rotation.z=s*.145
 lathe(silk,[[-.53,.126],[-.49,.128],[-.22,.086],[0,.103],[.055,.045],[.06,0]],arm)
 lathe(lining,[[-.548,.105],[-.53,.105]],arm)
 oval(skin,-.585,.099,.15,.11,0,0,arm)
 place(MeshBuilder.CreateCapsule('leg',{height:.72,radius:.078},scene),hair,-.36,0,0,leg)
 oval(hair,-.702,.154,.135,.265,0,.04,leg)
 return {s,arm,leg}
 })
 let t=0
 return (speed:number,air:boolean,dt:number)=>{
 t+=dt*(speed?6+speed*.97:2)
 const swing=air?.48:Math.sin(t)*Math.min(.74,speed*.14)
 body.position.y=.007*Math.sin(t);coat.scaling.z=.74+Math.abs(swing)*.53
 for(const {s,arm,leg} of limbs){
 arm.rotation.x=.096+s*(swing*.82+.045*Math.cos(t))
 leg.rotation.x=-s*swing
 }
 return root
 }
}
