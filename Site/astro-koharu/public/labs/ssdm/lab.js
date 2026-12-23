import {software} from './software.js'
import {webgl,shaders} from './gpu.js'
const $=q=>document.querySelector(q), $$=q=>[...document.querySelectorAll(q)]
const icons={
  sunny:'<circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',
  wet:'<path d="M6 12a6 6 0 1 1 11.7-2.3A4.2 4.2 0 1 1 18 18M5 17A4 4 0 1 1 6 9m4 5-2 5m7-4-2 6"/>',
  grey:'<circle cx="12" cy="12" r="9"/><path d="M12 3v18a9 9 0 0 1 0-18Z" fill="currentColor"/>',
  eye:'<path d="M2 12q10-16 20 0-10 16-20 0Z"/><circle cx="12" cy="12" r="3.5"/>',
  split:'<path d="M9 3h6m-5 0v6L4 18.5A1.7 1.7 0 0 0 5.5 21h13a1.7 1.7 0 0 0 1.5-2.5L14 9V3M7 14h10"/>',
  clay:'<circle cx="12" cy="12" r="9"/><path d="M5 17c7 2 12-2 12-12M9 20c7-1 10-5 11-10"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.5"/>',
  fullscreen:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5"/>',
  exit:'<path d="M3 8h5V3m13 5h-5V3m0 18v-5h5M8 21v-5H3"/>',
  params:'<path d="M3 6h3m4 0h11M3 12h11m4 0h3M3 18h5m4 0h9"/><circle cx="8" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  reset:'<path d="M3.5 5v5h5M4 9a8 8 0 1 1 .5 7"/>',
  camera:'<path d="M4 6.5h3L9 4h6l2 2.5h3a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.5a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="4"/>',
  chevron:'<path d="m6 9 6 6 6-6"/>',
  cube:'<path d="m12 2 9 5v10l-9 5-9-5V7l9-5Zm0 20V12L3 7m9 5 9-5"/>',
  front:'<rect x="3" y="4.5" width="18" height="15" rx="1.5"/><path d="M3 12h18m-6-7v7m-6 0v7"/>',
  side:'<path d="M4 6 20 2v20L4 18zM4 12h16"/>',
  zoom:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M7 10h6m-3-3v6"/>',
  height:'<path d="M3 19 9 5l4 8 3-5 5 11H3ZM6 13l4-1 3 2"/>',
  normal:'<circle cx="12" cy="12" r="9.3"/><ellipse cx="12" cy="12" rx="4" ry="9.3" transform="rotate(40 12 12)"/><path d="M5 6c-3 6 13 17 15 11"/>',
  layers:'<path d="m12 2 10 5.5L12 13 2 7.5 12 2Zm-10 10L12 17.5 22 12m-20 4.5L12 22l10-5.5"/>',
  depth:'<path d="m12 3 10 5-10 5L2 8l10-5Zm-10 10 10 5 10-5M2 17l10 5 10-5"/>',
  compare:'<path d="M12 2v20M8 5H4q-1 0-1 1v12q0 1 1 1h4m8 0h4q1 0 1-1V6q0-1-1-1h-4"/>',
  handle:'<path d="m9 7-5 5 5 5m6-10 5 5-5 5"/>',
  rotate:'<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M5 10h14M12 2v8"/><path fill="currentColor" d="M5 10a7 7 0 0 1 7-8v8z"/>',
  scroll:'<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M12 6v4" stroke-width="2.6"/>',
  hand:'<path d="M7 13V6a1.6 1.6 0 1 1 3.2 0v5-7.5a1.65 1.65 0 0 1 3.3 0V11 5a1.65 1.65 0 1 1 3.3 0v7-4a1.6 1.6 0 0 1 3.2 0v7c0 4-2.4 7-6.8 7-3.4 0-5.3-1.6-7-4L3 13.5C1.6 11.5 4 10 5.7 12L7 13Z"/>'
}
function icon(key){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+icons[key]+'</svg>'}
$$('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)))
const workspace=$('#workspace'),body=document.body,panel=$('#panel')
const narrow=matchMedia('(max-width:900px),(max-height:615px)')
let canvas=$('#view'),draw,gl,softwareGPU=false,assets
const rad=Math.PI/180,limit=(v,a,b)=>Math.min(b,Math.max(a,v))
const defaultPose=()=>({yaw:25,pitch:10,dist:2580,x:64,y:473,z:0})
const poses=[defaultPose(),{yaw:0,pitch:2,dist:2760,x:0,y:499,z:0},
  {yaw:65,pitch:9,dist:2070,x:228,y:438,z:0},
  {yaw:34,pitch:10,dist:998,x:-328,y:560,z:27},
  {yaw:-27,pitch:12,dist:727,x:-389,y:137,z:28},
  {yaw:44,pitch:9,dist:200,x:-193,y:558,z:46},
  {yaw:34,pitch:14,dist:225,x:35,y:550,z:37}]
let pose=defaultPose(),preset=0,mode=0,layer=0,compare=false,fraction=.5,frame,timeout,moving=false
const phases=['底色','法线受光','环境遮蔽','表面置换','自阴影','完整材质','几何参考']
const keys=['A','B','C','D','E','F','GT']
let studio=0
let stage=5,refStage=2,white=false,sw=false,capSize=4096
$('#rows').innerHTML=phases.map((title,i)=>'<div class="matrix"><div><b>'+keys[i]+'</b>'+title+'</div>'+['左侧','主视图'].map((side,col)=>'<button data-col="'+col+'" data-stage="'+i+'" aria-label="'+side+' · '+title+'" title="'+side+' · '+title+'"><i></i></button>').join('')+'</div>').join('')
const controls=['amp','steps','light','moisture'].map(v=>$('#'+v))
function apply(){
  $$('[data-studio]').forEach(el=>el.setAttribute('aria-pressed',+el.dataset.studio===studio))
  for(const input of controls){
    const value=+input.value
    $('output[for="'+input.id+'"]').value=input.id==='amp'?value.toFixed(1)+' cm':value+(input.id==='light'?'°':input.id==='moisture'?'%':'')
    input.style.setProperty('--stop',100*(value-input.min)/(input.max-input.min)+'%')
    if(['steps','amp'].includes(input.id))input.disabled=!$('#disp').checked
  }
  $$('[data-mode]').forEach(el=>el.setAttribute('aria-pressed',+el.dataset.mode===mode&&!(mode===0&&white)))
  $$('[data-layer]').forEach(el=>el.setAttribute('aria-pressed',+el.dataset.layer===layer))
  $$('#presets button').forEach((el,i)=>el.classList.toggle('current',i===preset))
  $('#cam>span').textContent=$$('#presets button')[preset].textContent
  $('#all').hidden=!layer
  $('#wipe>span:first-child').textContent=keys[refStage]+' · '+phases[refStage]
  $('#wipe>span:nth-child(2)').textContent=keys[stage]+' · '+phases[stage]
  $('#clay').setAttribute('aria-pressed',white&&mode===0)
  $('#residual').hidden=mode!==6
  $('#lab>span').textContent=mode===6?'深度误差':mode===4?'粗糙度':mode===5?'湿润遮罩':compare?keys[refStage]+' / '+keys[stage]:stage===5?'对照实验':keys[stage]+' · '+phases[stage]
  $$('[data-col]').forEach(b=>b.setAttribute('aria-pressed',(+b.dataset.col===0?compare&&+b.dataset.stage===refStage:+b.dataset.stage===stage)))
  $('#compare').setAttribute('aria-pressed',compare)
  $('#wipe').hidden=!compare
  $('#wipe').style.left=fraction*100+'%'
}
function request(fast=false){
  if(!draw)return
  clearTimeout(timeout)
  moving=fast&&!$('#lock').checked
  if(moving)timeout=setTimeout(()=>request(),155)
  if(!frame)frame=requestAnimationFrame(render)
}
function update(fast){apply();request(fast)}
function camera(){
  const w=workspace.clientWidth,h=innerHeight
  const {yaw,pitch,dist,x,y,z}=pose
  const a=yaw*rad,b=pitch*rad,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b)
  const forward=[-sa*cb,-sb,-ca*cb],right=[ca,0,-sa],up=[-sa*sb,cb,-ca*sb]
  const eye=[x-forward[0]*dist,y-forward[1]*dist,z-forward[2]*dist]
  const focal=2560*(.64+.36*limit((dist-185)/555,0,1))*Math.min(w*(w<680?.93:.852)/1536,h*(h<540?.618:.674)/1040)
  return {eye,right,up,forward,dist,focal,cx:w*(w<680?.498:.509),cy:h*(h<500?.487:.484)}
}
// Keep just the latest pose while a slow GPU is still drawing the last one.
let submitted=null
function render(){
  frame=null
  if(!draw)return
  if(gl&&submitted){
    const status=gl.clientWaitSync(submitted,0,0)
    if(status===gl.TIMEOUT_EXPIRED){frame=requestAnimationFrame(render);return}
    gl.deleteSync(submitted)
    submitted=null
  }
  const slow=softwareGPU||$('#meter').dataset.slow==='yes'
  const maxPixels=$('#lock').checked?(slow?1550000:4600000):slow?(moving?202000:pose.dist<680||compare||mode===6?1100000:1550000):(moving?1550000:4600000)
  const factor=Math.min(Math.sqrt(maxPixels/(innerWidth*innerHeight)),moving?1:Math.max(1.5,devicePixelRatio),capSize/innerWidth,capSize/innerHeight)
  const w=Math.max(1,Math.round(innerWidth*factor)),h=Math.max(1,Math.round(innerHeight*factor))
  if(canvas.width!==w)canvas.width=w
  if(canvas.height!==h)canvas.height=h
  const a=+$('#light').value*rad
  const view=camera()
  const lightZ=[.5069,.382,.665][studio]
  const lateral=Math.sqrt(1-lightZ*lightZ)
  const s={...view,studio,stage,refStage,white,moisture:+$('#moisture').value/100,mode,layer,moving,amp:+$('#amp').value*12.5,steps:+$('#steps').value,enabled:$('#disp').checked,shadow:$('#shadow').checked,sun:[Math.cos(a)*lateral,Math.sin(a)*lateral,lightZ],split:compare?workspace.clientWidth*fraction*factor:-1}
  s.cx*=factor;s.cy*=factor;s.focal*=factor
  try {
    draw(s)
    if(gl&&slow){submitted=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush()}
  }
  catch(e){
    if(sw)throw e
    console.warn(e);fallback();apply();request();return
  }
  $('#loading').hidden=true
}
function choose(i){
  preset=i;pose={...poses[i]};limitPose()
  menu(false)
  update()
}
function closeSplit(){compare=false}
function menu(open){
  $('#presets').hidden=!open;$('#cam').setAttribute('aria-expanded',open)
}
function togglePanel(show){
  body.classList.toggle('clean',!show)
  $('#openPanel').setAttribute('aria-expanded',show)
  if(!narrow.matches)request()
}
function activate(modeID){
  mode=modeID
  if(mode!==0)layer=0
  if(mode===6){stage=5;refStage=6;compare=false;$('#disp').checked=true}
  if(mode===0)white=false
  analysis(false)
  update()
}
function isolate(){
  menu(false);analysis(false)
  const hidden=body.classList.toggle('isolated')
  const b=$('#isolate')
  b.title=(hidden?'恢复界面':'隐藏界面')+' · H'
  b.setAttribute('aria-label',hidden?'恢复界面':'隐藏界面')
  if(hidden)b.blur()
}
$('#isolate').onclick=isolate
$('#lock').onchange=()=>update()
$$('[data-studio]').forEach(el=>el.onclick=()=>{
  studio=+el.dataset.studio
  $('#light').value=[135,47,121][studio]
  $('#moisture').value=[48,96,0][studio]
  update()
})
function reset(){
  studio=0;$('#lock').checked=false
  if(body.classList.contains('isolated'))isolate()
  $('#disp').checked=$('#shadow').checked=true
  controls.forEach(el=>el.value=el.defaultValue)
  stage=5;refStage=2;white=false;analysis(false);mode=layer=0;compare=false;fraction=.5
  choose(0)
}
function comparison(){
  compare=!compare
  if(compare){
    $('#disp').checked=true
    if(+$('#amp').value===0)$('#amp').value='5.6'
    if(mode===1||mode===2||mode===6)mode=0
    if(refStage===stage)refStage=stage===2?3:2
    limitPose()
    layer=0
  }
  update()
}
function analysis(show){
  $('#analysis').hidden=!show;$('#lab').setAttribute('aria-expanded',show)
  if(show){menu(false);if(narrow.matches)togglePanel(false)}
}
function clay(){white=mode===0?!white:true;layer=mode=0;if(stage===0)stage=5;update()}
function reverse(){const el=$('#light');let v=(540-Number(el.value))%360;el.value=(v===Number(el.value)?(v+180)%360:v);update()}
function selectPhase(i,left){
  if(left){refStage=i;compare=true;if(stage===i)stage=i===5?2:5}
  else {stage=i;if(compare&&refStage===i)closeSplit()}
  $('#disp').checked=stage>=3||compare&&refStage>=3
  if(stage>=4||compare&&refStage>=4)$('#shadow').checked=true
  mode=0;layer=0
  if(i===0)white=false
  update()
}
$('#lab').onclick=()=>analysis($('#analysis').hidden)
$('#closeLab').onclick=()=>analysis(false)
$('#clay').onclick=clay
$('#reverse').onclick=e=>{e.preventDefault();reverse()}
$$('[data-col]').forEach(b=>b.onclick=()=>selectPhase(+b.dataset.stage,b.dataset.col==='0'))
$$('[data-pair]').forEach(b=>b.onclick=()=>{
  refStage=+b.dataset.pair[0];stage=+b.dataset.pair[1]
  mode=layer=0;compare=true;fraction=.5
  $('#disp').checked=$('#shadow').checked=true
  if(+$('#amp').value===0)$('#amp').value='5.6'
  limitPose();analysis(false);update()
})
function popup(){menu(false);analysis(false);$('#explain').showModal()}
$('#info').onclick=popup
$('#exit').onclick=()=>$('#explain').close()
$('#explain').onclick=e=>{if(e.target===e.currentTarget){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close()}}
$('#openPanel').onclick=()=>togglePanel(body.classList.contains('clean'))
$('#closePanel').onclick=()=>togglePanel(false)
$('#reset').onclick=reset
$('#cam').onclick=()=>menu($('#presets').hidden)
$('#compare').onclick=comparison
$('#all').onclick=()=>{layer=0;update()}
$$('[data-layer]').forEach(el=>el.onclick=()=>{
  const i=+el.dataset.layer;layer=layer===i?0:i;mode=0;white=false;stage=5;update()
})
$$('[data-mode]').forEach(el=>el.onclick=()=>activate(+el.dataset.mode))
$$('[data-id]').forEach(el=>el.onclick=()=>choose(+el.dataset.id))
controls.forEach(input=>{
  input.oninput=()=>{if(input.id==='amp')limitPose();update(true)}
  input.onchange=()=>update()
})
$('#disp').onchange=()=>{if(!$('#disp').checked){closeSplit();stage=2;if(mode===6)mode=0}else if(stage<3)stage=5;update()}
$('#shadow').onchange=()=>{if($('#shadow').checked&&stage<4&&$('#disp').checked)stage=4;update()}
narrow.onchange=()=>togglePanel(!narrow.matches)
togglePanel(!narrow.matches)
document.addEventListener('pointerdown',e=>{
  if(!$('#camera').contains(e.target))menu(false)
  if(!$('#experiment').contains(e.target))analysis(false)
  if(narrow.matches&&!panel.contains(e.target)&&!$('#openPanel').contains(e.target)&&!$('#explain').open)togglePanel(false)
})
window.addEventListener('resize',()=>request(true))
function fullUI(){
  const active=!!document.fullscreenElement||body.classList.contains('focus')
  const button=$('#full')
  button.innerHTML=icon(active?'exit':'fullscreen')
  button.title=active?'退出全屏':'进入全屏'
  button.setAttribute('aria-label',button.title)
}
document.onfullscreenchange=fullUI
$('#full').onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else if(document.fullscreenEnabled)await document.documentElement.requestFullscreen()
    else throw 0
  }catch{
    body.classList.toggle('focus')
    togglePanel(!body.classList.contains('focus')&&!narrow.matches)
    fullUI()
  }
}
function constrain(){
  limitPose()
  if(preset){preset=0;apply()}
  request(true)
}
function limitPose(){
  pose.yaw=limit(pose.yaw,-75,75)
  pose.x=limit(pose.x,-727,727);pose.y=limit(pose.y,32,985)
  pose.pitch=limit(pose.pitch,-17,52)
  pose.dist=limit(pose.dist,Math.max(185,(+$('#amp').value*12.5+48)/(Math.cos(pose.yaw*rad)*Math.cos(pose.pitch*rad))),4300)
  pose.pitch=Math.max(pose.pitch,-Math.asin(limit((pose.y-9)/pose.dist,0,.99))/rad)
}
function orbit(dx,dy){
  pose.yaw-=dx*.31;pose.pitch+=dy*.23
  constrain()
}
function pan(dx,dy){
  const {focal,dist}=camera(),k=dist/focal
  pose.x-=dx*k/Math.max(.42,Math.cos(rad*pose.yaw));pose.y+=dy*k/Math.cos(rad*pose.pitch)
  constrain()
}
function zoom(k,x,y){
  const {cx,cy,focal}=camera()
  const prev=pose.dist
  pose.dist=limit(pose.dist*k,185,4300)
  const dk=Math.max(0,(prev-pose.dist)/focal)
  if(x!==undefined&&dk>0){
    pose.x+=(x-cx)*dk/Math.max(.45,Math.cos(rad*pose.yaw))
    pose.y-=(y-cy)*dk/Math.cos(rad*pose.pitch)
  }
  constrain()
}
function gestures(){
  const ptr=new Map()
  canvas.oncontextmenu=e=>e.preventDefault()
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId)
    ptr.set(e.pointerId,[e.clientX,e.clientY,e.button!==0||e.shiftKey])
  }
  canvas.onpointermove=e=>{
    const prev=ptr.get(e.pointerId)
    if(!prev)return
    const x=e.clientX,y=e.clientY,dx=x-prev[0],dy=y-prev[1]
    ptr.set(e.pointerId,[x,y,prev[2]])
    if(ptr.size>1){
      const [,q]=[...ptr].find(([id])=>id!==e.pointerId)
      const d1=Math.hypot(q[0]-prev[0],q[1]-prev[1]),d2=Math.hypot(q[0]-x,q[1]-y)
      if(d2>2&&d1>2)zoom(d1/d2,(q[0]+x)/2,(q[1]+y)/2)
      pan(dx*.5,dy*.5)
    }else if(prev[2])pan(dx,dy)
    else orbit(dx,dy)
  }
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(ptr.delete(e.pointerId))request()}
  canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(limit(e.deltaY*(e.deltaMode?0.035:.00125),-.32,.32)),e.clientX,e.clientY)}
  canvas.ondblclick=()=>choose(0)
}
const handle=$('#handle')
handle.onpointerdown=e=>handle.setPointerCapture(e.pointerId)
handle.onpointermove=e=>{
  if(handle.hasPointerCapture(e.pointerId)){fraction=limit(e.clientX/workspace.clientWidth,.065,.935);update(!gl)}
}
handle.onpointerup=()=>request()
handle.onkeydown=e=>{if(e.key.startsWith('Arrow')){fraction=limit(fraction+(e.key==='ArrowLeft'?-.025:.025),.065,.935);update();e.stopPropagation()}}
window.addEventListener('keydown',e=>{
  if($('#explain').open||e.altKey||e.ctrlKey||e.metaKey)return
  if(e.target.tagName==='INPUT'&&e.key.startsWith('Arrow'))return
  switch(e.key.toLowerCase()){
    case 'h':isolate();break
    case 'w':clay();break
    case 'l':reverse();break
    case 'escape':if(body.classList.contains('isolated')){isolate();break}analysis(false);menu(false);if(compare){closeSplit();update()}else if(body.classList.contains('focus'))$('#full').click();else if(narrow.matches)togglePanel(false);break
    case 'c':comparison();break
    case 'r':reset();break
    case 'f':$('#full').click();break
    case 'arrowleft':orbit(12,0);break
    case 'arrowright':orbit(-12,0);break
    case 'arrowup':orbit(0,14);break
    case 'arrowdown':orbit(0,-14);break
    case '+':case '=':zoom(.9);break
    case '-':zoom(1.1);break
    case '1':case '2':case '3':case '4':activate(+e.key-1);break
  }
})
async function setup(){
  if(new URLSearchParams(location.search).get('view')==='lip'){
    refStage=2;stage=3;white=compare=true
    choose(5)
  }
  if(self!==top){
    const back=document.createElement('button')
    back.className='stop-demo surface'
    back.textContent='← 结束实验'
    back.title='释放画布，继续阅读'
    back.onclick=()=>location.replace('/labs/ssdm/embed/')
    $('.brand').replaceChildren(back)
  }
  apply()
  const names={mineral:'mineral',wall:'pigment',weather:'weather',strata:'strata',map:'field',ground:'debris',bent:'bent',scree:'scree',detail:'detail'}
  assets=Object.fromEntries(await Promise.all(Object.entries(names).map(async([key,name])=>{
    const img=new Image();img.src='./assets/'+name+'.webp'
    await img.decode()
    return [key,img]
  })))
  try{
    const data=await shaders
    gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,preserveDrawingBuffer:true})
    if(!gl)throw Error('WebGL2 unavailable')
    capSize=Math.min(4096,Math.floor(gl.getParameter(gl.MAX_TEXTURE_SIZE)/1.49))
    const ext=gl.getExtension('WEBGL_debug_renderer_info')
    softwareGPU=!!ext&&/SwiftShader|llvmpipe/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
    draw=webgl(gl,assets,data)
    $('#runtime').textContent='WebGL 2  ·  混合屏幕空间置换  ·  24 位深度缓冲'
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault(); submitted=null;draw=null;$('#loading').hidden=false})
    canvas.addEventListener('webglcontextrestored',()=>{draw=webgl(gl,assets,data);request()})
  }catch(e){console.warn(e);fallback();return}
  gestures();request()
}
function fallback(){
    sw=true;submitted=null;$('#lock').checked=false
    $$('[data-stage="6"],[data-pair="65"],#channels,#damp,#studios,#locking').forEach(el=>el.hidden=true)
    stage=Math.min(5,stage);refStage=Math.min(4,refStage);if(mode>3)mode=0
    $('#meter').textContent='CPU 兼容模式'
    if(gl){const fresh=canvas.cloneNode();canvas.replaceWith(fresh);canvas=fresh}
    softwareGPU=true
    gl=null
    draw=software(canvas,assets)
    $('#pathText').textContent='当前设备使用软件渲染。沿视线穿过有界外壳，查找原始高度场的第一个交点，再用二分法细化。深度视图显示计算得到的交点深度，未执行 WebGL 屏幕采集或硬件深度写入。'
    $('#runtime').textContent='CPU 兼容模式 · 高度场光线步进'
    apply();gestures();request()
}
setup().catch(e=>{
  console.error(e)
  $('#loading').innerHTML='材质未能加载。<button onclick="location.reload()">重新加载</button>'
})
