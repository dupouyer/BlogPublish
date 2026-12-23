// Record a slightly wider camera view of the unshifted receiver plane.
void main(){
  vec3 rd=ray((uv-.5)*scope+.5);
  float t=-eye.z/min(-.00001,rd.z);
  vec2 tc=wc(eye.xy+rd.xy*t);
  frag=rd.z>=0.||outside(tc)?vec4(0.):receiver(tc);
}
