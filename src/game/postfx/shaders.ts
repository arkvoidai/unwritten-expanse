// The first camera target is full-size. Write only occlusion to the small
// intermediate. Keep Z in its own nearest-filtered camera-space texture.
export const occlusion = `
precision highp float;
varying vec2 vUV;
uniform sampler2D sceneZ;
uniform vec2 strideUV;
uniform float projection;
uniform float calculateAO;
float zAt(vec2 p){return texture2D(sceneZ,p).r;}
void main(){
 if(calculateAO<.5){gl_FragColor=vec4(1.);return;}
 float z=zAt(vUV);
 if(!(z>.12 && z<65.)){gl_FragColor=vec4(1.);return;}
 float radius=clamp(projection*.55/z,3.,32.);
 float sum=0.;
 // Opposed horizons cancel planar slopes. Reject large depth steps to
 // avoid carrying the silhouette of the player into the background.
 for(int i=0;i<4;i++){
 float a=float(i)*.78539816;
 vec2 dir=vec2(cos(a),sin(a))*strideUV;
 vec2 peak=vec2(-1.);
 #ifdef HORIZONS
 const int taps=4;
 #else
 const int taps=1;
 #endif
 for(int j=1;j<=taps;j++){
 float dist=radius*float(j)/float(taps);
 vec2 offset=dir*dist;
 vec2 dz=z-vec2(zAt(vUV+offset),zAt(vUV-offset));
 float span=dist*z/projection;
 vec2 h=dz*inversesqrt(dz*dz+span*span);
 peak=max(peak,h*(1.-smoothstep(vec2(.18),vec2(.8),abs(dz))));
 }
 sum+=max(0.,peak.x+peak.y-.075);
 }
 float shade=min(.48,sum*.126)*(1.-smoothstep(28.,65.,z));
 gl_FragColor=vec4(vec3(1.-shade),1.);
}`;

