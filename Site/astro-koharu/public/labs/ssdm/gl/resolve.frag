precision highp float;
precision highp sampler2D;
in vec2 uv;
out vec4 frag;
uniform sampler2D beauty,zbuffer,flatBeauty,flatDepth;
uniform int mode;
uniform float dist, split;
float linearDepth(float value){return 6./(1.-value*(1.-6./18000.));}
float cameraDepth(vec3 rgb){
  return dot(floor(rgb*255.+.5),vec3(65536.,256.,1.))*(18000./16777215.);
}
void main(){
  vec4 full=texture(beauty,uv);
  vec4 baseline=texture(flatBeauty,uv);
  if(mode==6){
    if(full.a<.5&&baseline.a<.5){frag=vec4(.049,.055,.066,1.);return;}
    float a=cameraDepth(full.rgb);
    float b=cameraDepth(baseline.rgb);
    float mm=abs(a-b)*.8;
    vec3 heat=mix(vec3(.086,.146,.176),vec3(.163,.715,.719),smoothstep(.01,.12,mm));
    heat=mix(heat,vec3(1.,.695,.19),smoothstep(.12,.5,mm));
    heat=mix(heat,vec3(1.,.217,.12),smoothstep(.5,2.,mm));
    if((full.a<.5)!=(baseline.a<.5))heat=vec3(1.,.14,.66);
    frag=vec4(heat,1.);return;
  }
  bool ref=gl_FragCoord.x<split;
  vec4 p=ref?baseline:full;
  if(mode==3&&p.a>.49){
    float z=ref?texture(flatDepth,uv).r:texture(zbuffer,uv).r;
    p.rgb=vec3(clamp(.55+(dist-linearDepth(z))/clamp(dist*.55,180.,1580.),.015,.998));
  }
  frag=vec4(p.rgb,1.);
}
