#!/usr/bin/env node
// Run: node data/check-depth.cjs [--rays 16384] [--adapt 1.9,0.50,96,192]
// --adapt may repeat. Values: span per base step, gain, maximum extra steps, overall limit.
// Independent near-field LOD-0 check, without capture/resolve, motion, quantized depth,
// silhouettes or back wall. Coordinates are texel center indices, top left origin.
// The same stratified XY midplane points are reused at every angle and step count.
'use strict'
const fs=require('node:fs'),{execFileSync}=require('node:child_process')
const assert=require('node:assert/strict')
const assets=__dirname+'/../assets/'
const W=1536,H=1024,A=70,top=A+.05,mm=.8,seed=20261223
const counts=[8,24,48,96], angles=[25,45,70], down=24, rad=Math.PI/180
const rois={joints:[690,375,1120,745],plaster:[315,285,645,620]}
const policies={fixed:null,original:[1.9,.37,96,192],revised:[1.25,.62,144,240]}
let N=16384,extra=0
for(let i=2;i<process.argv.length;i+=2){
  const k=process.argv[i],arg=process.argv[i+1]
  if(k==='--rays'){N=Number(arg);assert(Number.isInteger(N)&&N>0)}
  else if(k==='--adapt'){
    const a=arg.split(',').map(Number)
    assert(a.length===4&&a.every(x=>isFinite(x)&&x>=0)&&Number.isInteger(a[3])&&a[3]>0)
    if(!Object.values(policies).some(b=>String(a)===String(b)))policies['new'+(++extra)]=a
  }else throw Error('Unknown option '+k)
}
function read(name){
  const b=execFileSync('magick',[assets+name,'-depth','8','rgb:-'],{maxBuffer:16*1024*1024})
  assert.equal(b.length,W*H*3)
  return b
}
function channel(data,c){
  const out=new Float64Array(W*H)
  for(let i=0;i<out.length;i++)out[i]=A*data[i*3+c]/255
  return out
}
const img=read('field.webp'),layers=fs.existsSync(assets+'strata.webp')?read('strata.webp'):null
const field=channel(img,0),low=layers&&channel(layers,0),under=layers&&channel(layers,1)
// Coverage uses the same internal scaling as heights, but intersects a
// constant threshold (127.5/255), rather than the descending depth ray.
const cap=layers&&channel(layers,2)
const surfaces=layers?[field,low,under,cap]:[field]
let state=seed
function random(){state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296}
function bilerp(s,i,u,v){
  const a=s[i]+(s[i+1]-s[i])*u,b=s[i+W]+(s[i+W+1]-s[i+W])*u
  return a+(b-a)*v
}
let ox,oy,dx,dy
// t = 0 at the shell entrance, 1 on the nominal wall plane.
function inside(t){
  const x=ox+dx*t,y=oy+dy*t,i=(x|0)+(y|0)*W,u=x-(x|0),v=y-(y|0),z=top*(1-t)
  if(!layers)return z<=bilerp(field,i,u,v)
  return z<=bilerp(low,i,u,v) ||
    (z<=bilerp(field,i,u,v) && z>=bilerp(under,i,u,v) && bilerp(cap,i,u,v)>=A*.5)
}
function march(n,refinements){
  for(let j=0;j<=n;j++){
    let hi=j/n
    if(!inside(hi))continue
    let lo=Math.max(0,(j-1)/n)
    for(let k=0;k<refinements;k++){
      const m=(lo+hi)/2
      if(inside(m))hi=m
      else lo=m
    }
    return hi
  }
  throw Error('Unexpected missing base plane')
}
// Decide once at the START of each original coarse stride. When close
// to or under the top envelope, split this entire stride into quarters.
// The decision is not revisited at intermediate samples. Never use the
// upcoming endpoint to choose the stride. Cache the prior sample's height.
function quarterMarch(n,steps=4){
  let prev=0,prevGap=top-bilerp(field,(ox|0)+(oy|0)*W,ox-(ox|0),oy-(oy|0)),calls=1
  for(let j=0;j<n;j++){
    const divisions=prevGap<3?steps:1
    for(let s=1;s<=divisions;s++){
      let hi=(j+s/divisions)/n
      calls++
      if(inside(hi)){
        let lo=prev
        for(let k=0;k<5;k++){
          const m=(lo+hi)/2
          if(inside(m))hi=m
          else lo=m
        }
        return [hi,calls+5]
      }
      prev=hi
    }
    const x=ox+dx*prev,y=oy+dy*prev
    prevGap=top*(1-prev)-bilerp(field,(x|0)+(y|0)*W,x-(x|0),y-(y|0))
  }
  throw Error('Unexpected missing base plane in subdivided trace')
}
// A bilinear patch restricted to a straight ray is a quadratic polynomial.
// Partition at all texel boundaries, then at roots of every relevant surface.
// This checks the fine march and distinguishes a wrong layer from rounding.
function firstInterval(){
  const cuts=[0,1]
  for(let x=Math.floor(ox);x>ox+dx;x--)cuts.push((x-ox)/dx)
  for(let y=Math.floor(oy)+1;y<oy+dy;y++)cuts.push((y-oy)/dy)
  cuts.sort((a,b)=>a-b)
  let first=-1
  for(let j=1;j<cuts.length;j++){
    const t=cuts[j-1],dt=cuts[j]-t
    if(dt<1e-14)continue
    const ix=Math.floor(ox+dx*(t+dt/2)),iy=Math.floor(oy+dy*(t+dt/2)),i=ix+iy*W
    const u=ox+dx*t-ix,v=oy+dy*t-iy
    const roots=[0,dt]
    for(const s of surfaces){
      const fx=s[i+1]-s[i],fy=s[i+W]-s[i],fxy=s[i+W+1]+s[i]-s[i+W]-s[i+1]
      const a=fxy*dx*dy,b=(s===cap?0:top)+fx*dx+fy*dy+fxy*(dx*v+dy*u)
      const c=bilerp(s,i,u,v)-(s===cap?A*.5:top*(1-t))
      if(Math.abs(fxy)<1e-11){
        const r=-c/b
        if(r>0&&r<dt)roots.push(r)
      }else{
        const d=b*b-4*a*c
        if(d<=0)continue
        const q=-.5*(b+(b>=0?1:-1)*Math.sqrt(d)),r=q/a,r2=c/q
        if(r>0&&r<dt)roots.push(r)
        if(r2>0&&r2<dt)roots.push(r2)
      }
    }
    if(roots.length>2)roots.sort((a,b)=>a-b)
    for(let k=1;k<roots.length;k++){
      if(roots[k]-roots[k-1]<1e-13)continue
      const occupied=inside(t+(roots[k-1]+roots[k])/2)
      if(occupied&&first<0)first=t+roots[k-1]
      if(!occupied&&first>=0)return [first,t+roots[k-1]]
    }
  }
  if(first<0){assert(inside(1));first=1}
  return [first,1]
}
function adjusted(n,span,p){
  if(!p)return n
  const [pitch,gain,cap,total]=p
  return Math.min(total,n+Math.floor(Math.min(cap,Math.max(0,(span-n*pitch)*gain))))
}
const round=x=>+x.toFixed(4)
const results=[]
let denseDiff=0,denseMiss=0,denseMax=0,all=0,maxSteps=0,unresolved=0,finalError=0
for(const [region,[x0,y0,x1,y1]] of Object.entries(rois)){
  // Avoid any mixed coverage in the expanded footprint, including the four bilinear taps.
  for(let y=y0-45;y<=y1+45;y++)for(let x=x0-93;x<=x1+93;x++)
    assert(img[3*(x+y*W)+2]>=129,'ROI overlaps the silhouette: revise bounds')
  const nx=Math.ceil(Math.sqrt(N)),ny=Math.ceil(N/nx)
  const pts=Array.from({length:N},(_,i)=>[x0+(x1-x0)*(i%nx+random())/nx,y0+(y1-y0)*(Math.floor(i/nx)+random())/ny])
  for(const angle of angles){
    const span=top*Math.tan(angle*rad),lengthMM=top*mm/Math.cos(angle*rad)
    dx=-span*Math.cos(down*rad);dy=span*Math.sin(down*rad)
    const actual=Object.fromEntries(Object.entries(policies).map(([k,p])=>[k,counts.map(n=>adjusted(n,span,p))]))
    const bins=[...new Set(Object.values(actual).flat())].map(n=>({n,errors:[],miss:0}))
    const quarters=actual.revised.map(n=>({n,errors:[],miss:0,calls:0}))
    const adaptive=actual.revised.map(n=>({n,errors:[],miss:0,calls:0}))
    const pieces=span>1.6*top?8:4
    let multi=0
    for(const [x,y] of pts){
      ox=x-dx/2;oy=y-dy/2
      const [front,exit]=firstInterval()
      const t2048=march(2048,16),t4096=march(4096,16)
      if(Math.abs(t2048-t4096)*lengthMM>.001)denseDiff++
      if(t4096>exit+1e-10)denseMiss++
      denseMax=Math.max(denseMax,Math.abs(t4096-front)*lengthMM)
      // A 4096-step sweep can still skip a thin sliver. Double only ambiguous
      // rays until a dense sweep agrees with the analytic reference to 0.01 um.
      let fine=t4096,k=4096
      while(Math.abs(fine-front)*lengthMM>1e-5 && k<33554432){k*=2;fine=march(k,16)}
      if(Math.abs(fine-front)*lengthMM>1e-5)unresolved++
      maxSteps=Math.max(maxSteps,k)
      finalError=Math.max(finalError,Math.abs(fine-front)*lengthMM)
      if(exit<1)multi++
      all++
      for(const b of bins){
        const t=march(b.n,5)
        assert(t>=front-1e-9)
        b.errors.push((t-front)*lengthMM)
        if(t>exit+1e-10)b.miss++
      }
      for(const choice of [quarters,adaptive])for(const b of choice){
        const [t,calls]=quarterMarch(b.n,choice===quarters?4:pieces)
        assert(t>=front-1e-9)
        b.calls+=calls
        b.errors.push((t-front)*lengthMM)
        if(t>exit+1e-10)b.miss++
      }
    }
    const stats={}
    function summarize(b){
      const a=b.errors.sort((a,b)=>a-b)
      return [b.n,round(a.reduce((x,y)=>x+y,0)/N),round(a[Math.ceil(N*.95)-1]),round(b.miss*100/N)]
    }
    for(const b of bins)stats[b.n]=summarize(b)
    const row={region,angle,multiPct:round(multi*100/N)}
    for(const k in actual)row[k]=actual[k].map(n=>stats[n])
    row.revisedQuarter=quarters.map(summarize)
    row.quarterMeanSamples=quarters.map(b=>round(b.calls/N))
    row.adaptive=adaptive.map(summarize)
    row.adaptiveMeanSamples=adaptive.map(b=>round(b.calls/N))
    results.push(row)
  }
}
console.log(JSON.stringify({model:'orthographic LOD0, field-space, no capture/side/depth quantization',strata:!!layers,
  solid:layers?'z<=low || (z<=field && z>=under && cap>=0.5)':'z<=field',
  adaptive:'four substeps near contact, eight for tan(angle)>1.6',
  revisedQuarter:'revised stride split into four if previous coarse z-field<3 texels; stepsUsed is coarse grid size; quarterMeanSamples includes start and 5 bisections',
  seed,perGroup:N,rois,anglesFromNormal:angles,azimuthDownFromLeft:down,heightMM:A*mm,steps:counts,bisection:5,
  policies,reference:{type:'piecewise analytic bilinear first interval',rays:all,diff2048vs4096Over1um:denseDiff,miss4096:denseMiss,max4096ErrorMM:+denseMax.toPrecision(5),maxRefinementSteps:maxSteps,unresolved,maxFinalErrorMM:+finalError.toPrecision(5)},
  miss:'hit beyond exit of first connected solid interval',columns:['stepsUsed','meanAbsRayMM','p95AbsRayMM','missPct'],results}))
