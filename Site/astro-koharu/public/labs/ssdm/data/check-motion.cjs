#!/usr/bin/env node
// node data/check-motion.cjs [path/to/V2/dist] [path/to/V3/dist]
// Linux, Node 18+, C++17, Mesa EGL+GLES3 and libwebp. No browser or GPU required.
// Render the actual capture + wall shaders, including their mode 6 linear-Z path.
// The 1x and 1.5x passes use the same CSS-space crop. Scissor only limits shading.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {execFileSync}=require('node:child_process')
const native=String.raw`
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstdint>
#include <fstream>
#include <iterator>
#include <string>
#include <vector>
using U=unsigned;
using H=void*;
using Bytes=unsigned char;
extern "C" {
H eglGetPlatformDisplay(U,H,const intptr_t*);
U eglInitialize(H,int*,int*),eglBindAPI(U),eglChooseConfig(H,const int*,H*,int,int*),eglMakeCurrent(H,H,H,H);
H eglCreateContext(H,H,H,const int*);
U glGetError(),glCreateShader(U),glCreateProgram();
const Bytes* glGetString(U);
void glShaderSource(U,int,const char*const*,const int*),glCompileShader(U),glGetShaderiv(U,U,int*),glGetShaderInfoLog(U,int,int*,char*);
void glAttachShader(U,U),glLinkProgram(U),glGetProgramiv(U,U,int*),glGetProgramInfoLog(U,int,int*,char*),glUseProgram(U);
void glGenTextures(int,U*),glBindTexture(U,U),glTexParameteri(U,U,int),glActiveTexture(U),glGenerateMipmap(U);
void glTexImage2D(U,int,int,int,int,int,U,U,const void*);
void glGenFramebuffers(int,U*),glBindFramebuffer(U,U),glFramebufferTexture2D(U,U,U,U,int);
U glCheckFramebufferStatus(U);
void glDisable(U),glEnable(U),glScissor(int,int,int,int),glViewport(int,int,int,int),glDrawArrays(U,int,int),glReadPixels(int,int,int,int,U,U,void*);
void glClear(U),glClearColor(float,float,float,float);
int glGetUniformLocation(U,const char*);
void glUniform1i(int,int),glUniform1f(int,float),glUniform2f(int,float,float),glUniform3fv(int,int,const float*);
Bytes* WebPDecodeRGBA(const Bytes*,size_t,int*,int*);
void WebPFree(void*);
}
#define CHECK(x) do{if(!(x)){fprintf(stderr,"Failure at line %d, %s\n",__LINE__,#x);exit(1);}}while(0)
constexpr U TEX=0x0de1,FB=0x8d40,RGBA=0x1908,BYTE=0x1401;
std::string readFile(const std::string& name){
  std::ifstream f(name,std::ios::binary);
  if(!f){fprintf(stderr,"missing %s\n",name.c_str());exit(1);}
  return {std::istreambuf_iterator<char>(f),{}};
}
U compile(U stage,const std::string& source){
  U s=glCreateShader(stage);
  const char* text=source.c_str();
  glShaderSource(s,1,&text,nullptr);
  glCompileShader(s);
  int ok; glGetShaderiv(s,0x8b81,&ok);
  if(!ok){char log[8192];glGetShaderInfoLog(s,sizeof(log),nullptr,log);fprintf(stderr,"%s\n",log);exit(1);}
  return s;
}
U shader(const char* file){
  U p=glCreateProgram();
  glAttachShader(p,compile(0x8b31,readFile("gl/quad.vert")));
  glAttachShader(p,compile(0x8b30,"#version 300 es\n"+readFile("gl/scene.glsl")+readFile(file)));
  glLinkProgram(p);
  int ok;glGetProgramiv(p,0x8b82,&ok);
  if(!ok){char log[8192];glGetProgramInfoLog(p,sizeof(log),nullptr,log);fprintf(stderr,"%s\n",log);exit(1);}
  return p;
}
U tex[14],fb[3];
void texture(int id,int w,int h,const Bytes* data){
  glActiveTexture(0x84c0+id);
  glBindTexture(TEX,tex[id]);
  glTexParameteri(TEX,0x2802,id==13?0x2901:0x812f);
  glTexParameteri(TEX,0x2803,id==13?0x2901:0x812f);
  glTexParameteri(TEX,0x2800,0x2601);
  glTexParameteri(TEX,0x2801,data?0x2703:0x2601);
  glTexImage2D(TEX,0,0x8058,w,h,0,RGBA,BYTE,data);
  if(data)glGenerateMipmap(TEX);
}
void attachment(int i,int id,int w,int h){
  texture(id,w,h,nullptr);
  glBindFramebuffer(FB,fb[i]);
  glFramebufferTexture2D(FB,0x8ce0,TEX,tex[id],0);
  CHECK(glCheckFramebufferStatus(FB)==0x8cd5);
}
const char* names[]={"wall","field","bent","ground","scree","screen",nullptr,nullptr,"detail",nullptr,nullptr,"strata","weather","mineral"};
int main(){
  H display=eglGetPlatformDisplay(0x31dd,nullptr,nullptr),cfg;
  CHECK(display&&eglInitialize(display,nullptr,nullptr)&&eglBindAPI(0x30a0));
  int attrs[]={0x3033,1,0x3040,0x40,0x3038},ctxattrs[]={0x3098,3,0x3038},n;
  CHECK(eglChooseConfig(display,attrs,&cfg,1,&n)&&n==1);
  H ctx=eglCreateContext(display,cfg,nullptr,ctxattrs);
  CHECK(ctx&&eglMakeCurrent(display,nullptr,nullptr,ctx));
  fprintf(stderr,"%s (%s)\n",glGetString(0x1f02),glGetString(0x1f01));
  U programs[]={shader("gl/capture.frag"),shader("gl/wall.frag")};
  glDisable(0x0bd0);glDisable(0x0b71);
  glGenTextures(14,tex);
  glGenFramebuffers(3,fb);
  for(int i=0;i<14;i++){
    if(!names[i]||i==5||i==3||i==4)continue;
    if(glGetUniformLocation(programs[0],names[i])<0&&glGetUniformLocation(programs[1],names[i])<0)continue;
    std::string file=i==0?"pigment":names[i];
    auto content=readFile("assets/"+file+".webp");
    int w,h;
    Bytes* data=WebPDecodeRGBA((const Bytes*)content.data(),content.size(),&w,&h);
    CHECK(data);
    texture(i,w,h,data);WebPFree(data);
  }
  int W,H0,w,h,cropX,cropY;
  CHECK(scanf("%d%d%d%d%d%d",&W,&H0,&w,&h,&cropX,&cropY)==6);
  int rw[]={int(ceil(W*1.48)),int(ceil(W*1.13))},rh[]={int(ceil(H0*1.48)),int(ceil(H0*1.13))};
  attachment(0,5,rw[0],rh[0]);attachment(1,7,rw[1],rh[1]);attachment(2,6,W,H0);
  std::vector<Bytes> out(w*h*4);
  float k[16]; int move;
  while(scanf("%d",&move)==1){
    for(float& f:k)CHECK(scanf("%f",&f)==1);
    for(int pass=0;pass<3;pass++){
      U p=programs[pass?1:0];
      glUseProgram(p);
      auto loc=[&](const char* name){return glGetUniformLocation(p,name);};
      for(int i=0;i<14;i++)if(names[i])glUniform1i(loc(names[i]),i==5&&move?7:i);
      glUniform1i(loc("mode"),pass==2?6:0);glUniform1i(loc("moving"),move);
      glUniform1i(loc("stage"),5);glUniform1i(loc("studio"),0);
      glUniform1i(loc("enabled"),1);glUniform1i(loc("shadow"),1);glUniform1i(loc("nSteps"),48);
      glUniform1f(loc("amp"),70);glUniform1f(loc("scope"),1.2f);glUniform1f(loc("moisture"),.48f);
      glUniform1f(loc("split"),-1);glUniform2f(loc("res"),W,H0);
      glUniform1f(loc("focal"),k[0]);glUniform2f(loc("center"),k[1],k[2]);glUniform1f(loc("dist"),k[3]);
      glUniform3fv(loc("eye"),1,&k[4]);glUniform3fv(loc("front"),1,&k[7]);
      glUniform3fv(loc("camX"),1,&k[10]);glUniform3fv(loc("camY"),1,&k[13]);
      float sun[]={-.609526f,.609526f,.5069f};glUniform3fv(loc("sun"),1,sun);
      glBindFramebuffer(FB,fb[pass?2:move]);
      if(pass){
        glViewport(0,0,W,H0);
        glEnable(0x0c11);glScissor(cropX,cropY,w,h);
      }else{
        glDisable(0x0c11);glViewport(0,0,rw[move],rh[move]);
      }
      glClearColor(0,0,0,0);glClear(0x4000);
      glDrawArrays(4,0,3);
      if(pass){
        glReadPixels(cropX,cropY,w,h,RGBA,BYTE,out.data());
        CHECK(fwrite(out.data(),1,out.size(),stdout)==out.size());
      }
      CHECK(!glGetError());
    }
  }
}
`
const W=1280,H=864,w=288,h=176,center=[W*.509,H*.516]
const ox=Math.round(center[0]-w/2),oy=Math.round(center[1]-h/2),pixels=w*h
const count=9
const tests=[
  ['plaster',44,9,200,-193,558,46],
  ['brick',34,14,225,35,550,37],
  ['joint-grazing',68,9,690,35,550,37]
]
function pose([name,yaw,pitch,d,x,y,z],f,moving,scale=1) {
  // 0.24 degree orbit plus a 1.2% dolly, interpolated in camera space.
  const q=f/(count-1)-.5
  d*=1-.012*q
  const a=(yaw+.24*q)*Math.PI/180,b=pitch*Math.PI/180
  const sa=Math.sin(a),ca=Math.cos(a),sb=Math.sin(b),cb=Math.cos(b)
  const front=[-sa*cb,-sb,-ca*cb],right=[ca,0,-sa],up=[-sa*sb,cb,-ca*sb]
  const eye=[x,y,z].map((v,i)=>v-front[i]*d)
  const focal=2560*(.64+.36*Math.min(1,Math.max(0,(d-185)/555)))*Math.min(W*.852/1536,H*.674/1040)
  return {focal,front,eye,up,right,params:[moving?1:0,focal*scale,...center.map(q=>q*scale),d,...eye,...front,...right,...up].join(' ')}
}
function decode(buffer,frame,camera,scale){
  const texels=pixels*scale*scale,offset=frame*texels*8
  const luma=new Float32Array(pixels),depth=new Float32Array(pixels)
  // For 3:2 reduction the overlap of a CSS pixel and two source pixels is
  // either (2/3,1/3) or (1/3,2/3) on each axis. Filter luma and linear depth.
  for(let j=0;j<pixels;j++){
    const x=j%w,y=Math.floor(j/w)
    const start=Math.floor(x*scale)+Math.floor(y*scale)*(w*scale)
    const fx=x%2?2/3:1/3,fy=y%2?2/3:1/3
    let color=0,zsum=0,valid=true
    for(let v=0;v<scale;v++)for(let u=0;u<scale;u++){
      const weight=scale===1?1:(u?fx:1-fx)*(v?fy:1-fy)
      const k=offset+(start+u+v*w*scale)*4,z=k+texels*4
      color+=weight*(buffer[k]*.2126+buffer[k+1]*.7152+buffer[k+2]*.0722)
      if(!buffer[z+3])valid=false
      zsum+=weight*(buffer[z]*65536+buffer[z+1]*256+buffer[z+2])*(18000/16777215)
    }
    luma[j]=color
    depth[j]=valid?zsum:0
  }
  return {...camera,luma,depth}
}
function metrics(){
  let n=0,consistent=0,all=0,abs=0,sq=0,over=0,overZ=0,zsum=0,travel=0,alpha=0,total=0
  let hist=new Uint32Array(2561)
  // Back-project the current hit into world space and then into the previous view.
  // Linear Z is forward distance, so the ray must not be normalized.
  function pair(a,b,identicalPose){
    for(let i=0;i<pixels;i++){
      const z=b.depth[i]
      if(!z)continue
      const x=i%w,y=Math.floor(i/w)
      let px=x,py=y,expected=z
      if(!identicalPose){
        const u=(x+ox+.5-center[0])/b.focal,v=(y+oy+.5-center[1])/b.focal
        const delta=k=>b.eye[k]-a.eye[k]+z*(b.front[k]+u*b.right[k]+v*b.up[k])
        const dx=delta(0),dy=delta(1),dz=delta(2)
        const dot=axis=>axis[0]*dx+axis[1]*dy+axis[2]*dz
        expected=dot(a.front)
        if(expected<=0)continue
        px=dot(a.right)*a.focal/expected+center[0]-ox-.5
        py=dot(a.up)*a.focal/expected+center[1]-oy-.5
      }
      const X=Math.floor(px),Y=Math.floor(py)
      if(X<0||Y<0||X>=w-1||Y>=h-1)continue
      const t=Y*w+X,fu=px-X,fv=py-Y
      total++
      if(!a.depth[t]||!a.depth[t+1]||!a.depth[t+w]||!a.depth[t+w+1]){alpha++;continue}
      function bilinear(arr){
        return (arr[t]*(1-fu)+arr[t+1]*fu)*(1-fv)+(arr[t+w]*(1-fu)+arr[t+w+1]*fu)*fv
      }
      const e=Math.abs(bilinear(a.depth)-expected)*.8
      n++
      zsum+=e
      travel+=Math.hypot(px-x,py-y)
      if(e>2)overZ++
      const diff=Math.abs(bilinear(a.luma)-b.luma[i])
      all+=diff
      if(e>.5)continue
      consistent++
      abs+=diff;sq+=diff*diff
      hist[Math.round(10*diff)]++
      if(diff>8)over++
    }
  }
  function result(){
    if(!consistent)throw Error('No corresponding pixels. Verify mode 6 encoding and ROI.')
    const fmt=v=>+v.toFixed(5)
    let cumulative=0,p95=0
    for(let k=0;k<hist.length;k++){cumulative+=hist[k];if(cumulative>=consistent*.95){p95=k/10;break}}
    return {projected:total,alphaRejected:alpha,comparisons:n,meanShiftPx:fmt(travel/n),
      meanDepthDeltaMM:fmt(zsum/n),over2mmPct:fmt(100*overZ/n),
      depthConsistentSamples:consistent,depthConsistentPct:fmt(consistent*100/n),
      allSamplesMeanAbsLuma:fmt(all/n),meanAbsLuma:fmt(abs/consistent),rmsLuma:fmt(Math.sqrt(sq/consistent)),p95Luma:p95,over8LumaPct:fmt(over*100/consistent)}
  }
  return {pair,result}
}
function render(exe,cwd,cameras,scale){
  const input=[[W,H,w,h,ox,oy].map(v=>v*scale).join(' '),...cameras.map(p=>p.params)].join('\n')+'\n'
  const bytes=cameras.length*pixels*8*scale*scale
  const data=execFileSync(exe,[],{cwd,input,maxBuffer:bytes+65536,stdio:['pipe','pipe','inherit'],env:{...process.env,LIBGL_ALWAYS_SOFTWARE:'1'}})
  if(data.length!==bytes)throw Error('Incomplete response from native renderer')
  return cameras.map((p,i)=>decode(data,i,p,scale))
}
function test(exe,cwd){
  const cameras=tests.flatMap(t=>[...Array.from({length:count},(_,i)=>pose(t,i,true)),pose(t,count-1,false)])
  const locked=tests.flatMap(t=>Array.from({length:count},(_,i)=>pose(t,i,false,1.5)))
  const frames=render(exe,cwd,cameras,1)
  const high=render(exe,cwd,locked,1.5)
  return tests.map(([name],k)=>{
    const s=k*(count+1),t=k*count,motion=metrics(),settle=metrics(),resize=metrics(),lock=metrics()
    for(let i=1;i<count;i++)motion.pair(frames[s+i-1],frames[s+i],false)
    settle.pair(frames[s+count-1],frames[s+count],true)
    resize.pair(frames[s+count-1],high[t+count-1],true)
    for(let i=1;i<count;i++)lock.pair(high[t+i-1],high[t+i],false)
    return {name,motion:motion.result(),settle:settle.result(),resize:resize.result(),locked:lock.result()}
  })
}
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'wall-motion-'))
try {
  const exe=path.join(tmp,'native')
  execFileSync('g++',['-x','c++','-std=c++17','-O2','-','-l:libGLESv2.so.2','-l:libEGL.so.1','-l:libwebp.so.7','-o',exe],{input:native})
  const dirs=process.argv.slice(2)
  if(!dirs.length)dirs.push(path.join(__dirname,'..'))
  const report={
    path:'OpenGL ES 3, stage F, capture + wall only, 48 base steps, 56 mm, 135 deg, moisture .48',
    viewport:[W,H],crop:[ox,oy,w,h],movingFrames:count,orbitDegrees:.24,pushPercent:1.2,
    metric:'8-bit display luma MAE after backwards reprojection. Bilinear previous frame sampled at the corresponding subpixel. Reject >0.5 mm forward-Z mismatch for luma only. No JS pacing, floor, fibres, compositor or display. Motion uses 1x, locked uses 1.5x static settings for the entire path (counterfactual for V2). Settle and resize compare last moving vs static at identical pose, 1x to 1x and 1x to 1.5x respectively. 1.5x is area-filtered to 1x. Capture itself uses 1.13x moving / 1.48x static at each render resolution.',
    results:dirs.map(dir=>test(exe,path.resolve(dir)))
  }
  console.log(JSON.stringify(report,null,2))
} finally {fs.rmSync(tmp,{recursive:true,force:true})}