export const composite = `
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform sampler2D sourceRGB;
uniform sampler2D sceneZ;
uniform sampler2D atlas;
uniform vec4 modes,lens,look,params;
uniform vec2 pixel,lowPixel;
uniform float compare;
uniform sampler2D fogLayer;
uniform vec2 mistUV;
uniform vec4 sunDisk;
uniform vec3 skyTint;
uniform float drops;
uniform vec4 rainFilm;
vec3 tap(vec2 p){return max(vec3(0.),texture2D(sourceRGB,p).rgb);}
float luma(vec3 c){return dot(c,vec3(.213,.715,.072));}
vec3 bright(vec3 c){return c*smoothstep(1.08,2.1,luma(c));}
vec3 lut(vec3 c,float row){
 vec3 uv=clamp(c,0.,1.)*15.;
 float slice=floor(uv.b);
 vec2 p=(vec2(uv.r+16.*slice,uv.g+row*16.)+.5)/vec2(256.,64.);
 return mix(textureLod(atlas,p,0.).rgb,textureLod(atlas,p+vec2(slice<15.?.0625:0.,0.),0.).rgb,fract(uv.b));
}
vec3 film(vec3 c){
 // Preserve low and middle values and smoothly compress highlights.
 float peak=max(max(c.r,c.g),c.b);
 float shoulder=max(0.,peak-.56);
 return c*((min(peak,.56)+.44*shoulder/(shoulder+.44))/max(.00001,peak));
}
float contact(float z){
 vec2 base=floor(vUV/lowPixel-.5);
 vec2 t=fract(vUV/lowPixel-.5);
 float total=.0001,weight=.0001;
 for(int i=0;i<4;i++){
 vec2 at=vec2(mod(float(i),2.),floor(float(i)*.5));
 vec2 pos=(base+at+.5)*lowPixel;
 vec2 w=mix(1.-t,t,at);
 float dist=abs(texture2D(sceneZ,pos).r-z);
 float k=w.x*w.y*exp(-dist*12.);
 total+=texture2D(textureSampler,pos).r*k;weight+=k;
 }
 return total/weight;
}
vec2 airGather(float z){
 vec2 base=floor(vUV/mistUV-.5),f=fract(vUV/mistUV-.5);
 float denom=.0001;
 vec2 total=vec2(0.);
 for(int i=0;i<4;i++){
 vec2 at=vec2(mod(float(i),2.),floor(float(i)*.5));
 vec2 pos=(base+at+.5)*mistUV;
 vec2 w=mix(1.-f,f,at);
 float dz=abs(texture2D(sceneZ,pos).r-z);
 float k=w.x*w.y*exp(-dz/(.5+.12*z));
 total+=texture2D(fogLayer,pos).rg*k;denom+=k;
 }
 return total/denom;
}
void main(){
 vec3 c=tap(vUV);
 vec3 original=pow(c,vec3(1./2.2));
 if(vUV.x<compare){gl_FragColor=vec4(original,1.);return;}
 vec2 x=vec2(pixel.x,0.),y=vec2(0.,pixel.y);
 if(modes.z>0.||lens.z>0.){
 float depth=texture2D(sceneZ,vUV).r;
 if(modes.z>0.)c*=mix(1.,contact(depth),modes.z);
 if(lens.z>0.){
 float r=clamp(abs(depth-params.y)/max(.2,depth)*4.,0.,3.);
 vec2 a=(x+y)*r,b=(x-y)*r;
 c=mix(c,(tap(vUV+a)+tap(vUV-a)+tap(vUV+b)+tap(vUV-b))*.25,.7*smoothstep(0.,1.,r));
 }
 }
 if(modes.y>0.){
 vec2 a=(x+y)*1.65,b=(x-y)*1.65;
 c+=modes.y*(bright(tap(vUV+a))+bright(tap(vUV-a))+bright(tap(vUV+b))+bright(tap(vUV-b)));
 }
 if(modes.w>0.){
 vec3 n=tap(vUV+y),s=tap(vUV-y),e=tap(vUV+x),w=tap(vUV-x);
 float u=luma(n),d=luma(s),l=luma(w),r=luma(e);
 float hi=max(max(u,d),max(l,r)),lo=min(min(u,d),min(l,r));
 if(hi-lo>max(.024,hi*.14)){
 vec2 dir=vec2(d-u,r-l);
 dir*=pixel*.72/max(.001,length(dir));
 vec3 edge=.5*(tap(vUV+dir)+tap(vUV-dir));
 c=mix(c,edge,.42);
 }
 }
 if(lens.w>0.){
 vec2 fringe=(vUV-.5)*pixel*.55;
 c.rb=mix(c.rb,vec2(tap(vUV+fringe).r,tap(vUV-fringe).b),.38);
 }
 if(mistUV.x>0.){
 vec2 fog=airGather(texture2D(sceneZ,vUV).r);
 vec3 hue=pow(skyTint,vec3(2.2));
 c=mix(c,hue,fog.x)+hue*vec3(1.13,1.,.88)*fog.y;
 }
 if(sunDisk.z>0.001){
 vec2 delta=(sunDisk.xy-vUV)*.045;
 float beam=0.;
 for(int i=1;i<=8;i++)beam+=smoothstep(.34,1.14,luma(tap(vUV+delta*float(i))));
 c+=vec3(1.,.93,.83)*beam*.013*sunDisk.z*exp(-length(delta)*51.);
 }
 if(rainFilm.x>.025){
 // The distant veil uses independent phases per column and pixel-width filtering.
 vec2 grid=vec2((vUV.x+vUV.y*rainFilm.z*.055)*92.,vUV.y*5.+rainFilm.w*2.6);
 float offset=fract(sin(floor(grid.x)*78.51)*434.8);
 float stream=fract(grid.y+offset*23.);
 float aa=max(.13,fwidth(grid.x)*.65);
 float streak=(1.-smoothstep(0.,aa,abs(fract(grid.x)-.5)))*smoothstep(.78,.96,stream)*(1.-smoothstep(.96,1.,stream));
 c=mix(c,pow(skyTint,vec3(2.2)),.13*streak*rainFilm.x*offset);
 }
 if(sunDisk.w>0.){
 vec2 uv=vUV*vec2(9.,6.)+vec2(0.,drops*.15);
 float seed=fract(sin(dot(floor(uv),vec2(21.7,7.63)))*476.5);
 vec2 r=fract(uv)-vec2(.22+.56*seed,.5);
 float mask=smoothstep(.83,1.,seed)*(1.-smoothstep(.045,.10,length(r)));
 c=mix(c,tap(vUV-r*.21)+.04*max(0.,r.y*10.),mask*sunDisk.w*.4);
 }
 c=mix(c,vec3(dot(c,vec3(.2126,.7152,.0722))),rainFilm.y*.085);
 c*=vec3(1.-.032*rainFilm.y,1.,1.+.015*rainFilm.y);
 if(modes.x>0.)c=film(c*params.x);
 c=pow(max(vec3(0.),c),vec3(1./2.2));
 if(look.w>0.)c=lut(c,1.)*look.x+lut(c,2.)*look.y+lut(c,3.)*look.z;
 else c=lut(c,0.);
 vec2 q=vUV-.5;
 c*=1.-lens.x*smoothstep(.09,.52,dot(q,q));
 float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
 c+=noise*(params.z/255.+lens.y);
 gl_FragColor=vec4(clamp(c,0.,1.),1.);
}`;
