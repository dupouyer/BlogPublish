// 1535 × 1023 cells. Both tile axes divide exactly, so there are no
// degenerate edge cells. Adjacent instances fetch identical border vertices.
const NX = 307, NY = 11, COLS = 5, ROWS = 93
// Under the two detached areas, reuse the first 96 columns of the EBO.
// Inclusive extents [0,0]..[672,781] and [1055,385]..[1535,946].
const PATCH = 96, LEFT = 7*71, RIGHT = 5*51

export const referenceVS = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform vec2 res,center;
uniform vec3 eye,front,camX,camY;
uniform float focal,amp;
uniform sampler2D field,strata;
uniform mediump int sheet;
layout(location=1) in vec3 edgeVertex;
out vec3 meshPosition;
const int cols=${COLS}, nx=${NX}, ny=${NY};
const int patchWidth=${PATCH}, leftCount=${LEFT};
const float nearZ=6.,farZ=18000.;
void main(){
  if(sheet>=3){
    meshPosition=vec3(edgeVertex.xy,edgeVertex.z*amp);
  }else{
  int i=gl_InstanceID;
  ivec2 origin;
  if(sheet==0)origin=ivec2(nx*(i%cols),ny*(i/cols));
  else if(i<leftCount)origin=ivec2(patchWidth*(i%7),ny*(i/7));
  else{
    i-=leftCount;
    origin=ivec2(1055+patchWidth*(i%5),385+ny*(i/5));
  }
  ivec2 local=ivec2(gl_VertexID/(ny+1),gl_VertexID%(ny+1));
  ivec2 pixel=origin+local;
  float height;
  if(sheet==0)height=texelFetch(field,pixel,0).r;
  else{
    vec2 layers=texelFetch(strata,pixel,0).rg;
    height=sheet==1?layers.g:layers.r;
  }
  meshPosition=vec3(float(pixel.x)-767.5,1013.5-float(pixel.y),amp*height);
  }
  vec3 delta=meshPosition-eye;
  float z=dot(front,delta);
  vec2 xy=vec2(dot(camX,delta),dot(camY,delta));
  // Inverse of ray(), with center in lower-left framebuffer coordinates.
  vec2 clipXY=(2.*center/res-1.)*z+(2.*focal/res)*xy;
  float clipZ=((farZ+nearZ)*z-2.*nearZ*farZ)/(farZ-nearZ);
  gl_Position=vec4(clipXY,clipZ,z);
}`

// Intersect each of the same two CCW triangles as the instanced grid.
// Keep world XY and normalized height so changing amp never rebuilds the VBO.
function referenceEdges(images){
  const w=1536,h=1024,c=document.createElement('canvas')
  c.width=w;c.height=h
  const ctx=c.getContext('2d',{willReadFrequently:true})
  function read(img){
    ctx.drawImage(img,0,0,w,h)
    return ctx.getImageData(0,0,w,h).data
  }
  const field=read(images.map), strata=read(images.strata)
  c.width=c.height=1
  const lip=[], rim=[]
  function contour(mask,cut,dst){
    const inside=i=>mask[i+2]>=cut
    function cross(i,j){
      const t=(cut-mask[i+2])/(mask[j+2]-mask[i+2])
      const lerp=(a,b)=>a+t*(b-a)
      return [lerp((i>>2)%w,(j>>2)%w)-767.5,
              1013.5-lerp(Math.floor(i/(4*w)),Math.floor(j/(4*w))),
              lerp(field[i],field[j]),lerp(strata[i],strata[j]),
              lerp(strata[i+1],strata[j+1]),lerp(field[i+2],field[j+2])-128,
              lerp(strata[i+2],strata[j+2])-127.5]
    }
    function segment(a,b){
      if(a[0]===b[0] && a[1]===b[1])return
      const cuts=[0,1]
      function clip(x,y){
        if(x*y<0)cuts.push(x/(x-y))
      }
      // Split where the detached state, wall coverage, or current cap changes.
      const d0=a[2]-a[3]-.0015*255,d1=b[2]-b[3]-.0015*255
      clip(d0,d1)
      const k=dst===lip?5:6
      clip(a[k],b[k])
      if(cuts.length>2)cuts.sort((u,v)=>u-v)
      const at=(i,t)=>a[i]+t*(b[i]-a[i])
      function vertex(t,i){
        dst.push(at(0,t),at(1,t),i===0?0:at(i,t)/255)
      }
      for(let j=1;j<cuts.length;j++){
        const l=cuts[j-1],r=cuts[j],m=(l+r)*.5
        if(r-l<1e-8)continue
        const detached=d0+(d1-d0)*m>0
        if(dst===lip&&(!detached||at(5,m)<0))continue
        const low=dst===lip?4:0
        const high=dst===rim&&detached&&at(6,m)<0?3:2
        if(at(high,m)<=(low?at(low,m):0))continue
        vertex(l,low);vertex(r,low);vertex(l,high)
        vertex(l,high);vertex(r,low);vertex(r,high)
      }
    }
    function triangle(i,j,k){
      // The inside-to-outside crossing starts the oriented boundary.
      const a=inside(i),b=inside(j),d=inside(k)
      if(a===b&&b===d)return
      const p=a!==b?cross(i,j):cross(j,k)
      const q=a!==d?cross(k,i):cross(j,k)
      if(a)segment(p,q)
      else segment(q,p)
    }
    for(let y=0;y<h-1;y++)for(let x=0;x<w-1;x++){
      const i=4*(y*w+x),j=i+4,k=i+4*w
      if(inside(i)===inside(j)&&inside(i)===inside(k)&&inside(i)===inside(k+4))continue
      triangle(i,k,j)
      triangle(j,k,k+4)
    }
  }
  contour(strata,127.5,lip)
  contour(field,128,rim)
  const vertices=new Float32Array(lip.length+rim.length)
  vertices.set(lip);vertices.set(rim,lip.length)
  return {vertices,lip:lip.length/3,rim:rim.length/3}
}

export function makeReference(gl,images){
  // Walk the short axis first for locality in the post-transform cache.
  // 40,524 index bytes, no CPU height readback or vertex buffer.
  const data=new Uint16Array(NX*NY*6)
  let k=0
  for(let x=0;x<NX;x++)for(let y=0;y<NY;y++){
    const a=x*(NY+1)+y, b=a+NY+1
    // Image y increases downwards. Both triangles face world +Z.
    data[k++]=a;data[k++]=a+1;data[k++]=b
    data[k++]=b;data[k++]=a+1;data[k++]=b+1
  }
  const vao=gl.createVertexArray(), ebo=gl.createBuffer()
  if(!vao||!ebo)throw new Error('Could not create wall reference grid')
  const initial=gl.getParameter(gl.VERTEX_ARRAY_BINDING)
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ebo)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,data,gl.STATIC_DRAW)
  gl.bindVertexArray(initial)
  const count=data.length
  let edges=null
  function buildEdges(){
    const {vertices,lip,rim}=referenceEdges(images)
    const wallVAO=gl.createVertexArray(),vbo=gl.createBuffer()
    if(!wallVAO||!vbo)throw new Error('Could not allocate wall contours')
    const saved=gl.getParameter(gl.ARRAY_BUFFER_BINDING)
    gl.bindVertexArray(wallVAO)
    try{
      gl.bindBuffer(gl.ARRAY_BUFFER,vbo)
      gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW)
      gl.vertexAttribPointer(1,3,gl.FLOAT,false,0,0)
      gl.enableVertexAttribArray(1)
    }finally{gl.bindBuffer(gl.ARRAY_BUFFER,saved)}
    return {wallVAO,lip,rim}
  }
  return function render(_program,sheet=0){
    // Program and uniforms are already active. EBO binding belongs to the VAO.
    const saved=gl.getParameter(gl.VERTEX_ARRAY_BINDING)
    try{
      if(sheet>=3){
        if(!edges)edges=buildEdges()
        gl.bindVertexArray(edges.wallVAO)
        gl.drawArrays(gl.TRIANGLES,sheet===3?0:edges.lip,sheet===3?edges.lip:edges.rim)
      }else{
        gl.bindVertexArray(vao)
        gl.drawElementsInstanced(gl.TRIANGLES,sheet?PATCH*NY*6:count,gl.UNSIGNED_SHORT,0,sheet?LEFT+RIGHT:COLS*ROWS)
      }
    }finally{gl.bindVertexArray(saved)}
  }
}
