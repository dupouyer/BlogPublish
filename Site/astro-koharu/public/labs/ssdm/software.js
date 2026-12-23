// Canvas fallback for machines without WebGL2. Rays use wall texels as the
// world unit and camera-forward depth as t. Texture v points down.
export function software(canvas, {wall,map,ground,bent,scree,detail}) {
  const ctx = canvas.getContext('2d',{alpha:false})
  const buffer = document.createElement('canvas')
  const g = buffer.getContext('2d',{alpha:false,willReadFrequently:true})
  const W=1536, H=1024
  buffer.width=W; buffer.height=H
  function read(image) {
    g.drawImage(image,0,0,W,H)
    return g.getImageData(0,0,W,H).data
  }
  const rgb=read(wall), fields=read(map), floor=read(ground)
  const normals=bent&&read(bent), gravel=scree&&read(scree)
  const D=1254
  let atlas
  if (detail) {
    buffer.height=buffer.width=D
    g.drawImage(detail,0,0,D,D)
    atlas=g.getImageData(0,0,D,D).data
  }
  const heights=new Uint8Array(W*H), edge=new Int8Array(W*H)
  for (let i=0; i<heights.length; i++) {
    heights[i]=fields[4*i]; edge[i]=fields[4*i+2]-128
  }
  const frac=x=>x-(x|0)
  const sat=x=>Math.max(0,Math.min(1,x))
  function sample(tex,i,u,v) {
    let a=tex[i]+(tex[i+1]-tex[i])*u
    return a+(tex[i+W]+(tex[i+W+1]-tex[i+W])*u-a)*v
  }
  function pixel(tex,i,u,v,width=W) {
    let a=tex[i]+(tex[i+4]-tex[i])*u
    return a+(tex[i+4*width]+(tex[i+4*width+4]-tex[i+4*width])*u-a)*v
  }
  // Triplanar detail. Mirror each material inside its own gutter and rotate
  // the grain relative to the brick courses. The two partial derivatives of
  // a bilinear sample give a small, view-independent perturbation.
  const mu=[0,75,130,196,94]
  let mr,mg,mb,gx,gy,gz,total
  function project(a,b,id,weight,axis) {
    if(weight<.028)return
    total+=weight
    const m=id===4?93:id===2?185:172
    const U=(.93*a-.367*b)/m, V=(.367*a+.93*b)/m
    const x=U-2*Math.floor(.5*U)-1,y=V-2*Math.floor(.5*V)-1
    const tx=((id-1)&1)*627+26+574*Math.abs(x),ty=((id-1)>>1)*627+26+574*Math.abs(y)
    const j=4*((tx|0)+(ty|0)*D),u=frac(tx),v=frac(ty)
    mr+=weight*pixel(atlas,j,u,v,D)
    mg+=weight*pixel(atlas,j+1,u,v,D)
    mb+=weight*pixel(atlas,j+2,u,v,D)
    const p=atlas[j+1], q=atlas[j+5],r=atlas[j+1+D*4],s=atlas[j+5+D*4]
    const du=weight*((q-p)*(1-v)+(s-r)*v)*Math.sign(x)
    const dv=weight*((r-p)*(1-u)+(s-q)*u)*Math.sign(y)
    const A=.93*du+.367*dv,B=.93*dv-.367*du
    if(axis===0){gz+=A;gy+=B}
    else if(axis===1){gx+=A;gz+=B}
    else {gx+=A;gy+=B}
  }
  const shoulder=x=>x<189?x:189+(x-189)/(1+(x-189)*.0131)
  let frame
  return function draw(s) {
    const {eye,right,up,forward,mode,moving,layer,sun}=s
    const k=Math.min(1,Math.sqrt((moving?165000:1650000)/(canvas.width*canvas.height)))
    const w=Math.round(canvas.width*k)||1,h=Math.round(canvas.height*k)||1
    if (!frame || buffer.width!==w || buffer.height!==h) {
      buffer.width=w; buffer.height=h
      frame=g.createImageData(w,h)
    }
    const out=frame.data, amp=s.amp, scale=amp/255
    const fx=1/(s.focal*k), cx=s.cx*k, cy=s.cy*k, split=s.split*k
    const [lx,ly,lz]=sun, ox=eye[0]+768,oy=1014-eye[1],oz=eye[2]
    const focus=s.dist||Math.sqrt(eye[0]*eye[0]+(eye[1]-495)**2+oz*oz)
    const steps=Math.max(6,Math.min(moving?14:128,s.steps||42))
    const enabled=s.enabled&&amp>0, shadows=s.shadow&&mode===0
    const ref=s.refStage??2, main=s.stage??5, white=!!s.white
    const offsets=[]
    for(let t=3;t<145;t*=1.54) offsets.push([Math.round(lx*t)-Math.round(ly*t)*W,lz*t+1,t])
    let p=0
    for(let y=0; y<h; y++){
      const v=(cy-y-.5)*fx
      let dx=forward[0]+up[0]*v+right[0]*(.5-cx)*fx
      let dy=-forward[1]-up[1]*v-right[1]*(.5-cx)*fx
      let dz=forward[2]+up[2]*v+right[2]*(.5-cx)*fx
      for(let x=0; x<w; x++,p+=4,dx+=right[0]*fx,dy-=right[1]*fx,dz+=right[2]*fx) {
        const stage=x+.5<split ? ref : main
        const A=enabled&&stage>=3 ? amp:0
        const ax=(1-ox)/(dx||1e-12), bx=(1534-ox)/(dx||1e-12)
        const ay=(1-oy)/(dy||1e-12), by=(1014-oy)/(dy||1e-12)
        const az=(A-oz)/(dz||1e-12), bz=(-124-oz)/(dz||1e-12)
        let t=Math.max(.01,Math.min(ax,bx),Math.min(ay,by),Math.min(az,bz))
        const end=Math.min(Math.max(ax,bx),Math.max(ay,by),Math.max(az,bz))
        let hit=false
        if (t<=end) {
          const travel=1/Math.sqrt(dx*dx+dy*dy+1e-8)
          const step=Math.max(.2,Math.min((A+.01)/(steps*Math.abs(dz)+1e-6),travel*(moving?5:focus<500 ? .85 : 2.8)))
          const ht=A/255
          let prev=t
          for(let j=0;j<280&&t<=end;j++) {
            const X=ox+t*dx, Y=oy+t*dy, Z=oz+t*dz, i=(X|0)+(Y|0)*W
            if(edge[i]>=-2&&(edge[i]>2||sample(edge,i,frac(X),frac(Y))>=0)&&
              (Z<=1e-6 || sample(heights,i,frac(X),frac(Y))*ht>=Z)){
              hit=true
              for(let n=0;n<(moving?2:focus<500?7:5);n++) {
                const m=(prev+t)*.5, a=ox+m*dx,b=oy+m*dy,c=(a|0)+(b|0)*W
                if((edge[c]>2||sample(edge,c,frac(a),frac(b))>=0) && sample(heights,c,frac(a),frac(b))*ht>=oz+m*dz-1e-6) t=m
                else prev=m
              }
              break
            }
            prev=t
            t+=edge[i]<-2 ? Math.max(.7,-edge[i]*.59)*travel : step
          }
        }
        if(hit) {
          const X=ox+t*dx,Y=oy+t*dy,Z=oz+t*dz,i=(X|0)+(Y|0)*W
          let u=frac(X),v=frac(Y),ii=i
          const raw=sample(heights,i,u,v)
          const side=Z<raw*A/255-1.5&&edge[i]<4
          let nx,ny,nz,ao=1,shadow=0
          if(side) {
            // Project material from the interior of a course onto the break.
            nx=edge[i-4]-edge[i+4]; ny=edge[i+4*W]-edge[i-4*W]; nz=.45
            const top=sat((Math.abs(ny)-Math.abs(nx))*.16+.45)
            const a=(Y<155?427:636)+Math.abs(Z)*.82+top*(X%34)
            const b=Math.min(1014,Math.max(24,Y+(1-top)*Math.sin(.085*Z)+top*(.33*Math.abs(Z)+2)))
            ii=(a|0)+W*(b|0); u=frac(a); v=frac(b)
            ao=stage>=2 ? .82+.12*sat((Z+124)/144) : 1
          } else {
            if(normals) {
              nx=pixel(normals,i*4,u,v)/127.5-1
              ny=pixel(normals,i*4+1,u,v)/127.5-1
              nz=Math.sqrt(Math.max(.018,1-nx*nx-ny*ny))
              if(stage>=2)ao=.28+.72*Math.max(.145,pixel(normals,i*4+2,u,v)/255)
            } else {
              nx=(heights[i-1]-heights[i+1])*.27*scale+(heights[i-3]-heights[i+3])*.067*scale
              ny=(heights[i+W]-heights[i-W])*.27*scale+(heights[i+3*W]-heights[i-3*W])*.067*scale
              nz=1
            }
            if(stage>=4 && shadows && A>0 && X>3 && X<1532 && Y>3 && Y<1010){
              for(let n=0;n<offsets.length;n+=moving?2:1) {
                const o=offsets[n], j=i+o[0]
                if(o[1]>A-Z) break
                if(edge[j]>=0) {
                  const h=moving?heights[j]:sample(heights,j,u,v)
                  shadow=Math.max(shadow,sat(((h-raw)*scale-o[1])/(o[2]*.29+1)))
                  if(shadow>=1)break
                }
              }
            }
          }
          const inv=1/Math.sqrt(nx*nx+ny*ny+nz*nz)
          nx*=inv;ny*=inv;nz*=inv
          const id=(fields[ii*4+1]>>6)+1
          const fine=sat((1.45-t*fx)*.94)
          const micro=stage>=5&&atlas&&!moving&&fine>0&&(mode===0||mode===2)
          let grain=0
          if(micro){
            total=mr=mg=mb=gx=gy=gz=0
            const z=side?Z:raw*scale
            project(z,1014-Y,id,nx*nx,0)
            project(X-768,z,id,ny*ny,1)
            project(X-768,1014-Y,id,nz*nz,2)
            mr/=total;mg/=total;mb/=total
            grain=Math.max(-.32,Math.min(.32,(mg-mu[id])*(id===3?1.7:1)/255))
            const strength=(.0054+.0027*(1-nz))*fine
            nx-=gx*strength;ny-=gy*strength;nz-=gz*strength
            const norm=1/Math.sqrt(nx*nx+ny*ny+nz*nz+.00001)
            nx*=norm; ny*=norm; nz*=norm
          }
          let r,gc,b
          if(mode===1) r=gc=b=side?15:raw
          else if(mode===2) {r=(nx+1)*127.5;gc=(ny+1)*127.5;b=(nz+1)*127.5}
          else if(mode===3) r=gc=b=140+(focus-t)*.2056
          else {
            r=white?192:pixel(rgb,ii*4,u,v)
            gc=white?192:pixel(rgb,ii*4+1,u,v)
            b=white?192:pixel(rgb,ii*4+2,u,v)
            if(micro&&!white) {
              const blend=fine*(id===4 ? .62 : side ? .48 : .21*sat((.76-nz)*1.6))
              const contrast=1+grain*fine*(id===4 ? .16 : 1.28)
              r=(r+(mr*(id===4 ? .81:1)-r)*blend)*contrast
              gc=(gc+(mg*(id===4 ? .85:1)-gc)*blend)*contrast
              b=(b+(mb*(id===4 ? .73:1)-b)*blend)*contrast
            }
            if(stage>0) {
              const l=nx*lx+ny*ly+nz*lz
              const diffuse=.68*sat(l)+.32*sat((l+.38)/1.38)
              if(stage>=2)ao*=.72+.28*sat((1014-Y)/72)
              const direct=1.39*diffuse*(1-.89*shadow)*(.62+.38*ao)
              const sky=ny*.5+.5
              let rim=0,spec=0
              if(stage>=5){
                const nv=sat((-nx*dx+ny*dy-nz*dz)/Math.sqrt(dx*dx+dy*dy+dz*dz))
                const glancing=(1-nv)**3
                rim=ao*sat(.65*nx+.47*ny-.57*nz)*(.49+.68*glancing)
                spec=(white?1:id===4?5:id===1?2.4:1.6)*(direct+rim)*(1+glancing)
              }
              r=shoulder(r*Math.sqrt((.245+.215*sky)*ao+1.095*direct+.81*rim)+spec)
              gc=shoulder(gc*Math.sqrt((.158+.412*sky)*ao+1.015*direct+.90*rim)+spec)
              b=shoulder(b*Math.sqrt((.132+.598*sky)*ao+.90*direct+1.05*rim)+spec)
            }
          }
          if(layer && id!==layer) r=gc=b=(.27*r+.62*gc+.11*b)*.28
          out[p]=r; out[p+1]=gc; out[p+2]=b
        } else {
          const q=(x-cx)/h,f=y/h
          const bg=16+50*Math.max(0,1-1.5*q*q-f*f*1.3)**2
          let r=bg,gc=bg+1,b=bg+4
          if (mode && mode!==0) r=gc=b=13
          else if(dy>0 && eye[1]>0) {
            const ft=eye[1]/dy, xx=eye[0]+ft*dx,zz=oz+ft*dz
            let u=xx/2050+.5,v=zz/1367+.45
            if(u>0&&u<.999&&v>0&&v<.999) {
              let strength=1
              if(gravel&&!moving&&v>.32&&v<.96) {
                const du=dx*22/(2050*dy),dv=dz*22/(1367*dy)
                for(let n=12;n>0;n--) {
                  const a=u-du*n/12,c=v-dv*n/12
                  if(a<0||a>.998||c<0||c>.998)continue
                  const j=4*((a*W|0)+(c*H|0)*W)
                  if(gravel[j]>n*21.25) {
                    let lo=n/12, hi=lo+1/12
                    for(let k=0;k<4;k++){
                      const t=(lo+hi)*.5
                      const i=(u-du*t)*W, j=(v-dv*t)*H
                      if(pixel(gravel,4*((i|0)+(j|0)*W),frac(i),frac(j))>255*t) lo=t
                      else hi=t
                    }
                    u-=du*lo; v-=dv*lo
                    strength=.95+.22*((gravel[j+1]/127.5-1)*lx-(gravel[j+2]/127.5-1)*lz)
                    break
                  }
                }
              }
              u=Math.max(0,Math.min(.998,u)); v=Math.max(0,Math.min(.998,v))
              const a=u*W,c=v*H,i=4*((a|0)+(c|0)*W)
              const fade=sat(Math.min(u,1-u)*10)*sat(Math.min(v,1-v)*3)
              const contact=sat(Math.max(Math.abs(xx)-755,zz-amp*.27,-124-zz)/140)
              const brightness=strength*(.18+.78*contact)*(.72+.28*sat(1-zz*.002))
              r+=(pixel(floor,i,frac(a),frac(c))*brightness-r)*fade
              gc+=(pixel(floor,i+1,frac(a),frac(c))*brightness-gc)*fade
              b+=(pixel(floor,i+2,frac(a),frac(c))*brightness-b)*fade
            }
          }
          out[p]=r;out[p+1]=gc;out[p+2]=b
        }
        out[p+3]=255
      }
    }
    g.putImageData(frame,0,0)
    ctx.drawImage(buffer,0,0,canvas.width,canvas.height)
  }
}
