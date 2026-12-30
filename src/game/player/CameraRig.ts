import {FreeCamera,Scene,Vector3} from '@babylonjs/core'
import {safeCamera,Ground} from '../../sim/motion'
import {clamp} from '../../sim/height'
export const angle=(a:number,b:number)=>Math.atan2(Math.sin(b-a),Math.cos(b-a))
export class CameraRig{
 camera:FreeCamera;yaw=0;pitch=.175;lastLook=0;private eye=NaN
 constructor(scene:Scene){
 this.camera=new FreeCamera('orbit',Vector3.Zero(),scene)
 this.camera.minZ=.06;this.camera.maxZ=1800;this.camera.fov=.98
 }
 drag(dx:number,dy:number){
 this.yaw+=dx*.005;this.pitch=clamp(this.pitch+dy*.004,-.35,1.17);this.lastLook=performance.now()
 }
 update(g:Ground,p:Vector3,dt:number,heading:number,running:boolean){
 const delta=angle(this.yaw,heading)
 if(running&&Math.abs(delta)<1.45&&performance.now()-this.lastLook>1800)this.yaw+=delta*(1-Math.exp(-dt*1.3))
 const s=Math.sin(this.yaw),c=Math.cos(this.yaw),l=3.5*Math.cos(this.pitch)
 const target=p.y+1.26
 this.eye=isNaN(this.eye)?target:this.eye+(target-this.eye)*(1-Math.exp(-dt*18))
 const y=Math.max(target-.3,this.eye)
 const [x,b,z]=safeCamera(g,p.x,y,p.z,-s*l+.29*c,3.5*Math.sin(this.pitch),-c*l-.29*s)
 this.camera.position.set(x,b,z)
 this.camera.setTarget(new Vector3(p.x+.29*c,y,p.z-.29*s))
 }
}
