vec2 gravelUV(vec3 p){return vec2(p.x/2050.+.5,p.z/1367.+.45);}
float edge(vec2 u){vec2 fade=smoothstep(vec2(.0),vec2(.11,.13),.5-abs(u-.5));return fade.x*fade.y;}
void main(){
  vec3 d=ray(uv);
  float v=distance((uv-center/res-vec2(.07,.19))*vec2(1.2,1.),vec2(0));
  float noise=grain(gl_FragCoord.xy);
  vec3 bg=vec3(.063,.068,.075)+vec3(.149,.152,.156)*exp(-v*v*4.5)+vec3(.037,.032,.026)*exp(-12.*pow(abs(uv.y-.69),2.0));
  vec3 spill=vec3(0.);
  vec2 spot=uv-center/res-vec2(sun.x*.37,.23);
  float falloff=exp(-dot(spot,spot)*4.6);
  if(studio==0){
    spill=vec3(.113,.066,.029)*falloff;
    bg=bg*vec3(.945,.911,.875)+spill;
  }else if(studio==1){
    spill=vec3(.052,.092,.142)*falloff;
    bg=bg*vec3(.69,.86,.946)+spill;
  }
  bg+=noise*.009;
  gl_FragDepth=1.;
  float t=-eye.y/min(d.y,-.000001);
  vec3 p=eye+d*t;
  if(d.y<-.0001 && t>nearZ && t<farZ && p.z> -2400.){
    float L=clamp(log2(t/focal*.96),0.,3.);
    vec2 c=gravelUV(p);
    if(c.x>0.&&c.x<1.&&c.y>0.&&c.y<1.35&&p.z> -300.){
      float a=max(nearZ,t+23./d.y),b=t,dt=(b-a)/(moving?13.:32.);
      for(int i=0;i<33;i++){
        float m=a+dt*float(i);
        if(m>=t)break;
        vec3 q=eye+m*d;
        vec2 f=gravelUV(q);
        float h=textureLod(scree,f,0.).r * 22.*edge(f);
        if(h>=q.y){
          float l=m-dt;
          for(int k=0;k<4;k++){
            float mid=.5*(l+m);
            vec3 s=eye+mid*d;
            vec2 e=gravelUV(s);
            if(s.y<textureLod(scree,e,0.).r*22.*edge(e))m=mid;else l=mid;
          }
          t=m;p=eye+t*d;c=gravelUV(p);break;
        }
      }
    }
    vec3 rock=textureLod(ground,c,L).rgb;
    vec3 micro=textureLod(scree,c,L).rgb;
    vec3 n=decode(micro.gb);
    float vis=dot(sun,vec3(n.x,n.z,-n.y));
    float relief=micro.r;
    float fx=edge(c);
    float radial=length(vec2(p.x*.78,p.z+12.));
    float f=exp(-pow(radial/1080.,2.));
    vec3 tint=vec3(.178,.177,.173);
    float stone=textureLod(ground,fract(vec2(p.x,p.z)*.00089)*vec2(.8,.22)+.07,L).g;
    tint+=(stone-.215)*.29;
    vec3 sand=mix(tint,rock,fx);
    float foot=length(vec2(max(0.,abs(p.x)-744.),max(0.,abs(p.z+36.)-64.)));
    float ao=.36*exp(-foot/56.)+.29*exp(-foot/9.);
    vec3 floorColor=sand*mix(vec3(.52,.56,.62),vec3(1.04,1.,.96),f)*(.83+.24*vis+relief*.42);

    if(relief>.02){
      vec3 N=vec3(n.x,n.z,-n.y);
      float grit=grainAt(p,N,2,max(.0,log2(t/focal*2.9))).g;
      float strength=smoothstep(.02,.205,relief);
      floorColor*=1.+(grit-.50)*1.35*strength;
      if(!moving&&t<1.1*focal&&strength>0.){
        vec3 q=p*2.12;
        float l=max(.0,log2(t/focal*5.3));
        float seed=grainAt(q,N,2,l).g;
        vec3 T=normalize(cross(N,abs(N.y)<.8?vec3(0.,1.,0.):vec3(1.,0.,0.)));
        vec3 B=cross(N,T);
        float dx=grainAt(q+T*.59,N,2,l).g-seed;
        float dy=grainAt(q+B*.59,N,2,l).g-seed;
        float light=dot(sun,normalize(N-(T*dx+B*dy)*2.3));
        floorColor*=1.+((light-vis)*.48+(seed-.5)*.86)*strength*(1.-smoothstep(.37,1.1,t/focal));
      }
    }
    floorColor*=1.-(shadow?1.:.45)*ao;
    if(studio==1){
      float wet=moisture*smoothstep(.33,.10+1.,.84+stone-relief*3.);
      floorColor*=mix(vec3(1.),vec3(.45,.49,.54),wet);
      float graz=pow(1.-sat(-dot(normalize(d),vec3(n.x,n.z,-n.y))),3.);
      floorColor+=vec3(.066,.102,.14)*wet*graz*(1.-ao);
    }else if(studio==0)floorColor*=vec3(1.04,1.,.942);
    floorColor+=noise*.011;
    float density=smoothstep(-1850.,-230.,p.z)*(1.-smoothstep(920.,3300.,radial));
    bg=mix(bg,finishColor(floorColor),density);
    gl_FragDepth=depth(t);
  }
  if(layer>0)bg=mix(bg,vec3(dot(bg,vec3(.3,.6,.1)))*.32,smoothstep(.4,.9,1.-uv.y));
  if(mode!=0) bg=vec3(.056,.061,.067)+noise*.005;
  frag=vec4(bg,0.);
}
