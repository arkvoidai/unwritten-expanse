import {solar,sunlight,smooth,rad} from '../../../sim/astronomy'
import {clamp} from '../../../sim/height'
const wrap=(v:number)=>((v%24)+24)%24
export type Weather={turbidity:number;overcast:number;mist:number;cloudShadow:number}
function sample(hour:number,day:number,weather:Weather){
 const sun=solar(hour,day),y=sun.up
 const phase=(day-81)*2*Math.PI/29.53059+.31
 const moon=solar(hour+12-phase*12/Math.PI,day+182.5)
 const yaw=-10*rad,c=Math.cos(yaw),s=Math.sin(yaw)
 const direct=sunlight(y,weather.turbidity)
 const light=smooth(-.123,.19,y),daylight=smooth(-.025,.62,y),twilight=Math.exp(-(((y+.025)/.094)**2))
 const moonlight=smooth(-.04,.35,moon.up)*(1+Math.cos(phase))*.5
 const cloud=clamp(weather.overcast),haze=weather.turbidity
 const flux=smooth(-.02,.105,y)*(1.52+.35*daylight)*(1-.85*cloud)*weather.cloudShadow
 const bounce=.15+.56*light+.19*daylight
 const exposure=1.16-.18*clamp(.4*bounce+.6*flux*direct.g)
 const r=.067+.667*light+.085*daylight+.24*twilight
 const g=.095+.689*light+.085*daylight+.095*twilight
 const b=.159+.714*light+.034*daylight+.103*twilight
 return {sx:sun.east*s+sun.north*c,sy:y,sz:sun.east*c-sun.north*s,
 mx:moon.east*s+moon.north*c,my:moon.up,mz:moon.east*c-moon.north*s,
 phase,moonlight,light,daylight,twilight,haze,cloud,
 sr:direct.r,sg:direct.g,sb:direct.b,flux,exposure,
 ar:bounce*(.53+.34*light),ag:bounce*(.77+.16*light),ab:bounce*(1.22-.22*light),
 hr:r,hg:g,hb:b,fr:r,fg:g,fb:b,
 fog:(.00077+.00028*haze+.00045*cloud)*(1-.23*daylight),
 mist:weather.mist*(.25+.69*(1-daylight)+.38*twilight)}
}
export type Lighting=ReturnType<typeof sample>
export class AtmosphereState{
 time=7;dayOfYear=81;scale=1
 weather:Weather={turbidity:1.1,overcast:0,mist:1,cloudShadow:1}
 current=sample(this.time,this.dayOfYear,this.weather)
 private a={...this.current};private b={...this.current}
 private elapsed=0
 private keys=Object.keys(this.current) as (keyof Lighting)[]
 private listeners=new Set<(s:Lighting)=>void>()
 constructor(){this.setTimeOfDay(this.time)}
 subscribe(fn:(s:Lighting)=>void){this.listeners.add(fn);fn(this.current);return ()=>this.listeners.delete(fn)}
 setTimeOfDay(hour:number){
 this.time=wrap(hour);this.elapsed=0
 this.a=sample(this.time,this.dayOfYear,this.weather)
 this.b=sample(this.time+this.scale/600,this.dayOfYear,this.weather)
 this.interpolate()
 }
 setTimeScale(rate:number){this.scale=rate;this.setTimeOfDay(this.time)}
 setWeather(update:Partial<Weather>){Object.assign(this.weather,update);this.setTimeOfDay(this.time)}
 advance(seconds:number){
 if(!this.scale)return
 this.time=wrap(this.time+seconds*this.scale/60)
 this.elapsed+=seconds
 if(this.elapsed>=.1){
 this.elapsed%=.1
 const t=this.time-this.elapsed*this.scale/60
 this.a=this.b
 this.b=sample(t+.1*this.scale/60,this.dayOfYear,this.weather)
 if(seconds>.1)this.a=sample(t,this.dayOfYear,this.weather)
 }
 this.interpolate()
 }
 private interpolate(){
 const t=this.elapsed*10
 for(const k of this.keys)this.current[k]=this.a[k]+(this.b[k]-this.a[k])*t
 for(const fn of this.listeners)fn(this.current)
 }
}
