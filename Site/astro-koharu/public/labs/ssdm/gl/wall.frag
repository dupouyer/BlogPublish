#ifndef MESH
// Reproject a candidate to the receiver plane, then back to the wider camera.
vec4 capture(vec3 p,float height){
  vec3 q=vec3(p.xy,0.)-eye;
  float z=dot(front,q);
  vec2 projected=(center+(focal/max(z,.01))*vec2(dot(q,camX),dot(q,camY)))/res;
  vec2 st=(projected-.5)/scope+.5;
  if(z<=0.||outside(st))return receiver(wc(p.xy));
  vec4 m=textureLod(screen,st,0.);
  // Correct the capture footprint at the final contact instead of
  // oversmoothing sharp ridge lines at a distance.
  if(m.y>.25&&p.z-m.x*height<3.)return receiver(wc(p.xy));
  // At a subpixel silhouette or detached edge, use the unfiltered layer flags.
  if(abs(m.g-.25)<.245||abs(m.g-.75)<.238||m.w-m.z>.001||abs(front.z)<.43){
    vec4 raw=receiver(wc(p.xy));
    float a=1.-smoothstep(.25,.43,abs(front.z));
    if(m.w-m.z>.001||abs(m.g-.25)<.245||abs(m.g-.75)<.238)a=1.;
    m=mix(m,raw,a);
  }
  return m;
}
#endif
float sd(vec2 p){return (textureLod(field,wc(p),0.).b*255.-128.)/1.5;}
float shell(vec3 p){
  vec2 p2=p.xy;
  float back=smoothstep(0.,56.,-p.z);
  p2+=back*vec2(sin(.067*p.z+.036*p.y)*3.+sin(.165*p.z+.046*p.x)*1.9,cos(.084*p.z+.036*p.x)*3.);
  float d=sd(p2);
  if(back>.01)d=mix(d,(textureLod(field,wc(p2),3.25).b*255.-128.)/1.5,back*.73);
  // The return is eroded into the slab, with deeper joints between courses.
  float z=clamp(-p.z/124.,0.,1.);
  float joints=1.-smoothstep(1.,9.,abs(fract((p.y+63.)/88.)-.5)*88.);
  vec2 flakeUV=vec2(.427+abs(p.z)*.00022,.44+.119*sin(p.y*.041));
  float chip=textureLod(field,flakeUV,0.).r*3.8;
  return d-(.25+chip+6.7*joints+6.*smoothstep(.88,1.,z))*smoothstep(0.,.15,z);
}
#ifndef MESH
bool hit(vec3 rd,float height,out float t,out bool side){
  vec3 inv=mix(vec3(-1.),vec3(1.),greaterThanEqual(rd,vec3(0.)))/max(abs(rd),vec3(.000001));
  vec3 a=(vec3(-768.,0.,-124.)-eye)*inv;
  vec3 b=(vec3(768.,1014.,height+.05)-eye)*inv;
  vec3 A=min(a,b),B=max(a,b);
  float start=max(nearZ,max(A.x,max(A.y,A.z)));
  float stop=min(farZ,min(B.x,min(B.y,B.z)));
  if(stop<=start)return false;
  float base=-eye.z/rd.z;
  if(rd.z>=-.00001||base<=nearZ)return false;
  side=false;
  float limit=min(base,stop);
  if(height>0.001&&limit>start){
    float slope=length(rd.xy);
    int count=min(240,nSteps+int(min(144.,max(0.,(slope*(limit-start)-float(nSteps)*1.25)*.62))));
    float dt=(limit-start)/float(count);
    int refinement=slope>1.6*abs(rd.z)?8:4;
    float last=start;
    bool closeToFace=false;
    for(int i=0;i<=240;i++){
      if(i>count)break;
      int pieces=closeToFace?refinement:1;
      for(int j=1;j<=8;j++){
        if(j>pieces)break;
        t=start+(float(i)+float(j-pieces)/float(pieces))*dt;
        vec3 p=eye+t*rd;
        vec4 m=capture(p,height);
        closeToFace=m.y>.25&&p.z-m.x*height<3.;
        if(occupied(m,p.z/height)){
          for(int k=0;k<5;k++){
            float x=(last+t)*.5;
            vec3 q=eye+rd*x;
            if(occupied(receiver(wc(q.xy)),q.z/height))t=x;else last=x;
          }
          side=sd((eye+t*rd).xy)<.66;
          return true;
        }
        last=t;
      }
    }
  }
  if(base<=stop&&base>=start&&sd((eye+base*rd).xy)>=0.){
    t=base;return true;
  }
  // Trace the finite thickness behind the receiver using the signed distance
  // to the broken contour. A miss leaves the already rendered ground untouched.
  t=max(start,base);float prev=t;
  for(int i=0;i<98;i++){
    if(t>=stop)return false;
    float d=shell(eye+t*rd);
    if(d>=-.04){
      for(int j=0;j<5;j++){
        float test=(prev+t)*.5;
        if(shell(eye+test*rd)>-.04)t=test;else prev=test;
      }
      side=true;return true;
    }
    prev=t;
    t+=clamp(-d*.78,.69,48.)/max(.04,length(rd.xy));
  }
  return false;
}
#endif
float contact(vec3 p,float h,vec3 n,vec3 L){
  if(!shadow||h<.01)return 1.;
  float strength=0.;
  float maxD=min(217.,(h-p.z)/max(L.z,.06));
  vec3 q=p+n*.96;
  for(int i=0;i<28;i++){
    float f=float(i);
    float l=1.7+f*(1.15+.213*f);
    if(l>maxD)break;
    vec3 pos=q+l*L;
    vec2 tc=wc(pos.xy);
    if(outside(tc))break;
    vec4 m=receiver(tc);
    if(m.y<.25)continue;
    float pen=.085*l+.9;
    float occlusion=smoothstep(-pen,pen,m.z*h-pos.z-1.1);
    if(m.y>.75){
      float above=smoothstep(-pen,pen,m.x*h-pos.z-1.1);
      float below=smoothstep(-pen,pen,pos.z-m.w*h+1.1);
      occlusion=max(occlusion,above*below);
    }
    strength=max(strength,occlusion*(1.-smoothstep(119.,215.,l)));
    if(strength>.99)break;
  }
  return 1.-strength*.935;
}
// The three projected slope pairs live in the object's coordinate basis.
// Projecting the weighted gradient back on the tangent plane keeps fine rock
// fracture in place even when the main normal rotates across a chipped edge.
vec4 mineralGrain(vec3 p,vec3 n,int id,float footprint){
  vec3 w=n*n;w*=w;w/=max(.001,w.x+w.y+w.z);
  float density=id==2?3.67:id==3?6.13:4.91;
  vec3 q=p*(density/768.)+vec3(.189,.371,.692);
  float m=max(0.,log2(footprint*density*1.08));
  vec3 a=textureLod(mineral,q.zy,m).rgb-.5;
  vec3 b=textureLod(mineral,q.xz,m).rgb-.5;
  vec3 c=textureLod(mineral,q.xy,m).rgb-.5;
  vec3 grad=vec3(0.,a.y,a.x)*w.x+vec3(b.x,0.,b.y)*w.y+vec3(c.xy,0.)*w.z;
  return vec4(grad-dot(n,grad)*n,dot(w,vec3(a.z,b.z,c.z)));
}
const float PI=3.14159265;
float pow5(float v){float x=v*v;return v*x*x;}
vec3 shade(vec3 albedo,vec3 n,vec3 v,float r,float ao,float vis,float moss,float wet,vec2 surfaceXY){
  vec3 H=normalize(sun+v);
  float nl=sat(dot(n,sun)),nv=clamp(dot(n,v),.002,1.),nh=sat(dot(n,H)),vh=sat(dot(v,H));
  float a=r*r, a2=a*a;
  float q=nh*nh*(a2-1.)+1.;
  float D=a2/(PI*q*q);
  float G=.5/max(1e-4,nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
  float F=mix(.034,.022,wet);
  float spec=(F+(1.-F)*pow5(1.-vh))*D*G;
  vec3 alb=pow(albedo,vec3(2.15));
  float up=n.y*.5+.5;
  vec3 ambient=mix(vec3(.263,.164,.109),vec3(.403,.54,.755),up);
  vec3 key=vec3(1.17,1.002,.82)*1.76;
  if(studio==1){
    ambient=mix(vec3(.182,.15,.129),vec3(.56,.72,.94),up);
    key=vec3(.82,.945,1.1)*1.31;
  }else if(studio==2){
    ambient=mix(vec3(.27,.248,.231),vec3(.54,.565,.595),up);
    key=vec3(1.34);
  }
  // Broad light falloff in world space. Keep it identical for both views.
  if(studio==0){
    vec2 offset=(surfaceXY-vec2(342.*sun.x,655.))/vec2(840.,655.);
    key*=.56+.47*exp(-dot(offset,offset)*.96);
    ambient*=vec3(.89,.952,1.03);
  }
  vec3 outC=alb*ambient*ao + alb*key*(.88*nl+.12*sat(.81*dot(n,sun)+.19))*vis*mix(.75,1.,ao);
  if(stage>=5){
    vec3 R=reflect(-v,n);
    float fres=pow5(1.-nv);
    float sky=smoothstep(-.14,.65,R.y);
    vec3 hemi=mix(vec3(.128,.094,.064),vec3(.61,.737,.97),sky);
    float panel=pow(sat(dot(R,normalize(vec3(.46,.72,.58)))),mix(90.,4.,r));
    vec3 reflection=hemi*(.19+.72*panel)*(F+(.59-F)*fres)*(1.-.64*r);
    float rim=pow(sat(dot(n,normalize(vec3(-sun.x,.39,-.45)))),1.5)*(studio==2?.23:1.);
    // Broad overcast opening reflected in water retained in the most recessed pores.
    float opening=smoothstep(.29,.84,dot(R,normalize(vec3(-.47,.60,.64))));
    float film=smoothstep(.28,.86,wet)*(1.-.75*r);
    reflection+=vec3(.62,.81,1.)*(.044+.30*fres)*film*(.54+opening*1.34)*sky;
    // A soft rectangle of sky between neighbouring buildings. Its reflected
    // elevation changes with the view, most visible from the dry side.
    if(studio==1){
      float band=smoothstep(.18-r*.18,.36+r*.35,R.y)*(1.-smoothstep(.7-r*.27,.91+r*.25,R.y));
      float openingWidth=1.-smoothstep(.32,.65+min(r*.42,.29),abs(R.x+.43));
      float skyStrip=band*openingWidth*smoothstep(-.12,.33,R.z);
      reflection+=skyStrip*vec3(.66,.82,1.)*(.057+.36*fres)*smoothstep(.30,.75,wet)*(1.-r);
    }
    outC+=alb*ao*vec3(.126,.068,.039)*(1.-nl)*(1.-vis);
    outC+=ao*(reflection+rim*(alb+.038)*vec3(.49,.646,.86)*(.56+fres*.4));
    outC+=key*nl*vis*min(.62,spec*1.54);
    // Moss retroreflection, wrap and transmission in growing tips.
    float fuzz=pow(1.-nv,2.)*.7+.19+.27*pow5(1.-vh);
    outC+=moss*vec3(.092,.135,.026)*ao*fuzz*(.53+.57*vis);
    outC+=alb*vec3(.12,.142,.042)*moss*sat(dot(-n,sun)+.33);
  }
  return finishColor(pow(max(outC,vec3(0.)),vec3(1./2.15)));
}
float layerHeight(vec2 st,int k){
  vec2 height=textureLod(strata,st,0.).rg;
  return k==1?height.y:height.x;
}
vec3 layerNormal(vec2 st,int k,float a){
  vec2 u=vec2(1./size.x,0.),v=vec2(0.,1./size.y);
  float dx=layerHeight(st-u,k)-layerHeight(st+u,k);
  float dy=layerHeight(st+v,k)-layerHeight(st-v,k);
  return normalize(vec3(vec2(dx,dy)*a,2.))*(k==1?-1.:1.);
}
void main(){
  float h=enabled&&stage>=3?amp:0.;
  float t;bool side=false;
#ifdef MESH
  vec3 p=meshPosition;
  t=dot(front,p-eye);
  if(p.y<0.||p.y>1014.)discard;
#else
  vec3 d=ray(uv);
  if(stage==6)h=0.; // Backing for the independently rasterized surface.
  if(!hit(d,h,t,side))discard;
  vec3 p=eye+t*d;
  if(stage==6&&!side)discard;
#endif
  vec2 tc=wc(p.xy);
  vec3 material=textureLod(field,tc,0.).rgb;
  vec3 layers=textureLod(strata,tc,0.).rgb;
  bool detached=material.r-layers.r>.0015;
  int surface=0;
#ifdef MESH
  if(sheet==4)side=true;
  else if(sheet!=3&&material.b<.50196)discard;
  if(sheet==0&&detached&&layers.b<.5)discard;
  if((sheet==1||sheet==2)&&!detached)discard;
  if(sheet==1&&layers.b<.5)discard;
  surface=sheet==4?0:sheet;
#else
  if(h>.01&&detached&&!side){
    float local=p.z/h;
    float diff=abs(material.r-local);
    if(layers.b<.5||abs(layers.r-local)<diff)surface=2;
    if(layers.b>=.5&&abs(layers.g-local)<min(diff,abs(layers.r-local)))surface=1;
  }
#endif
  // The vertical edge is a separate surface between soffit and top.
#ifndef MESH
  if(!side&&detached&&h>.01&&abs(layers.b-.5)<.0048&&p.z<material.r*h-.07&&p.z>layers.g*h+.07)surface=3;
#endif
  vec3 V=normalize(eye-p);
  gl_FragDepth=depth(t);
  if(mode==6){
    // Preserve linear camera depth precision even at long distance.
    highp uint v=uint(clamp(t/farZ,0.,1.)*16777215.+.5);
    frag=vec4(vec3(uvec3((v>>16u)&255u,(v>>8u)&255u,v&255u))/255.,1.);
    return;
  }
  if(mode==3){frag=vec4(1.);return;}
  float lod=clamp(log2(t/focal*.81),0.,3.2);
  vec3 albedo=textureLod(wall,tc,lod).rgb;
  vec3 data=textureLod(bent,tc,lod).rgb;
  vec3 n=decode(data.rg);
  float ao=data.b;
  float displacement=material.r;
  vec3 params=textureLod(weather,tc,lod).rgb;
  if(side){
    float r=2.6;
    vec2 grad=vec2(shell(p-vec3(r,0,0))-shell(p+vec3(r,0,0)),shell(p-vec3(0,r,0))-shell(p+vec3(0,r,0)));
    vec3 normal=normalize(vec3(grad,.07+.15*abs(grad.x)));
    vec2 xy=p.xy-normal.xy*6.;
    float z=abs(p.z-6.);
    float course=floor((1012.-p.y)/87.);
    float u=mod(course,2.)>.5?722.:872.;
    if(course<2.5)u=551.;
    if(course>2.5&&course<3.5)u=885.;
    if(course>6.5)u-=115.;
    vec2 flank=vec2(u+z-68.,clamp(1014.-p.y,20.,997.));
    vec2 top=vec2(630.+mod(abs(p.x+768.),243.),350.+mod(z*.35,55.));
    vec2 st=mix(flank,top,step(abs(normal.x),abs(normal.y)))/size;
    vec3 stone=textureLod(wall,st,lod).rgb;
    vec3 c=textureLod(wall,wc(xy),lod).rgb;
    vec3 join=textureLod(field,wc(xy),0.).rgb;
    float chalk=step(.5,join.g)*(1.-smoothstep(-26.,68.,z))*step(.0,p.z+50.);
    stone=mix(stone,vec3(.89,.78,.63)*(.67+stone.g),chalk*.74);
    if(dot(stone,stone)<.01)stone=vec3(.48,.33,.25);
    albedo=mix(stone,c,.42*(1.-smoothstep(0.,14.,z)));
    vec3 sideN=decode(textureLod(bent,st,lod).rg);
    vec3 U=vec3(0.,0.,1.),B=cross(normal,U);
    n=normalize(normal+sideN.x*U*.38+sideN.y*B*.38);
    ao=.86;
    material.g=textureLod(field,st,0.).g;
    displacement=0.;
  }

  int id=1+int(clamp(floor(material.g*4.),0.,3.));
  if(surface==3){
    vec2 u=vec2(1./size.x,0.),v=vec2(0.,1./size.y);
    float dx=textureLod(strata,tc-u,0.).b-textureLod(strata,tc+u,0.).b;
    float dy=textureLod(strata,tc+v,0.).b-textureLod(strata,tc-v,0.).b;
    float lip=sat((p.z/max(amp,.001)-layers.g)/max(.001,material.r-layers.g));
    n=normalize(vec3(vec2(dx,dy),.013*(lip-.45)+.0001)+.00001*V);
    displacement=p.z/max(.001,amp);
    id=3;albedo=mix(vec3(.56,.477,.38),vec3(.82,.738,.61),lip);
    ao=.49+.36*lip;params=vec3(.89,.91,.21);
  }else if(surface!=0){
    displacement=surface==1?layers.g:layers.r;
    n=layerNormal(tc,surface,amp);
    id=surface==1?3:2;
    albedo=surface==1?vec3(.593,.486,.381):vec3(.422,.359,.287);
    ao=.34;
    params=vec3(.91,.62,.36);
  }
  if(surface==0&&!side){
    n=normalize(vec3(n.xy*clamp(amp/70.,.28,1.88),max(n.z,.078)));
    if(detached&&layers.b>=.5){
      float lift=1.-smoothstep(.495,.65,layers.b);
      ao=mix(ao,.88,lift*.45);
    }
  }
  float moss=id==4?1.:0.;
  float steep=1.-smoothstep(.125,.78,abs(n.z));
  float px=(t/focal)*inversesqrt(max(.165,abs(dot(n,V))));
  float fine=1.-smoothstep(.29,1.9,px);
  float microLOD=clamp(log2(px*(id==4?4.2:2.62)),.0,5.);
  vec3 mp=side||h>.01?p:vec3(p.xy,displacement*amp);
  vec3 micro=grainAt(mp,n,id,microLOD);
  float mu=id==1?.294:id==2?.508:id==3?.768:.368;
  float variation=clamp((micro.g-mu)*(id==3?1.75:1.),-.33,.34);
  float gain=.37+.52*fine+steep*.40;

  if(moss>.0)albedo=mix(albedo,micro*vec3(.84,.76,.72),.69);
  else{
    float blend=side?.57:surface>0?.53:.58*steep;
    vec3 grains=micro*(id==1?vec3(1.07,1.12,1.27):surface==1?vec3(.74,.715,.664):vec3(.88));
    albedo=mix(albedo,grains,blend);
    albedo*=1.+variation*gain;
  }
  // Use the same grain lobe and first-hit refinement while orbiting.
  // Wet porous clay turns darker first. The film forms on upper-facing
  // shelves, and is strongest where runoff or crevices hold the water.
  float retention=sat(params.b+.19*max(0.,n.y)+.20*(1.-params.g));
  if(studio==1){
    float flow=textureLod(weather,tc+vec2(.0028,-.023),1.7).b;
    float rain=.27+.26*flow+.33*smoothstep(.08,.84,n.y);
    retention=sat(retention+rain*(1.-.6*retention));
  }
  float deposit=0.;
  if(px<1.88){
    float ds=max(.35,px*.66);
    vec3 tangent=normalize(cross(n,abs(n.y)<.9?vec3(0.,1.,0.):vec3(0.,0.,1.)));
    vec3 bitangent=cross(n,tangent);
    float du=grainAt(mp+tangent*ds,n,id,microLOD).g-micro.g;
    float dv=grainAt(mp+bitangent*ds,n,id,microLOD).g-micro.g;
    vec3 gradient=(tangent*du+bitangent*dv)*(1.34+steep*.50)*fine;
    if(id!=4){
      vec4 grit=mineralGrain(mp,n,id,px);
      float gainM=(id==1?.87:id==2?1.23:.83)*fine;
      gradient+=grit.xyz*gainM;
      deposit=grit.w*gainM;
      albedo*=1.+min(0.,deposit)*.72;
      vec3 inclusion=id==1?vec3(.91,.734,.569):vec3(.834,.772,.658);
      albedo=mix(albedo,inclusion,sat(deposit*(id==1?.61:.43)));
    }
    float wetFlat=stage>=5&&!white?smoothstep(.30,.89,moisture*retention):0.;
    n=normalize(n-gradient*(1.-.45*wetFlat));
  }
  float humidity=sat(moisture*(retention-.17*deposit));
  float variance=.13*smoothstep(.25,2.,px);
  float rough=clamp(params.r+.215*params.b-.60*humidity+.13*variation-.13*deposit,.207,.98);
  rough=min(.98,sqrt(rough*rough+variance*(1.-rough)));
  if(side)rough=.78;
  if(mode==1){frag=vec4(vec3(surface==0&&layers.b<.5&&!side?layers.r:displacement),1.);return;}
  if(mode==2){frag=vec4(n*.5+.5,1.);return;}
  if(mode==4){frag=vec4(vec3(rough),1.);return;}
  if(mode==5){frag=vec4(vec3(retention),1.);return;}
  float gray=dot(albedo,vec3(.27,.63,.10));
  albedo=clamp(mix(vec3(gray),albedo,1.024+moss*.21),.01,.99);
  if(moss>.0)albedo*=vec3(.971,1.063,.93);
  if(white){albedo=vec3(.715);moss=0.;rough=.79;humidity=0.;}
  if(stage==0){frag=vec4(albedo,1.);return;}
  if(stage>=5&&!white)albedo*=1.-vec3(.335,.31,.282)*humidity;
  float cavity=white?1.:mix(.57,1.04,params.g);
  ao=stage>=2?max(.11,ao*.84+.16)*cavity*(.71+.29*smoothstep(0.,61.,p.y)):1.;
  float mask=stage<4||!shadow?1.:side?.78:contact(p,h,n,sun);
  vec3 color=shade(albedo,n,V,rough,ao,mask,moss,humidity,p.xy);
  if(layer>0&&id!=layer)color=vec3(dot(color,vec3(.28,.6,.12)))*vec3(.232,.24,.255);
  frag=vec4(color+grain(gl_FragCoord.xy)*.004,1.);
}
