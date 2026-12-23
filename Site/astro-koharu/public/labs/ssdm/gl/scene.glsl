precision highp float;
precision highp sampler2D;
#ifdef MESH
in vec3 meshPosition;
#else
in vec2 uv;
#endif
uniform int stage, sheet, studio;
uniform sampler2D mineral;
uniform bool white;
uniform float moisture;
uniform sampler2D strata,weather;
out vec4 frag;
uniform vec2 res,center;
uniform vec3 eye,front,camX,camY,sun;
uniform float focal,amp,dist,split,scope;
uniform int mode,layer,nSteps;
uniform bool shadow,enabled,moving;
uniform sampler2D wall,field,bent,screen,ground,scree,detail;
const vec2 size=vec2(1536.,1024.);
const float nearZ=6.,farZ=18000.;
float sat(float v){return clamp(v,0.,1.);}
vec3 sat(vec3 v){return clamp(v,vec3(0),vec3(1));}
vec3 ray(vec2 st){
  vec2 xy=(st*res-center)/focal;
  return front+camX*xy.x+camY*xy.y;
}
float depth(float d){return (1.-nearZ/d)/(1.-nearZ/farZ);}
vec2 wc(vec2 p){return (vec2(p.x,-p.y)+vec2(768.,1014.))/size;}
float grain(vec2 coord){return fract(52.982*fract(dot(coord, vec2(.06711056,.00583715))))-.5;}
bool outside(vec2 st){return any(greaterThan(abs(st-.5),vec2(.5)));}
vec3 decode(vec2 xy){xy=xy*2.-1.;return normalize(vec3(xy,sqrt(max(.003,1.-dot(xy,xy)))));}
vec3 finishColor(vec3 x){ // Smooth shoulder; neutral blacks.
  x=max(x,vec3(0.));
  vec3 y=max(vec3(0),x-.74);
  return clamp(x-y+y/(1.+y*3.35),0.,1.);
}

// Object-space microstructure. Blend three projections on fractured edges.
vec2 quadrant(vec2 q, int id){
  vec2 r=.5*vec2(float((id-1)&1),float((id-1)>>1));
  return r+.021+.458*abs(fract(.5*q)*2.-1.);
}
vec3 grainAt(vec3 p,vec3 n,int id,float lod){
  vec3 w=n*n;
  float scale=id==4?1./93.:id==2?1./185.:1./172.;
  vec3 q=p*scale;
  vec2 a=vec2(.93,.367);
  mat2 rot=mat2(a,vec2(-a.y,a.x));
  vec3 b=textureLod(detail,quadrant(rot*q.zy,id),lod).rgb;
  vec3 c=textureLod(detail,quadrant(rot*q.xz,id),lod).rgb;
  vec3 f=textureLod(detail,quadrant(rot*q.xy,id),lod).rgb;
  return b*w.x+c*w.y+f*w.z;
}

// RGBA capture: upper envelope, signed contour/coverage state, substrate, soffit.
// State 0 is air, 0.5 is substrate only, 1 permits a detached sheet.
vec4 receiver(vec2 tc){
  vec3 f=textureLod(field,tc,0.).rgb;
  vec3 slab=textureLod(strata,tc,0.).rgb;
  float code=f.b<.50196?0.:slab.b<.5?.5:1.;
  return vec4(f.r,code,slab.rg);
}
bool occupied(vec4 m,float z){
  return m.y>.25 && (z<=m.z||(m.y>.75&&z<=m.x&&z>=m.w));
}
