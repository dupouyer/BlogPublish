import {makeReference,referenceVS} from './reference.js'
import {fibreVS,fibreFS} from './fibres.js'
const sources = ['quad.vert','scene.glsl','capture.frag','floor.frag','wall.frag','resolve.frag']
export const shaders = Promise.all(sources.map(async path=>{
  const r=await fetch('./gl/'+path)
  if(!r.ok) throw new Error('Shader unavailable '+path)
  return r.text()
}))
export function webgl(gl,images,[vert,base,...passes]) {
  function compile(stage,text) {
    const s=gl.createShader(stage)
    gl.shaderSource(s,text); gl.compileShader(s)
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s))
    return s
  }
  const vs=compile(gl.VERTEX_SHADER,vert)
  function link(vertex,fragment){
    const shader=compile(gl.FRAGMENT_SHADER,fragment)
    const p=gl.createProgram()
    gl.attachShader(p,vertex);gl.attachShader(p,shader);gl.linkProgram(p)
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p))
    const loc={}
    for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
      const {name}=gl.getActiveUniform(p,i);loc[name]=gl.getUniformLocation(p,name)
    }
    return {p,loc}
  }
  const programs=passes.map((pass,id)=>link(vs,'#version 300 es\n'+(id===3?'':base)+pass))
  const meshDraw=makeReference(gl,images)
  programs[5]=link(compile(gl.VERTEX_SHADER,fibreVS),fibreFS)
  const tex=gl.TEXTURE_2D,F=gl.FRAMEBUFFER
  const channels={wall:0,field:1,bent:2,ground:3,scree:4,screen:5,beauty:6,zbuffer:7,detail:8,flatBeauty:9,flatDepth:10,strata:11,weather:12,mineral:13}
  const bind=(unit,t)=>{gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(tex,t)}
  const textures=[]
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE)
  ;['wall','map','bent','ground','scree',null,null,null,'detail',null,null,'strata','weather','mineral'].forEach((src,j)=>{
    const t=gl.createTexture()
    textures.push(t);bind(j,t)
    gl.texParameteri(tex,gl.TEXTURE_WRAP_S,j===13?gl.REPEAT:gl.CLAMP_TO_EDGE)
    gl.texParameteri(tex,gl.TEXTURE_WRAP_T,j===13?gl.REPEAT:gl.CLAMP_TO_EDGE)
    gl.texParameteri(tex,gl.TEXTURE_MIN_FILTER,src?gl.LINEAR_MIPMAP_LINEAR:(j===7||j===10)?gl.NEAREST:gl.LINEAR)
    gl.texParameteri(tex,gl.TEXTURE_MAG_FILTER,(j===7||j===10)?gl.NEAREST:gl.LINEAR)
    if(src) {
      gl.texImage2D(tex,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,images[src])
      gl.generateMipmap(tex)
    }
  })
  const receiver=gl.createFramebuffer(),scene=gl.createFramebuffer(),reference=gl.createFramebuffer()
  let last='',W,H,cached='',flatSize=''
  const alloc=(fb,j,w,h,fmt,channel,kind,attach)=>{
    gl.bindFramebuffer(F,fb)
    bind(j,textures[j])
    gl.texImage2D(tex,0,fmt,w,h,0,channel,kind,null)
    gl.framebufferTexture2D(F,attach,tex,textures[j],0)
    if(j!==6&&j!==9&&gl.checkFramebufferStatus(F)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Framebuffer incomplete')
  }
  function pass(idx,s,sheet=0) {
    if(idx===4&&!programs[4])programs[4]=link(compile(gl.VERTEX_SHADER,referenceVS),'#version 300 es\n#define MESH\n'+base+passes[2])
    const {p,loc:u}=programs[idx]
    gl.useProgram(p)
    for(const [key,n] of Object.entries(channels)) if(u[key])gl.uniform1i(u[key],n)
    for(const key of ['mode','moving','layer','enabled','shadow','stage','white','studio'])if(u[key])gl.uniform1i(u[key],+s[key])
    if(idx===3&&s.split<0&&s.mode!==6){
      gl.uniform1i(u.flatBeauty,channels.beauty)
      gl.uniform1i(u.flatDepth,channels.zbuffer)
    }
    if(u.sheet)gl.uniform1i(u.sheet,sheet)
    if(u.nSteps)gl.uniform1i(u.nSteps,s.steps)
    if(u.center)gl.uniform2f(u.center,s.cx,gl.canvas.height-s.cy)
    if(u.res)gl.uniform2f(u.res,gl.canvas.width,gl.canvas.height)
    for(const key of ['dist','focal','amp','split','scope','moisture'])if(u[key])gl.uniform1f(u[key],s[key])
    const axes={eye:s.eye,front:s.forward,camX:s.right,camY:s.up,sun:s.sun}
    for(const key in axes)if(u[key])gl.uniform3fv(u[key],axes[key])
    if(idx===4)meshDraw(p,sheet)
    else if(idx===5)gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,6,640*345)
    else gl.drawArrays(gl.TRIANGLES,0,3)
  }
  gl.disable(gl.BLEND)
  gl.disable(gl.DITHER)
  // Guard large framebuffers, including the enlarged receiver.
  const max=gl.getParameter(gl.MAX_TEXTURE_SIZE)
  const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
  let serial=0
  const info=document.getElementById('meter')
  function poll(q,n,w,h,stage,k=0){
    if(gl.isContextLost())return
    if(n!==serial||k>360){gl.deleteQuery(q);return}
    if(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE)){
      requestAnimationFrame(()=>poll(q,n,w,h,stage,k+1));return
    }
    const ms=gl.getQueryParameter(q,gl.QUERY_RESULT)*1e-6
    if(!gl.getParameter(ext.GPU_DISJOINT_EXT)&&Number.isFinite(ms)&&ms>0)info.textContent=stage+'  ·  '+ms.toFixed(2)+' ms  ·  '+w+' × '+h
    else info.textContent='本次 GPU 计时无效'
    if(ms>180&&!gl.getParameter(ext.GPU_DISJOINT_EXT))info.dataset.slow="yes"
    gl.deleteQuery(q)
  }
  return function(s) {
    const w=gl.canvas.width,h=gl.canvas.height
    s.scope=1.20
    const comparison=s.split>=0||s.mode===6
    const key=JSON.stringify({...s,split:comparison,w,h})
    let q=null, timing=''
    if(cached!==key){
      if(last!==w+'_'+h+'_'+s.moving){
        W=Math.min(max,Math.max(1,Math.ceil(w*(s.moving?1.13:1.48))))
        H=Math.min(max,Math.max(1,Math.ceil(h*(s.moving?1.13:1.48))))
        alloc(receiver,5,W,H,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,gl.COLOR_ATTACHMENT0)
        alloc(scene,6,w,h,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,gl.COLOR_ATTACHMENT0)
        alloc(scene,7,w,h,gl.DEPTH_COMPONENT24,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,gl.DEPTH_ATTACHMENT)
        last=w+'_'+h+'_'+s.moving
      }
      if(comparison && flatSize!==last){
        alloc(reference,9,w,h,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,gl.COLOR_ATTACHMENT0)
        alloc(reference,10,w,h,gl.DEPTH_COMPONENT24,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,gl.DEPTH_ATTACHMENT)
        flatSize=last
      }
      if(!s.moving){
        serial++
        if(ext) {
          q=gl.createQuery()
          if(q){gl.beginQuery(ext.TIME_ELAPSED_EXT,q);info.textContent='正在读取 GPU 计时…'}
        }else info.textContent='当前浏览器未提供 GPU 计时'
      }
      gl.disable(gl.DEPTH_TEST)
      if(s.enabled&&(s.stage!==6||comparison)){
        gl.bindFramebuffer(F,receiver)
        gl.viewport(0,0,W,H);pass(0,s)
      }
      const shade=(fb,v)=>{
        gl.bindFramebuffer(F,fb)
        gl.viewport(0,0,w,h)
        gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.depthFunc(gl.ALWAYS)
        pass(1,v)
        gl.depthFunc(gl.LEQUAL)
        pass(2,v)
        if(v.stage===6){
          for(let sheet=0;sheet<5;sheet++)pass(4,v,sheet)
        }
        if(v.stage>=5&&!v.white&&v.enabled&&v.mode===0&&v.amp>0&&(v.layer===0||v.layer===4)&&v.dist<1440){
          pass(5,v)
        }
      }
      if(comparison)shade(reference,{...s,stage:s.mode===6?6:s.refStage})
      shade(scene,s.mode===6?{...s,stage:5}:s)
      cached=key
      timing=comparison?'双视图合计':'单视图'
    }
    gl.bindFramebuffer(F,null)
    gl.disable(gl.DEPTH_TEST)
    pass(3,s)
    if(q){const ticket=serial;gl.endQuery(ext.TIME_ELAPSED_EXT);requestAnimationFrame(()=>poll(q,ticket,w,h,timing))}
  }
}
