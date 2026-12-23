// One fixed, softly curved blade per candidate. Map the same draw budget to
// the occupied courses, including the lower right seams and the last row.
export const fibreVS=`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D field,bent;
uniform vec3 eye,front,camX,camY,sun;
uniform float focal,amp,moisture,dist;
uniform mediump int studio;
uniform vec2 center,res;
out vec3 leaf;
float hash(uint x){
  x=(x^(x>>16u))*0x7feb352du;
  x=(x^(x>>15u))*0x846ca68bu;
  return float(x^(x>>16u))*(1./4294967296.);
}
vec2 candidate(int i){
  if(i<27648){
    int x=i%288;
    return vec2(x+(x<144?176:688),760+i/288);
  }
  i-=27648;
  if(i<54272){
    int x=i%848;
    return vec2(x+(x<416?64:448),856+i/848);
  }
  i-=54272;
  return vec2(32+i%1472,920+i/1472);
}
void main(){
  gl_Position=vec4(-2.,-2.,-2.,1.);
  leaf=vec3(0.);
  if(gl_InstanceID>=220288)return;
  uint id=uint(gl_InstanceID)*4u;
  vec2 loc=candidate(gl_InstanceID)+vec2(hash(id),hash(id+2u));
  vec2 st=loc/vec2(1536.,1024.);
  vec3 f=textureLod(field,st,0.).rgb;
  if(f.g<.755||f.b<.512)return;
  vec3 base=vec3(loc.x-768.,1014.-loc.y,amp*f.r);
  vec3 delta=base-eye;
  float depth=dot(front,delta);
  if(depth<0.)return;
  vec2 screen=center*depth+focal*vec2(dot(camX,delta),dot(camY,delta));
  if(any(greaterThan(abs(screen-res*.5*depth),res*.5*depth+vec2(18.*focal))))return;

  // Keep each cluster in wall space. The averaged slope points away from the
  // banks of the joint, giving neighboring shoots a shared direction.
  vec3 data=textureLod(bent,st,0.).rgb;
  vec2 bank=textureLod(bent,st,2.35).rg*2.-1.;
  vec2 xy=data.rg*2.-1.;
  vec3 n=normalize(vec3(xy*.71,sqrt(max(.02,1.-dot(xy,xy)))));
  float phase=hash(id+3u);
  float angle=6.2831853*hash(id+1u);
  vec2 clump=loc*vec2(.204,.301)+bank*1.46;
  float tuft=.5+.5*sin(clump.x+.65*sin(clump.y))*sin(clump.y+.62*cos(clump.x*.56));
  vec2 flow=vec2(sin(clump.y*.78),cos(clump.x*.64))*.29+bank*.72;
  vec3 bend=vec3(flow+vec2(cos(angle),sin(angle))*.56+vec2(0.,.21),0.);
  vec3 tip=normalize(n+bend*.60);
  vec3 v=normalize(-delta);
  vec3 lateral=cross(tip,v);
  vec3 side=lateral*inversesqrt(dot(lateral,lateral)+.026);

  // Narrow and recess the tips before the outer draw cutoff. The stable
  // phase staggers each fade. Never reroll coverage with screen position.
  float px=focal/depth;
  float edge=smoothstep(.755,.86,f.g);
  float fade=(1.-smoothstep(965.+170.*phase,1438.,dist))*smoothstep(.28,1.,px);
  float growth=fade*edge*smoothstep(0.,10.,amp);
  float t=float(gl_VertexID/2)*.5;
  float w=gl_VertexID%2==1?1.:-1.;
  float len=(1.64+2.86*phase*phase+1.53*tuft)*(.98-.08*moisture);
  float span=(.15+.19*phase+.055*tuft)*(1.-.88*t*t);
  vec3 position=base-n*.65+growth*(len*(tip*t+bend*t*t*.34)+w*side*span);
  float z=dot(front,position-eye);
  vec2 pos=vec2(dot(camX,position-eye),dot(camY,position-eye));
  gl_Position=vec4((2.*center/res-1.)*z+(2.*focal/res)*pos,(18006.*z-216000.)/17994.,z);

  float facing=clamp(abs(dot(n,v)),0.,1.);
  float light=.58+.46*max(0.,dot(tip,sun))+.23*pow(1.-facing,3.);
  vec3 root=mix(vec3(.154,.178,.041),vec3(.216,.244,.054),tuft);
  vec3 top=mix(vec3(.348,.414,.101),vec3(.525,.557,.147),tuft);
  top+=vec3(.094,.026,.017)*smoothstep(.88,1.,phase);
  float detail=smoothstep(.7,2.9,px);
  float fraction=mix(.34,t*(.53+.47*phase),.54+.46*detail);
  vec3 tint=studio==1?vec3(.88,1.,1.16):studio==2?vec3(.98,1.,1.04):vec3(1.035,1.,.94);
  leaf=mix(root,top,fraction)*light*tint*mix(.61,1.,data.b)*(1.-.17*moisture);
}`
export const fibreFS=`#version 300 es
precision highp float;
in vec3 leaf;
out vec4 frag;
void main(){frag=vec4(leaf,1.);}`
