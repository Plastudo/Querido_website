/* Motor do simulador 3D da sala: gera a divisão, as texturas e a iluminação a partir de um RoomState.
   Extraído do artefacto "Configurador de obra"; os nomes curtos vêm do código compactado de origem. */
import {
  ACESFilmicToneMapping,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Camera,
  CircleGeometry,
  ClampToEdgeWrapping,
  Color,
  CubeCamera,
  CylinderGeometry,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  FloatType,
  FrontSide,
  GLSL3,
  Group,
  HalfFloatType,
  LatheGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  MirroredRepeatWrapping,
  NoColorSpace,
  PMREMGenerator,
  PerspectiveCamera,
  RGBAFormat,
  RawShaderMaterial,
  RepeatWrapping,
  RingGeometry,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SplineCurve,
  Vector2,
  Vector3,
  Vector4,
  WebGLCubeRenderTarget,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

var NOISE_GLSL = `
float h11(float n){return fract(sin(n*127.1)*43758.5453);}
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 h22(vec2 p){return vec2(h21(p),h21(p+17.37));}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
`,
  TEXTURE_FRAG = `
precision highp float;
uniform int uId; uniform vec2 uSize; uniform float uPx; uniform int uOut;
in vec2 vUv; out vec4 o;
${NOISE_GLSL}
struct M{vec3 c;float h;float r;};
// madeira: u ao longo do veio, v atravessado (metros)
vec3 wood(vec2 q,float id,vec3 dark,vec3 mid,vec3 light,out float hh,float contrast){
  vec2 s=q+vec2(h11(id)*37.,h11(id+3.)*19.);
  float c=(h11(id+7.)-.5)*.22;
  float w=fbm(vec2(s.x*1.1,s.y*7.))*.05+fbm(vec2(s.x*.35,s.y*2.))*.05;
  float d=length(vec2((q.y-c)+w, (fract(s.x*.21)-.5)*.10+w*.4));
  float ring=fract(d*(14.+22.*h11(id+2.))+fbm(s*vec2(1.2,9.))*1.6);
  ring=smoothstep(0.,.75,ring)*(1.-smoothstep(.8,1.,ring));
  float fib=vn(vec2(s.x*9.,s.y*520.))*.6+vn(vec2(s.x*26.,s.y*1100.))*.4;
  float pore=smoothstep(.70,.93,vn(vec2(s.x*16.,s.y*640.)));
  float cloud=fbm(s*vec2(1.3,5.));
  float t=.46+(cloud-.5)*.85+(ring-.45)*.26*contrast*smoothstep(.3,.65,vn(s*vec2(.8,14.)))+(fib-.5)*.16;
  vec3 col=mix(dark,mid,smoothstep(0.,.55,t));
  col=mix(col,light,smoothstep(.45,1.,t));
  col*=1.-pore*.17*contrast;
  col*=.88+.24*h11(id+11.);
  col=mix(col,col*vec3(1.05,.98,.9),h11(id+5.));
  hh=-pore*.00010+fib*.00003;
  return col;
}
float bevel(float d,float w){return smoothstep(0.,w,d);}
// réguas ao longo de x
M planks(vec2 p,float L,float w,float gap,vec3 a,vec3 b,vec3 c,float rough,float con){
  float row=floor(p.y/w); float off=h11(row*1.7+2.)*L; float k=floor((p.x+off)/L);
  vec2 q=vec2(mod(p.x+off,L),mod(p.y,w)); float id=row*31.+k*7.3;
  M m; float hh; m.c=wood(vec2(q.x,q.y-w*.5),id,a,b,c,hh,con);
  float e=min(min(q.x,L-q.x),min(q.y,w-q.y));
  float g=bevel(e,gap); m.c*=mix(.34,1.,g); m.h=hh+(g-1.)*.0011; m.r=rough+(1.-g)*.3+(fract(m.c.r*9.)-.5)*.02;
  return m;
}
M herring(vec2 p0){
  const float w=.09; const float n=6.;
  vec2 p=mat2(.70711,.70711,-.70711,.70711)*p0/w; vec2 c=floor(p); float t=mod(c.x-c.y,2.*n);
  vec2 q; float id;
  if(t<n){q=vec2(p.x-(c.x-t),p.y-c.y);id=(c.x-t)*3.1+c.y*17.7;}
  else{float j0=c.y-(2.*n-1.-t);q=vec2(p.y-j0,p.x-c.x);id=c.x*5.3+j0*11.9+91.;}
  float e=min(min(q.x,n-q.x),min(q.y,1.-q.y))*w; vec2 l=q*w;
  M m;float hh; m.c=wood(vec2(l.x,l.y-w*.5),id,vec3(.135,.066,.030),vec3(.30,.163,.078),vec3(.44,.268,.140),hh,1.);
  float g=bevel(e,.0014); m.c*=mix(.38,1.,g); m.h=hh+(g-1.)*.0007; m.r=.36+(1.-g)*.3; return m;
}
float veins(vec2 p,float f,float sharp){
  vec2 q=p*f; q+=vec2(fbm(q*1.1),fbm(q*1.1+9.2))*1.7;
  float v=abs(fbm(q+4.)-.5)*2.; return pow(1.-clamp(v*3.2,0.,1.),sharp);
}
M stone(vec2 p,vec2 T,float grout,float seed,int kind){
  vec2 id=floor(p/T),q=mod(p,T); float r=h21(id+seed); M m;
  vec2 s=p*(r>.5?1.:-1.)+h22(id+seed)*31.;
  float e=min(min(q.x,T.x-q.x),min(q.y,T.y-q.y)); float g=bevel(e-grout*.5,.0012);
  if(kind==0){ // porcelânico calcário
    float cl=fbm(s*2.2),sp=vn(s*260.),fl=smoothstep(.76,.9,vn(s*70.));
    m.c=mix(vec3(.47,.44,.395),vec3(.60,.572,.525),cl*1.25-.12);
    m.c*=.965+.07*sp; m.c=mix(m.c,vec3(.71,.69,.65),fl*.28); m.c*=1.-veins(s,.8,6.)*.10; m.c*=.965+.07*r;
    m.r=.27+.09*cl; m.c=mix(vec3(.30,.285,.26),m.c,g);
  }else{ // mármore em laje
    float cl=fbm(s*1.4);
    m.c=mix(vec3(.70,.69,.665),vec3(.80,.79,.77),cl*1.4-.2);
    float v1=veins(s*vec2(1.,.62),1.0,7.),v2=veins(s*vec2(1.2,.7)+7.,2.4,9.);
    m.c=mix(m.c,vec3(.36,.355,.35),v1*.62); m.c=mix(m.c,vec3(.55,.49,.40),v2*.32);
    m.c*=.98+.04*r; m.r=.20+.06*cl; m.c=mix(vec3(.56,.55,.53),m.c,g);
  }
  m.r=mix(.8,m.r,g); m.h=(g-1.)*.0012; return m;
}
M ashlar(vec2 p){ // pedra natural em fiadas; repete a cada 4,8 x 2,4 m
  const float H=.15; const float L=.48; float row=floor(p.y/H),off=h11(row*1.7+2.)*L,k=floor((p.x+off)/L);
  vec2 q=vec2(mod(p.x+off,L),mod(p.y,H)); float id=row*31.+mod(k,10.)*7.3; vec2 s=q+vec2(h11(id),h11(id+3.))*29.;
  float e=min(min(q.x,L-q.x),min(q.y,H-q.y))+(fbm(s*24.)-.5)*.004,g=bevel(e-.002,.007),a=fbm(s*7.),b=fbm(s*42.);
  M m; m.c=mix(vec3(.46,.40,.32),vec3(.72,.67,.58),clamp(a*.7+h11(id+7.)*.55-.1,0.,1.))*(.84+.3*b);
  m.c=mix(vec3(.33,.30,.26),m.c,g); m.h=(g-1.)*.006+a*.005+b*.0016; m.r=.86; return m;
}
M mat(vec2 p){
  M m;
  if(uId==0){ // betonilha
    float a=fbm(p*1.3),b=fbm(p*7.),c=vn(p*330.),tr=fbm(vec2(p.x*2.+a*2.,p.y*22.));
    m.c=mix(vec3(.235,.23,.22),vec3(.40,.39,.37),a*.75+b*.35)*(.97+.05*c); m.c*=.92+.16*tr;
    float pit=smoothstep(.93,.99,vn(p*60.)); m.c*=1.-pit*.18; m.c*=.92+.16*fbm(p*2.6+5.); m.h=b*.0012+c*.00012-pit*.0006; m.r=.78+.14*b;
  }else if(uId==1) m=stone(p,vec2(.8),.002,3.,0);
  else if(uId==2) m=planks(p,1.22,.18,.0009,vec3(.225,.19,.155),vec3(.385,.335,.275),vec3(.53,.475,.40),.50,.55);
  else if(uId==3) m=planks(p,1.38,.193,.0016,vec3(.265,.168,.092),vec3(.475,.325,.19),vec3(.63,.465,.295),.43,.9);
  else if(uId==4) m=herring(p);
  else if(uId==5) m=stone(p,vec2(.6,1.2),.0018,11.,1);
  else if(uId==6){ float a=vn(p*420.),b=vn(p*190.),c=fbm(p*2.); m.c=vec3(.97+.03*c); m.h=(a*.4+b*.6)*.00016; m.r=.86; } // tinta
  else if(uId==7){ float hh; m.c=wood(vec2(p.x,mod(p.y,.6)-.3),floor(p.y/.6)*3.+2.,vec3(.075,.046,.030),vec3(.155,.096,.062),vec3(.235,.155,.103),hh,1.); m.h=hh; m.r=.42; } // nogueira
  else if(uId==8){ float hh; m.c=wood(vec2(p.x,mod(p.y,.7)-.35),floor(p.y/.7)*5.+1.,vec3(.33,.225,.135),vec3(.50,.365,.23),vec3(.62,.475,.325),hh,.8); m.h=hh; m.r=.46; } // carvalho
  else if(uId==9){ // tecido
    vec2 q=p*330.; q+=vec2(vn(p*40.),vn(p*40.+5.))*1.2; float a=sin(q.x)*sin(q.y),n=vn(p*900.),c=fbm(p*3.),b=vn(p*150.);
    m.c=vec3(.80+.16*a*.5+.16*(n-.5)+.12*(c-.5)+.14*(b-.5)); m.h=a*.00035+b*.0005; m.r=.95;
  }else if(uId==10) m=ashlar(p);
  else m=stone(p,vec2(.6,.4),.003,7.,0);
  return m;
}
void main(){
  vec2 p=vUv*uSize; M m=mat(p);
  if(uOut==0){o=vec4(clamp(m.c,0.,1.),1.);return;}
  float e=uPx; float hx=mat(p+vec2(e,0)).h-m.h,hy=mat(p+vec2(0,e)).h-m.h;
  vec2 g=clamp(vec2(-hx,-hy)/e,-1.,1.); o=vec4(g*.5+.5,m.r,1.);
}`,
  ATLAS_GLSL = `
uniform sampler2D tBox; uniform vec2 uAtlas;
vec2 faceUv(int ax,vec3 q){return ax==0?q.zy:ax==1?q.xz:q.xy;}
vec3 atlasAt(sampler2D t,int b,int f,vec3 p){
  vec3 mn=texelFetch(tBox,ivec2(b,0),0).xyz,mx=texelFetch(tBox,ivec2(b,1),0).xyz;
  vec4 tl=texelFetch(tBox,ivec2(b,3+f),0);
  vec2 uv=clamp(faceUv(f/2,(p-mn)/max(mx-mn,vec3(1e-5))),0.,1.);
  return texture(t,(tl.xy+.5+uv*(tl.zw-1.))/uAtlas).rgb;
}`,
  TRACE_FRAG = `
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D tPos,tPrev; ${ATLAS_GLSL}
uniform int uNB,uFrame; uniform float uAlpha;
uniform vec3 uRoomAlb[6]; uniform vec3 uBandAlb; uniform float uBandH;
uniform vec4 uWin; // z0,y0,z1,y1 na parede oeste
uniform vec4 uDoor; // z0,y0,z1,y1 na parede este
uniform vec3 uDoorAlb;
uniform vec3 uSunDir,uSun,uSky,uHall,uFill;
uniform int uLT,uLN; uniform vec4 uLP[14],uLD[14]; uniform vec3 uLNr[14]; uniform vec3 uLC; uniform vec4 uZ[4]; uniform int uNZ;
out vec4 o;
float hsh(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;return float(v.x&0xffffffu)/16777216.;}
uvec2 PX; int DIM=0;
float rnd(){ // sequência de baixa discrepância com desvio por texel
  float b=hsh(uvec3(PX,uint(DIM))); float a=DIM==0?.7548777:DIM==1?.5698403:DIM==2?.8191725:DIM==3?.6710436:DIM==4?.5497005:DIM==5?.8566749:DIM==6?.7338918:DIM==7?.6287067:DIM==8?.8812715:DIM==9?.6457513:DIM==10?.3166248:.7320508;
  DIM++; return fract(b+a*float(uFrame));}
float opa(int i,float op){return op>=1.?1.:step(hsh(uvec3(PX,uint(uFrame*61+i))),op);}
bool slab(vec3 ro,vec3 inv,vec3 mn,vec3 mx,out float tn,out float tf){
  vec3 a=(mn-ro)*inv,b=(mx-ro)*inv,lo=min(a,b),hi=max(a,b);
  tn=max(max(lo.x,lo.y),lo.z);tf=min(min(hi.x,hi.y),hi.z);return tf>max(tn,0.);}
float vis(vec3 ro,vec3 rd,float tm){
  vec3 inv=1./rd;float tn,tf;
  for(int i=1;i<uNB;i++){vec4 a=texelFetch(tBox,ivec2(i,0),0);if(a.w<=0.)continue;vec3 b=texelFetch(tBox,ivec2(i,1),0).xyz;
    if(slab(ro,inv,a.xyz,b,tn,tf)&&tn<tm&&opa(i,a.w)>.5)return 0.;}
  return 1.;}
bool inR(vec2 q,vec4 r){return q.x>r.x&&q.y>r.y&&q.x<r.z&&q.y<r.w;}
vec3 bounce(vec3 ro,vec3 rd){
  vec3 inv=1./rd;vec3 mn=texelFetch(tBox,ivec2(0,0),0).xyz,mx=texelFetch(tBox,ivec2(0,1),0).xyz;
  vec3 far=max((mn-ro)*inv,(mx-ro)*inv);float t=min(min(far.x,far.y),far.z);int b=0;float tn,tf;
  for(int i=1;i<uNB;i++){vec4 a=texelFetch(tBox,ivec2(i,0),0);if(a.w<=0.)continue;vec3 c=texelFetch(tBox,ivec2(i,1),0).xyz;
    if(slab(ro,inv,a.xyz,c,tn,tf)&&tn<t&&opa(i,a.w)>.5){if(tn<0.)return vec3(0);t=tn;b=i;}}
  vec3 p=ro+rd*t;int f;
  if(b==0){
    if(t==far.x)f=rd.x<0.?0:1;else if(t==far.y)f=rd.y<0.?2:3;else f=rd.z<0.?4:5;
    vec3 alb=uRoomAlb[f]; if(f==3)for(int i=0;i<uNZ;i++)if(inR(p.xz,uZ[i]))return vec3(0);
    if(f==0&&inR(p.zy,uWin))return vec3(0);
    if(f==1&&inR(p.zy,uDoor)){if(uDoorAlb.x<0.)return uHall*3.1416;alb=uDoorAlb;}
    else if((f<2||f>3)&&p.y<uBandH)alb=uBandAlb;
    return alb*atlasAt(tPrev,0,f,p);
  }
  vec3 bn=texelFetch(tBox,ivec2(b,0),0).xyz,bx=texelFetch(tBox,ivec2(b,1),0).xyz;
  vec3 e=min(abs(p-bn),abs(p-bx));
  if(e.x<=e.y&&e.x<=e.z)f=rd.x>0.?0:1;else if(e.y<=e.z)f=rd.y>0.?2:3;else f=rd.z>0.?4:5;
  return texelFetch(tBox,ivec2(b,2),0).rgb*atlasAt(tPrev,b,f,p);
}
void main(){
  ivec2 px=ivec2(gl_FragCoord.xy);vec4 P=texelFetch(tPos,px,0);
  if(P.w<0.){o=vec4(0);return;}
  PX=uvec2(px);int id=int(P.w+.5),b=id/6,f=id-b*6,ax=f/2;
  vec3 n=vec3(0);float sg=(f%2==0)?-1.:1.;if(b==0)sg=-sg;n[ax]=sg;
  vec3 ro=P.xyz+n*.0015;vec3 E=uFill;
  float r1=rnd(),r2=rnd(),r3=rnd(),r4=rnd(),r5=rnd(),r6=rnd(),r7=rnd(),r8=rnd(),r9=rnd(),ra=rnd(),rb=rnd(),rc=rnd();
  float wx=texelFetch(tBox,ivec2(0,0),0).x;
  // sol
  {float a=r1*6.2832,r=sqrt(r2)*.011;vec3 u=normalize(cross(uSunDir,vec3(0,1,0))),v=cross(u,uSunDir);
   vec3 s=normalize(uSunDir+u*cos(a)*r+v*sin(a)*r);float c=dot(n,s);
   if(c>0.&&uSun.r>0.){float t=(wx-ro.x)/s.x;vec3 q=ro+s*t;
     float mz=(uWin.x+uWin.z)*.5;
     if(t>0.&&inR(q.zy,uWin+vec4(.06,.06,-.06,-.06))&&abs(q.z-mz)>.06)E+=uSun*c*vis(ro,s,t);}}
  // céu pela janela
  {vec3 q=vec3(wx,mix(uWin.y,uWin.w,r3),mix(uWin.x,uWin.z,r4));vec3 d=q-ro;float d2=max(dot(d,d),.02);d/=sqrt(d2);
   float c=dot(n,d),cl=-d.x;if(c>0.&&cl>0.){float up=d.y;vec3 L=uSky*mix(vec3(.42,.46,.36),vec3(1.15,1.12,1.12),smoothstep(-.12,.25,up));
     float A=(uWin.z-uWin.x)*(uWin.w-uWin.y);E+=L*min(c*cl*A/d2,3.)*vis(ro,d,sqrt(d2)-.01);}}
  // luz artificial
  if(uLN>0&&uLC.r>0.){int i=min(int(r5*float(uLN)),uLN-1);vec3 q=uLP[i].xyz,d;float w=float(uLN);
    if(uLT==2){q+=uLD[i].xyz*(r6*2.-1.)+(uLD[i].x>uLD[i].z?vec3(0,0,1):vec3(1,0,0))*uLP[i].w*(r7*2.-1.);d=q-ro;float d2=max(dot(d,d),.012);d/=sqrt(d2);float c=dot(n,d);
      float em=max(-dot(d,uLNr[i]),0.);if(c>0.&&em>0.)E+=uLC*w*uLD[i].w*em*c/d2*vis(ro,d,sqrt(d2)-.03);}
    else{float a=r6*6.2832,r=sqrt(r7)*uLP[i].w;q+=vec3(cos(a)*r,uLT==0?(r8*2.-1.)*uLP[i].w:0.,sin(a)*r);
      d=q-ro;float d2=max(dot(d,d),.01);d/=sqrt(d2);float c=dot(n,d);
      float cone=uLT==0?.35:smoothstep(.70,.95,d.y);if(c>0.&&cone>0.)E+=uLC*w*uLD[i].w*cone*c/d2*vis(ro,d,sqrt(d2)-.02);}}
  // teto iluminado pelas sancas, amostrado como luz de área (converge muito mais depressa)
  if(uNZ>0){int i=min(int(ra*float(uNZ)),uNZ-1);vec4 z=uZ[i];vec3 mx=texelFetch(tBox,ivec2(0,1),0).xyz;vec3 q=vec3(mix(z.x,z.z,rb),mx.y,mix(z.y,z.w,rc));bool dup=false;
    for(int j=0;j<i;j++)if(inR(q.xz,uZ[j]))dup=true;vec3 d=q-ro;float d2=max(dot(d,d),.004);d/=sqrt(d2);float c=dot(n,d);
    if(!dup&&c>0.&&d.y>0.){float A=(z.z-z.x)*(z.w-z.y)*float(uNZ);E+=uRoomAlb[3]*atlasAt(tPrev,0,3,q)/3.1416*min(c*d.y*A/d2,9.)*vis(ro,d,sqrt(d2)-.004);}}
  // ressalto
  {float a=r8*6.2832,z=sqrt(1.-r9),r=sqrt(r9);vec3 u=abs(n.y)>.5?vec3(1,0,0):vec3(0,1,0),v=cross(n,u);
   vec3 d=normalize(u*cos(a)*r+v*sin(a)*r+n*z+1e-5);E+=bounce(ro,d);}
  E=min(E,vec3(60.));if(E.r!=E.r)E=vec3(0);
  vec3 prev=texelFetch(tPrev,px,0).rgb;o=vec4(mix(prev,E,uAlpha),1);
}`,
  DENOISE_FRAG = `
precision highp float; precision highp sampler2D; uniform sampler2D tPos,tIn; uniform int uStep; uniform float uSig; out vec4 o;
void main(){ivec2 p=ivec2(gl_FragCoord.xy);float id=texelFetch(tPos,p,0).w;if(id<0.){o=vec4(0);return;}
 vec3 c=vec3(0);float k=0.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ivec2 q=p+ivec2(i,j);if(texelFetch(tPos,q,0).w==id){c+=texelFetch(tIn,q,0).rgb;k+=1.;}}
 c/=k;float lc=dot(c,vec3(.3,.6,.1));vec3 s=vec3(0);float w=0.;
 for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){ivec2 q=p+ivec2(i,j)*uStep;if(q.x<0||q.y<0)continue;if(texelFetch(tPos,q,0).w!=id)continue;
  vec3 v=texelFetch(tIn,q,0).rgb;float g=exp(-float(i*i+j*j)*.35);float d=abs(dot(v,vec3(.3,.6,.1))-lc)/(uSig*(lc+.06));g*=exp(-d*d);s+=v*g;w+=g;}
 o=vec4(w>0.?s/w:c,1);}`,
  SURFACE_VERT = `
out vec3 vP; out vec3 vN; out vec2 vM; out vec3 vC;
#ifdef VCOL
in vec3 color;
#endif
void main(){
  vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=normalize(mat3(modelMatrix)*normal);vM=uv;
#ifdef VCOL
  vC=color;
#else
  vC=vec3(1);
#endif
  gl_Position=projectionMatrix*viewMatrix*w;}`,
  SURFACE_FRAG = `
precision highp float; precision highp int; precision highp sampler2D;
#define ENVMAP_TYPE_CUBE_UV
#define CUBEUV_TEXEL_WIDTH (1./768.)
#define CUBEUV_TEXEL_HEIGHT (1./1024.)
#define CUBEUV_MAX_MIP 8.0
#include <common>
#include <cube_uv_reflection_fragment>
in vec3 vP,vN,vC; in vec2 vM; out vec4 oC;
#define gl_FragColor oC
${ATLAS_GLSL}
uniform sampler2D tE,tEnv,tMap,tNr; uniform float uEnvOn;
uniform int uB; uniform vec3 uCol,uF0,uEmis; uniform float uR,uTrans,uNs,uBoost; uniform vec3 uTs; // tamanho textura, rotação
uniform vec3 uPC,uOff; uniform float uAmb;
vec3 irr(vec3 p,vec3 n){
  vec3 w=n*n;vec3 s=vec3(0);bool rm=uB==0;
  for(int a=0;a<3;a++){if(w[a]<.004)continue;bool pos=n[a]>0.;int f=a*2+((pos!=rm)?1:0);s+=w[a]*atlasAt(tE,uB,f,p);}
  return s;}
vec2 dfg(float r,float nv){vec4 c0=vec4(-1,-.0275,-.572,.022),c1=vec4(1,.0425,1.04,-.04);vec4 q=r*c0+c1;float a=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y;return vec2(-1.04,1.04)*a+q.zw;}
void main(){
  vec3 N=normalize(vN),V=normalize(cameraPosition-vP);if(!gl_FrontFacing)N=-N;
  vec3 n=N,alb=uCol*vC;float r=uR;
#ifdef TEX
 #ifdef TRI
  vec3 w=pow(abs(N),vec3(6.));w/=w.x+w.y+w.z;vec3 q=vP+uOff;vec3 c=vec3(0);vec3 g=vec3(0);float rr=0.;
  // veio segundo uTs.z: 0 = x, 1 = y (vertical)
  vec2 ux=uTs.z<.5?q.zy:q.yz,uy=uTs.z<.5?q.xz:q.zx,uz=uTs.z<.5?q.xy:q.yx;
  vec4 s;
  if(w.x>.01){c+=w.x*texture(tMap,ux/uTs.xy).rgb;s=texture(tNr,ux/uTs.xy);rr+=w.x*s.z;s.xy=s.xy*2.-1.;g+=w.x*(uTs.z<.5?vec3(0,s.y,s.x):vec3(0,s.x,s.y));}
  if(w.y>.01){c+=w.y*texture(tMap,uy/uTs.xy).rgb;s=texture(tNr,uy/uTs.xy);rr+=w.y*s.z;s.xy=s.xy*2.-1.;g+=w.y*(uTs.z<.5?vec3(s.x,0,s.y):vec3(s.y,0,s.x));}
  if(w.z>.01){c+=w.z*texture(tMap,uz/uTs.xy).rgb;s=texture(tNr,uz/uTs.xy);rr+=w.z*s.z;s.xy=s.xy*2.-1.;g+=w.z*(uTs.z<.5?vec3(s.x,s.y,0):vec3(s.y,s.x,0));}
  alb*=c;r=rr*uR;n=normalize(N+g*uNs);
 #else
  vec2 t=vM/uTs.xy;alb*=texture(tMap,t).rgb;vec4 s=texture(tNr,t);r=s.z*uR;vec2 g=(s.xy*2.-1.)*uNs;
  vec3 T=abs(N.y)>.5?vec3(1,0,0):abs(N.x)>.5?vec3(0,0,1):vec3(1,0,0);vec3 B=abs(N.y)>.5?vec3(0,0,1):vec3(0,1,0);
  n=normalize(N+T*g.x+B*g.y);
 #endif
#endif
  vec3 E=irr(vP,N)*uBoost;if(uTrans>0.)E=mix(E,irr(vP,-N),uTrans);
  float el=dot(E,vec3(.3,.6,.1));
  vec3 col=alb*E/3.14159+uEmis;
  if(uEnvOn>0.){
    vec3 mn=texelFetch(tBox,ivec2(0,0),0).xyz,mx=texelFetch(tBox,ivec2(0,1),0).xyz;
    float nv=clamp(dot(n,V),.02,1.);vec3 R=reflect(-V,n);R=normalize(mix(R,n,r*r*.6));
    vec3 p=clamp(vP,mn+.01,mx-.01);vec3 k=max((mn-p)/R,(mx-p)/R);float t=min(min(k.x,k.y),k.z);
    vec3 D=p+R*t-uPC;vec3 env=textureCubeUV(tEnv,D,clamp(r,.04,1.)).rgb;
    float occ=smoothstep(0.,uAmb,el);occ=mix(occ,1.,.12);
    vec2 ab=dfg(max(r,.04),nv);col+=env*(uF0*ab.x+ab.y)*occ;
  }
  oC=vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  PORTAL_FRAG = `
precision highp float; in vec3 vP,vN,vC; in vec2 vM; out vec4 oC;
#define gl_FragColor oC
#include <common>
uniform int uKind; uniform float uNight,uGain; uniform vec4 uRect; uniform vec3 uHallC;
${NOISE_GLSL}
void main(){
  vec3 d=normalize(vP-cameraPosition),c;
  if(uKind==0){
    float el=d.y/max(length(d.xz),.05),az=atan(d.z,-d.x);
    vec3 day=mix(vec3(1.55,1.62,1.66),vec3(.74,1.06,1.55),smoothstep(-.02,.75,el));
    float cl=smoothstep(.45,.8,fbm(vec2(az*2.4,el*5.)+3.));day=mix(day,vec3(1.75),cl*.55*smoothstep(0.,.2,el));
    float h1=.03+.10*vn(vec2(az*3.,1.))+.05*vn(vec2(az*9.,2.));
    vec3 far=mix(vec3(.62,.72,.70),vec3(.74,.82,.84),.5);day=mix(day,far,1.-smoothstep(h1-.012,h1+.012,el));
    float h2=-.05+.22*pow(vn(vec2(az*2.2,7.)),1.5)+.07*vn(vec2(az*8.,8.));
    float lf=smoothstep(.25,.75,fbm(vec2(az*13.,el*15.)))*.7+.3*vn(vec2(az*46.,el*50.));vec3 tr=mix(vec3(.07,.13,.05),vec3(.50,.63,.26),lf);
    day=mix(day,tr,1.-smoothstep(h2-.025,h2+.025,el));
    vec3 ng=mix(vec3(.055,.075,.14),vec3(.012,.02,.05),smoothstep(-.05,.6,el));
    float b=0.;vec3 lc=vec3(0);for(int i=0;i<3;i++){vec2 g=vec2(az*(12.+9.*float(i)),el*(14.+9.*float(i)));vec2 id=floor(g);float k=h21(id+float(i)*7.);
      if(k>.55&&el<.12-.03*float(i)){float r=length(fract(g)-.5-(h22(id)-.5)*.4);lc+=mix(vec3(1.,.62,.28),vec3(1.,.9,.72),h21(id+2.))*smoothstep(.17,.13,r)*(k-.55);}}
    ng=mix(ng,vec3(.010,.013,.02),1.-smoothstep(h1*.8-.02,h1*.8+.02,el));ng+=lc*.9;
    c=mix(day,ng,uNight)*uGain;
  }else{ // corredor: caixa virtual com 1,3 m de profundidade
    vec3 o=vP;vec3 mn=vec3(vP.x-.001,0.,uRect.x-.9),mx=vec3(vP.x+1.3,2.5,uRect.z+.9);
    vec3 k=max((mn-o)/d,(mx-o)/d);float t=min(min(k.x,k.y),k.z);vec3 q=o+d*t;
    float a=k.y==t?(d.y<0.?.42:.8):k.x==t?.72:.55;float z=(q.z-(uRect.x+uRect.z)*.5);
    float g=1.1/(1.+z*z*.5+pow(q.y-2.3,2.)*.28);c=uHallC*a*g;
    if(k.x==t&&q.y<.08)c*=1.25;
    c*=.55+.45*smoothstep(0.,.35,min(q.y,2.5-q.y)+.12);
  }
  oC=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
var FULLSCREEN_VERT = 'in vec3 position;out vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',
  GLSL_VERSION = GLSL3,
  fullscreenMaterial = (i, t) =>
    new RawShaderMaterial({
      glslVersion: GLSL_VERSION,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: i,
      uniforms: t,
      depthTest: !1,
      depthWrite: !1,
    }),
  fullscreenTriangle = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)),
  RoomRenderer = class {
    constructor(t) {
      let e = (this.r = new WebGLRenderer({ canvas: t, antialias: !0, powerPreference: 'high-performance' }));
      if (!e.capabilities.isWebGL2) throw new Error('webgl2');
      (e.extensions.get('EXT_color_buffer_float'),
        e.extensions.get('EXT_color_buffer_half_float'),
        (e.autoClear = !1),
        (e.toneMapping = ACESFilmicToneMapping),
        (e.toneMappingExposure = 1),
        (this.mobile = matchMedia('(pointer:coarse)').matches),
        (this.fsScene = new Scene()),
        (this.fsMesh = new Mesh(fullscreenTriangle, null)),
        (this.fsMesh.frustumCulled = !1),
        this.fsScene.add(this.fsMesh),
        (this.fsCam = new Camera()),
        (this.tex = new Map()),
        (this.scene = new Scene()),
        (this.cubeRT = new WebGLCubeRenderTarget(256, { type: HalfFloatType, generateMipmaps: !1 })),
        (this.cube = new CubeCamera(0.05, 60, this.cubeRT)),
        (this.pm = new PMREMGenerator(e)),
        (this.env = null),
        (this.passes = 0),
        (this.slice = 0),
        (this.slices = 1),
        (this.maxPasses = 420));
      let n = () => Array.from({ length: 14 }, () => new Vector4());
      ((this.tu = {
        tPos: { value: null },
        tPrev: { value: null },
        tBox: { value: null },
        uAtlas: { value: new Vector2() },
        uNB: { value: 1 },
        uFrame: { value: 0 },
        uAlpha: { value: 1 },
        uRoomAlb: { value: Array.from({ length: 6 }, () => new Vector3()) },
        uBandAlb: { value: new Vector3() },
        uBandH: { value: -1 },
        uWin: { value: new Vector4() },
        uDoor: { value: new Vector4() },
        uDoorAlb: { value: new Vector3(-1, 0, 0) },
        uSunDir: { value: new Vector3(-0.74, 0.52, 0.42).normalize() },
        uSun: { value: new Vector3() },
        uSky: { value: new Vector3() },
        uHall: { value: new Vector3() },
        uFill: { value: new Vector3() },
        uLT: { value: 0 },
        uLN: { value: 0 },
        uLP: { value: n() },
        uLD: { value: n() },
        uLNr: { value: Array.from({ length: 14 }, () => new Vector3()) },
        uLC: { value: new Vector3() },
        uZ: { value: n().slice(0, 4) },
        uNZ: { value: 0 },
      }),
        (this.tm = fullscreenMaterial(TRACE_FRAG, this.tu)),
        (this.dm = fullscreenMaterial(DENOISE_FRAG, { tPos: this.tu.tPos, tIn: { value: null }, uStep: { value: 1 }, uSig: { value: 1 } })),
        (this.g = {
          tE: { value: null },
          tEnv: { value: null },
          tBox: this.tu.tBox,
          uAtlas: this.tu.uAtlas,
          uEnvOn: { value: 0 },
          uPC: { value: new Vector3() },
          uAmb: { value: 0.5 },
        }),
        (this.pg = { uNight: { value: 0 }, uGain: { value: 1 }, uHallC: { value: new Color() } }));
    }
    fs(t, e) {
      ((this.fsMesh.material = t), this.r.setRenderTarget(e), this.r.render(this.fsScene, this.fsCam));
    }
    texture(t, e, n, s, r = !0) {
      let a = [t, e.toFixed(2), n.toFixed(2)].join();
      if (this.tex.has(a)) return this.tex.get(a);
      let o = Math.max(e, n),
        c = Math.round((s * e) / o),
        h = Math.round((s * n) / o),
        l = r === 2 ? RepeatWrapping : r ? MirroredRepeatWrapping : ClampToEdgeWrapping,
        d = (p) =>
          new WebGLRenderTarget(c, h, {
            depthBuffer: !1,
            generateMipmaps: !0,
            minFilter: LinearMipmapLinearFilter,
            magFilter: LinearFilter,
            wrapS: l,
            wrapT: l,
            anisotropy: Math.min(8, this.r.capabilities.getMaxAnisotropy()),
            colorSpace: p ? SRGBColorSpace : NoColorSpace,
          }),
        f = fullscreenMaterial(TEXTURE_FRAG, { uId: { value: t }, uSize: { value: new Vector2(e, n) }, uPx: { value: o / s }, uOut: { value: 0 } });
      this.tgMat ? f.dispose() : (this.tgMat = f);
      let u = this.tgMat.uniforms;
      ((u.uId.value = t), u.uSize.value.set(e, n), (u.uPx.value = o / s));
      let g = d(!0),
        v = d(!1);
      ((u.uOut.value = 0), this.fs(this.tgMat, g), (u.uOut.value = 1), this.fs(this.tgMat, v), this.r.setRenderTarget(null));
      let m = {
        map: g.texture,
        nr: v.texture,
        sx: e,
        sy: n,
        dispose() {
          (g.dispose(), v.dispose());
        },
      };
      return (this.tex.set(a, m), m);
    }
    dropTextures(t) {
      for (let [e, n] of this.tex) t.has(n) || (n.dispose(), this.tex.delete(e));
    }
    material(t) {
      let e = {};
      return (
        t.tex && ((e.TEX = 1), t.planar || (e.TRI = 1)),
        t.vcol && (e.VCOL = 1),
        new ShaderMaterial({
          glslVersion: GLSL_VERSION,
          vertexShader: SURFACE_VERT,
          fragmentShader: SURFACE_FRAG,
          defines: e,
          side: t.double ? DoubleSide : FrontSide,
          uniforms: {
            ...this.g,
            uB: { value: 0 },
            uCol: { value: new Vector3(...(t.col || [1, 1, 1])) },
            uF0: { value: new Vector3(...(t.f0 || [0.04, 0.04, 0.04])) },
            uEmis: { value: new Vector3(...(t.emis || [0, 0, 0])) },
            uR: { value: t.r ?? 1 },
            uTrans: { value: t.trans || 0 },
            uNs: { value: t.ns ?? 1 },
            uBoost: { value: t.boost || 1 },
            uTs: { value: new Vector3(t.tex ? t.tex.sx : 1, t.tex ? t.tex.sy : 1, t.vert ? 1 : 0) },
            uOff: { value: new Vector3(...(t.off || [0, 0, 0])) },
            tMap: { value: t.tex ? t.tex.map : null },
            tNr: { value: t.tex ? t.tex.nr : null },
          },
        })
      );
    }
    portal(t, e) {
      return new ShaderMaterial({
        glslVersion: GLSL_VERSION,
        vertexShader: SURFACE_VERT,
        fragmentShader: PORTAL_FRAG,
        side: DoubleSide,
        uniforms: { ...this.pg, uKind: { value: t }, uRect: { value: e } },
      });
    }
    setup(t, e) {
      let n = (y, b) =>
          b === 0
            ? [y.mx[2] - y.mn[2], y.mx[1] - y.mn[1]]
            : b === 1
              ? [y.mx[0] - y.mn[0], y.mx[2] - y.mn[2]]
              : [y.mx[0] - y.mn[0], y.mx[1] - y.mn[1]],
        r = 1,
        a,
        o,
        c = this.mobile ? 42e4 : 76e4;
      for (let y = 0; y < 6; y++) {
        a = [];
        let b = 0;
        if (
          (t.forEach((M, O) => {
            for (let R = 0; R < 6; R++) {
              let [C, U] = n(M, R >> 1),
                E = (O ? e.box : R === 2 ? e.floor : R === 3 ? e.ceil : e.wall) * r,
                S = O ? 120 : 640,
                P = Math.max(2, Math.min(S, Math.ceil(C * E) + 1)),
                X = Math.max(2, Math.min(S, Math.ceil(U * E) + 1));
              ((b += P * X), a.push({ i: O, f: R, w: P, h: X }));
            }
          }),
          b <= c)
        )
          break;
        r *= Math.sqrt(c / b) * 0.98;
      }
      let h = a.slice(0, 6),
        l = a.slice(6).sort((y, b) => b.h - y.h),
        d = 0,
        f = 0,
        u = 0;
      for (let y of [...h, ...l]) (d + y.w > 1024 && ((d = 0), (f += u), (u = 0)), (y.x = d), (y.y = f), (d += y.w), (u = Math.max(u, y.h)));
      o = Math.ceil((f + u) / 64) * 64;
      let g = t.length,
        v = new Float32Array(g * 9 * 4),
        m = new Float32Array(1024 * o * 4).fill(-1);
      t.forEach((y, b) => {
        (v.set([...y.mn, b ? (y.op ?? 1) : 1], b * 4), v.set([...y.mx, 0], (g + b) * 4), v.set([...(y.alb || [0.5, 0.5, 0.5]), 0], (2 * g + b) * 4));
      });
      for (let y of a) {
        v.set([y.x, y.y, y.w, y.h], ((3 + y.f) * g + y.i) * 4);
        let b = t[y.i],
          M = y.f >> 1,
          O = y.f & 1,
          R = y.i * 6 + y.f,
          C = [0, 0, 0],
          U = M === 0 ? 2 : 0,
          E = M === 1 ? 2 : 1;
        C[M] = O ? b.mx[M] : b.mn[M];
        let S = 0.002,
          P = 0.002;
        for (let X = 0; X < y.h; X++)
          for (let V = 0; V < y.w; V++) {
            let Y = V / (y.w - 1),
              nt = X / (y.h - 1);
            ((C[U] = Math.min(b.mx[U] - S, Math.max(b.mn[U] + S, b.mn[U] + Y * (b.mx[U] - b.mn[U])))),
              (C[E] = Math.min(b.mx[E] - P, Math.max(b.mn[E] + P, b.mn[E] + nt * (b.mx[E] - b.mn[E])))));
            let z = ((y.y + X) * 1024 + y.x + V) * 4;
            ((m[z] = C[0]), (m[z + 1] = C[1]), (m[z + 2] = C[2]), (m[z + 3] = R));
          }
      }
      let p = (y, b, M) => {
        let O = new DataTexture(y, b, M, RGBAFormat, FloatType);
        return ((O.needsUpdate = !0), O);
      };
      if (
        (this.tu.tBox.value?.dispose(),
        this.tu.tPos.value?.dispose(),
        (this.tu.tBox.value = p(v, g, 9)),
        (this.tu.tPos.value = p(m, 1024, o)),
        (this.tu.uNB.value = g),
        this.tu.uAtlas.value.set(1024, o),
        !this.A || this.A.height !== o)
      ) {
        (this.A?.dispose(), this.B?.dispose(), this.F?.dispose(), this.F2?.dispose());
        let y = () => {
          let b = new WebGLRenderTarget(1024, o, { type: HalfFloatType, depthBuffer: !1, minFilter: LinearFilter, magFilter: LinearFilter });
          return (this.r.initRenderTarget(b), b);
        };
        ((this.A = y()), (this.B = y()), (this.F = y()), (this.F2 = y()));
      }
      ((this.H = o), this.restart());
    }
    restart() {
      ((this.passes = 0), (this.slice = 0), (this.probeAt = [10, 40, 120, 300]));
    }
    get done() {
      return this.passes >= this.maxPasses;
    }
    step(t) {
      if (this.done) return !1;
      let e = t ? 1 : this.slices,
        n = this.r,
        s = this.tu;
      t && (this.slice = 0);
      let r = Math.floor((this.H * this.slice) / e),
        a = Math.floor((this.H * (this.slice + 1)) / e);
      return (
        (s.tPrev.value = this.A.texture),
        (s.uFrame.value = this.passes),
        (s.uAlpha.value = Math.max(2 / (this.passes + 2), 1 / 260)),
        (this.B.scissorTest = !0),
        this.B.scissor.set(0, r, 1024, a - r),
        this.fs(this.tm, this.B),
        n.setRenderTarget(null),
        ++this.slice >= e
          ? ((this.slice = 0),
            ([this.A, this.B] = [this.B, this.A]),
            this.passes++,
            (this.fresh = !0),
            !this.hold && this.passes >= this.probeAt[0] && (this.probeAt.shift(), this.filter(), this.probe()),
            !0)
          : !1
      );
    }
    filter() {
      if (!this.fresh) return;
      this.fresh = !1;
      let t = this.dm.uniforms,
        e = this.passes,
        n = e < 24 ? 3 : e < 90 ? 2 : 1,
        s = this.A;
      for (let r = 0; r < n; r++) {
        let a = (n - r) % 2 ? this.F : this.F2;
        ((t.tIn.value = s.texture), (t.uStep.value = 1 << r), (t.uSig.value = Math.max(0.1, 2.6 / Math.sqrt(e + 1))), this.fs(this.dm, a), (s = a));
      }
      (this.r.setRenderTarget(null), (this.g.tE.value = this.F.texture));
    }
    probe() {
      let t = this.r;
      (this.cube.position.copy(this.g.uPC.value), this.onProbe?.(!0));
      let e = this.g.uEnvOn.value;
      ((this.g.uEnvOn.value = this.env ? e : 0), (t.autoClear = !0), this.cube.update(t, this.scene));
      let n = this.pm.fromCubemap(this.cubeRT.texture);
      ((t.autoClear = !1),
        t.setRenderTarget(null),
        this.env?.dispose(),
        (this.env = n),
        (this.g.tEnv.value = n.texture),
        (this.g.uEnvOn.value = 1),
        this.onProbe?.(!1));
    }
  };
var BACKGROUND = 0xe6ddd0,
  ceilingHeight = 2.7,
  roomSize = (i) => {
    let t = Math.sqrt(i * 1.364);
    return { W: t, D: i / t };
  },
  vec3 = (i, t, e) => new Vector3(i, t, e),
  seededRandom = (i) => () => (i = (i * 16807) % 2147483647) / 2147483647;
function subtractRect(i, t) {
  if (!t || t[2] <= i[0] || t[0] >= i[2] || t[3] <= i[1] || t[1] >= i[3]) return [i];
  let e = [],
    n = Math.max(i[0], t[0]),
    s = Math.min(i[2], t[2]);
  return (
    n > i[0] && e.push([i[0], i[1], n, i[3]]),
    s < i[2] && e.push([s, i[1], i[2], i[3]]),
    t[1] > i[1] && e.push([n, i[1], s, t[1]]),
    t[3] < i[3] && e.push([n, t[3], s, i[3]]),
    e
  );
}
function buildRoom(i, t) {
  ceilingHeight = t.altura;
  let { W: e, D: n } = roomSize(t.area),
    s = -e / 2,
    r = e / 2,
    a = -n / 2,
    o = n / 2,
    c = new Group(),
    h = {};
  for (let F of ['N', 'S', 'W', 'E', 'C', 'F', 'NW', 'NE', 'SW', 'SE']) ((h[F] = new Group()), c.add(h[F]));
  let l = new Set(),
    d = i.mobile ? 2048 : 3072,
    f = (F, H, Z, q = 1024, it = !0) => {
      let x = i.texture(F, H, Z, q, it);
      return (l.add(x), x);
    },
    u = t.falso ? ceilingHeight - Math.min(0.2, Math.max(0.1, ceilingHeight - 2.4)) : ceilingHeight,
    sh = Math.min(0.2, Math.max(0.13, u - 2.2)),
    g = { z0: -Math.min(1.25, n * 0.29), z1: Math.min(1.25, n * 0.29), y0: 0.42, y1: Math.min(2.32, u - (t.sancas > 2 ? sh : 0.15)) },
    v = o - 0.62,
    m = { z0: v - 0.43, z1: v + 0.43, y0: 0, y1: 2.06 },
    p = [{ mn: [s, 0, a], mx: [r, u, o] }],
    y = i.tu,
    b = {
      null: [0, 0.86, [0.33, 0.32, 0.31]],
      Cerâmico: [1, 1, [0.55, 0.52, 0.47]],
      Vinílico: [2, 1, [0.38, 0.33, 0.27]],
      Flutuante: [3, 1, [0.47, 0.33, 0.2]],
      Madeira: [4, 1, [0.29, 0.16, 0.08]],
      Pedra: [11, 1, [0.52, 0.48, 0.42]],
    }[t.piso] || [0, 0.86, [0.33, 0.32, 0.31]],
    M = Math.max(e, n),
    O = f(b[0], M, M, d, !1),
    R = f(6, 1.6, 1.6, 1024),
    C = t.parede ? [0.8, 0.785, 0.75] : [0.735, 0.715, 0.675],
    U = { Pintar: [0.33, 0.4, 0.355], Pedra: [0.58, 0.53, 0.45] }[t.parede] || [0.74, 0.73, 0.705],
    E = i.material({ tex: R, planar: 1, col: C, ns: 0.55 }),
    S = i.material({ tex: R, planar: 1, col: t.teto ? [0.86, 0.855, 0.84] : [0.8, 0.79, 0.765], ns: 0.4 }),
    P = i.material({ col: [0.018, 0.018, 0.019], r: 0.38 }),
    X = i.material({ col: [0.03, 0.031, 0.033], r: 0.42 }),
    V = (F) => ({ tex: f(7, 2.4, 2.4, 1536), r: 1, vert: F }),
    Y = (F) => ({ tex: f(8, 2.4, 2.4, 1536), r: 1, vert: F }),
    nt = (F, H) => (h[F].add(H), H),
    z = (F, H, Z, q = 0) => {
      let it = { ...Z.uniforms, uB: { value: q }, uOff: { value: Z.uniforms.uOff.value } },
        x = new ShaderMaterial({
          glslVersion: Z.glslVersion,
          vertexShader: Z.vertexShader,
          fragmentShader: Z.fragmentShader,
          defines: Z.defines,
          side: Z.side,
        });
      return ((x.uniforms = it), nt(F, new Mesh(H, x)));
    },
    ct = 5,
    $ = seededRandom(771),
    K = (F, H, Z, q, it = {}) => {
      let x = new RoundedBoxGeometry(Z[0], Z[1], Z[2], it.seg || 2, Math.min(it.rad ?? 0.003, Math.min(...Z) * 0.49));
      x.translate(...H);
      let T = it.proxy ?? 0;
      it.trace !== !1 && it.proxy === void 0 && (T = gt(H, Z, it.alb, it.op));
      let D = z(F, x, q, T);
      return (it.same || (D.material.uniforms.uOff = { value: vec3($() * 3, $() * 3, $() * 3) }), D);
    },
    gt = (F, H, Z = [0.4, 0.4, 0.4], q = 1) =>
      p.push({ mn: F.map((it, x) => it - H[x] / 2), mx: F.map((it, x) => it + H[x] / 2), alb: Z, op: q }) - 1,
    Et = { N: (F, H, Z) => [F, H, a + Z], S: (F, H, Z) => [F, H, o - Z], W: (F, H, Z) => [s + Z, H, F], E: (F, H, Z) => [r - Z, H, F] },
    Wt = { N: [0, 0, 1], S: [0, 0, -1], W: [1, 0, 0], E: [-1, 0, 0] },
    $t = { N: [s, r], S: [s, r], W: [a, o], E: [a, o] },
    tt = { W: [g.z0, g.y0, g.z1, g.y1], E: [m.z0, m.y0, m.z1, m.y1] },
    rt = (F, H, Z, q = (it, x) => [it, x]) => {
      let it = [],
        x = [],
        T = [],
        D = [];
      F.forEach((A) => {
        let G = it.length / 3,
          J = [
            [A[0], A[1]],
            [A[2], A[1]],
            [A[2], A[3]],
            [A[0], A[3]],
          ];
        J.forEach((ut) => {
          (it.push(...H(...ut)), x.push(...Z), T.push(...q(...ut)));
        });
        let at = vec3(...H(...J[0])),
          lt = vec3(...H(...J[1])),
          yt = vec3(...H(...J[3])),
          bt =
            lt
              .sub(at)
              .cross(yt.sub(at))
              .dot(vec3(...Z)) > 0;
        D.push(...(bt ? [G, G + 1, G + 2, G, G + 2, G + 3] : [G, G + 2, G + 1, G, G + 3, G + 2]));
      });
      let L = new BufferGeometry();
      return (
        L.setAttribute('position', new Float32BufferAttribute(it, 3)),
        L.setAttribute('normal', new Float32BufferAttribute(x, 3)),
        L.setAttribute('uv', new Float32BufferAttribute(T, 2)),
        L.setIndex(D),
        L
      );
    },
    Rt = new MeshBasicMaterial({ color: 9275005, toneMapped: !1 }),
    xt = i.material({ tex: O, planar: 1, r: b[1], ns: 1, f0: [0.045, 0.045, 0.045] });
  z(
    'F',
    rt(
      [[s - 0.003, a - 0.003, r + 0.003, o + 0.003]],
      (F, H) => [F, 0, H],
      [0, 1, 0],
      (F, H) => [F - s, H - a],
    ),
    xt,
  );
  let Pt = t.parede ? u : -1,
    zt =
      t.parede === 'Pintar'
        ? i.material({ tex: R, planar: 1, col: U, ns: 0.5, r: 0.9 })
        : t.parede
          ? i.material({ tex: f(t.parede === 'Pedra' ? 10 : 5, 4.8, 2.4, d, 2), planar: 1, r: 1 })
          : null,
    Jt = t.parede === 'Pintar' ? 6e-4 : 0.01,
    xe = 0;
  for (let F of ['N', 'S', 'W', 'E']) {
    let H = [$t[F][0] - 0.004, -0.003, $t[F][1] + 0.004, t.falso ? u + 0.004 : ceilingHeight + 0.005];
    if (
      (t.falso &&
        nt(
          F,
          new Mesh(
            rt([[$t[F][0], u, $t[F][1], ceilingHeight + 0.005]], (Z, q) => Et[F](Z, q, 0), Wt[F]),
            Rt,
          ),
        ),
      z(
        F,
        rt(subtractRect(H, tt[F]), (Z, q) => Et[F](Z, q, 0), Wt[F]),
        E,
      ),
      zt)
    ) {
      let Z = xe++ * 1.2,
        q = $t[F][0];
      (z(
        F,
        rt(
          subtractRect([$t[F][0], 0, $t[F][1], Pt], tt[F]),
          (it, x) => Et[F](it, x, Jt),
          Wt[F],
          (it, x) => [it - q + Z, x],
        ),
        zt,
      ),
        t.parede !== 'Pintar' &&
          Pt < u - 0.03 &&
          subtractRect([$t[F][0], Pt, $t[F][1], Pt + 0.008], tt[F]).forEach((it) => {
            let x = Et[F](it[0], Pt + 0.004, 0.006),
              T = Et[F](it[2], Pt + 0.004, 0.006);
            K(
              F,
              x.map((D, L) => (D + T[L]) / 2),
              x.map((D, L) => Math.max(0.012, Math.abs(D - T[L]))),
              i.material({ col: [0.05, 0.05, 0.052], r: 0.35, f0: [0.5, 0.49, 0.47] }),
              { trace: !1, rad: 0.001 },
            );
          }));
    }
  }
  if (
    (z(
      'C',
      rt([[s - 0.004, a - 0.004, r + 0.004, o + 0.004]], (F, H) => [F, u, H], [0, -1, 0]),
      S,
    ),
    t.falso)
  ) {
    let H = i.material({ col: [0.03, 0.03, 0.03] });
    z(
      'C',
      rt(
        [
          [s, a, r, a + 0.018],
          [s, o - 0.018, r, o],
          [s, a, s + 0.018, o],
          [r - 0.018, a, r, o],
        ],
        (Z, q) => [Z, u - 0.001, q],
        [0, -1, 0],
      ),
      H,
    );
  }
  let jt = new MeshBasicMaterial({ color: 14276045, toneMapped: !1 }),
    le = new MeshBasicMaterial({ color: 2762533, toneMapped: !1 }),
    B = new MeshBasicMaterial({ color: 9143677, toneMapped: !1 }),
    Ve = new MeshBasicMaterial({ color: 3880755, toneMapped: !1 }),
    It = 0.16,
    kt = (F, H, Z, q) => {
      let it = new BoxGeometry(...Z.map((x, T) => x - H[T]));
      return (it.translate(...H.map((x, T) => (x + Z[T]) / 2)), nt(F, new Mesh(it, q)));
    };
  kt('F', [s - It, -0.2, a - It], [r + It, -0.004, o + It], B);
  let At = 0.001;
  (kt('N', [s, ceilingHeight + 0.006, a - It], [r, ceilingHeight + 0.012, a], le),
    kt('S', [s, ceilingHeight + 0.006, o], [r, ceilingHeight + 0.012, o + It], le),
    kt('W', [s - It, ceilingHeight + 0.006, a], [s, ceilingHeight + 0.012, o], le),
    kt('E', [r, ceilingHeight + 0.006, a], [r + It, ceilingHeight + 0.012, o], le));
  for (let [F, H, Z] of [
    ['NW', s - It, a - It],
    ['NE', r, a - It],
    ['SW', s - It, o],
    ['SE', r, o],
  ])
    kt(F, [H, ceilingHeight + 0.006, Z], [H + It, ceilingHeight + 0.012, Z + It], le);
  // tampas nos topos das paredes: só se veem com a parede do lado escondida
  let caps = [];
  for (let [F, H, Z, side] of [
    ['N', [r + At, 0, a - It], [r + 0.004, ceilingHeight, a - 0.006], 'E'],
    ['N', [s - 0.004, 0, a - It], [s - At, ceilingHeight, a - 0.006], 'W'],
    ['W', [s - It, 0, o + At], [s - 0.006, ceilingHeight, o + 0.004], 'S'],
    ['W', [s - It, 0, a - 0.004], [s - 0.006, ceilingHeight, a - At], 'N'],
    ['E', [r + 0.006, 0, o + At], [r + It, ceilingHeight, o + 0.004], 'S'],
    ['E', [r + 0.006, 0, a - 0.004], [r + It, ceilingHeight, a - At], 'N'],
    ['S', [r + At, 0, o + 0.006], [r + 0.004, ceilingHeight, o + It], 'E'],
    ['S', [s - 0.004, 0, o + 0.006], [s - At, ceilingHeight, o + It], 'W'],
  ])
    caps.push([kt(F, H, Z, le), side]);
  for (let [F, H] of [
    [
      [s, 0, o + At],
      [r, 0, o + 0.006],
    ],
    [
      [s, 0, a - 0.006],
      [r, 0, a - At],
    ],
    [
      [r + At, 0, a],
      [r + 0.006, 0, o],
    ],
    [
      [s - 0.006, 0, a],
      [s - At, 0, o],
    ],
  ]) {
    let Z = (q, it, x) => kt('C', [F[0], q, F[2]], [H[0], it, H[2]], x);
    (Z(ceilingHeight, ceilingHeight + 0.2, B),
      t.falso && (Z(u + 0.013, ceilingHeight, Ve), Z(u, u + 0.013, new MeshBasicMaterial({ color: 15328992, toneMapped: !1 }))));
  }
  let de = i.material({ col: C, boost: 1.6 }),
    Lt = new Vector4(g.z0, g.y0, g.z1, g.y1),
    w = new Vector4(m.z0, m.y0, m.z1, m.y1),
    _ = 0.2;
  nt(
    'W',
    new Mesh(
      rt([[g.z0, g.y0, g.z1, g.y1]], (F, H) => [s - _, H, F], [1, 0, 0]),
      i.portal(0, Lt),
    ),
  );
  let k = (F, H, Z, q, it) => {
    (z(
      F,
      rt([[0, q[0], 1, q[2]]], (x, T) => [H + Z * x * _, q[1], T], [0, 1, 0]),
      it,
    ),
      z(
        F,
        rt([[0, q[0], 1, q[2]]], (x, T) => [H + Z * x * _, q[3], T], [0, -1, 0]),
        it,
      ),
      z(
        F,
        rt([[0, q[1], 1, q[3]]], (x, T) => [H + Z * x * _, T, q[0]], [0, 0, 1]),
        it,
      ),
      z(
        F,
        rt([[0, q[1], 1, q[3]]], (x, T) => [H + Z * x * _, T, q[2]], [0, 0, -1]),
        it,
      ));
  };
  k('W', s, -1, [g.z0, g.y0, g.z1, g.y1], de);
  let Q = s - 0.13,
    st = (F, H) =>
      K(
        'W',
        F.map((Z, q) => (Z + H[q]) / 2),
        F.map((Z, q) => H[q] - Z),
        X,
        { trace: !1, rad: 0.004 },
      );
  if (
    (st([Q - 0.035, g.y0, g.z0], [Q + 0.035, g.y0 + 0.055, g.z1]),
    st([Q - 0.035, g.y1 - 0.055, g.z0], [Q + 0.035, g.y1, g.z1]),
    st([Q - 0.035, g.y0, g.z0], [Q + 0.035, g.y1, g.z0 + 0.055]),
    st([Q - 0.035, g.y0, g.z1 - 0.055], [Q + 0.035, g.y1, g.z1]),
    st([Q - 0.035, g.y0, -0.05], [Q + 0.035, g.y1, 0.05]),
    K('W', [Q + 0.06, 1.3, -0.028], [0.03, 0.13, 0.018], i.material({ col: [0.3, 0.3, 0.3], r: 0.3, f0: [0.5, 0.5, 0.5] }), { trace: !1 }),
    K(
      'W',
      [s - 0.06, g.y0 + 0.012, 0],
      [0.2, 0.024, g.z1 - g.z0 - 0.004],
      i.material({ tex: f(5, 4.8, 2.4, d, 2), col: [0.95, 0.95, 0.95], boost: 1.4 }),
      { trace: !1 },
    ),
    nt(
      'E',
      new Mesh(
        rt([[m.z0, 0, m.z1, m.y1]], (F, H) => [r + _, H, F], [-1, 0, 0]),
        i.portal(1, w),
      ),
    ),
    k('E', r, 1, [m.z0, 0, m.z1, m.y1], i.material({ col: C })),
    y.uDoorAlb.value.set(-1, 0, 0),
    t.porta)
  ) {
    let F = i.material({ col: [0.8, 0.79, 0.765], r: 0.34 }),
      alta = t.porta === 'alta',
      H = t.porta === 'baixa' ? F : i.material(alta ? V(1) : { ...Y(1), col: [0.98, 0.96, 0.93] }),
      Z = (m.z0 + m.z1) / 2,
      q = m.z1 - m.z0;
    K('E', [r + 0.012, m.y1 / 2, Z], [0.04, m.y1 - 0.008, q - 0.05], H, { trace: !1, rad: 0.002 });
    if (!alta)
      for (let A of [-1, 1])
        (K('E', [r - 0.008, (m.y1 + 0.07) / 2, Z + A * (q / 2 + 0.025)], [0.022, m.y1 + 0.07, 0.09], F, { trace: !1 }),
          K('E', [r + 0.02, m.y1 / 2, Z + A * (q / 2 - 0.012)], [0.075, m.y1, 0.024], F, { trace: !1 }));
    if (!alta)
      (K('E', [r - 0.008, m.y1 + 0.025, Z], [0.022, 0.09, q + 0.14], F, { trace: !1 }),
        K('E', [r + 0.02, m.y1 - 0.008, Z], [0.075, 0.02, q], F, { trace: !1 }));
    let it = m.z0 + 0.09,
      x = P,
      T = new CylinderGeometry(0.026, 0.026, 0.01, 28);
    (T.rotateZ(Math.PI / 2), T.translate(r - 0.013, 1.02, it), z('E', T, x));
    let D = T.clone();
    (D.translate(0, -0.11, 0), z('E', D, x));
    let L = new CylinderGeometry(0.009, 0.009, 0.045, 16);
    (L.rotateZ(Math.PI / 2),
      L.translate(r - 0.035, 1.02, it),
      z('E', L, x),
      K('E', [r - 0.055, 1.02, it + 0.055], [0.012, 0.02, 0.13], x, { trace: !1, rad: 0.005 }));
    if (!alta) for (let A of [0.25, 1.8]) K('E', [r - 0.012, A, m.z1 - 0.024], [0.012, 0.09, 0.012], x, { trace: !1, rad: 0.004 });
    y.uDoorAlb.value.set(...{ baixa: [0.8, 0.79, 0.765], media: [0.5, 0.37, 0.24], alta: [0.16, 0.1, 0.06] }[t.porta]);
  }
  if (t.rodape) {
    let F = t.rodape === 'MDF Lacado',
      H = F ? 0.12 : 0.06,
      Z = F ? 0.018 : 0.012,
      q = t.parede && t.parede !== 'Pintar' ? 0.01 : 0,
      it = i.material({ col: F ? [0.86, 0.855, 0.84] : [0.8, 0.8, 0.79], r: F ? 0.42 : 0.24 });
    for (let x of ['N', 'S', 'W', 'E'])
      for (let T of subtractRect(
        [$t[x][0], 0, $t[x][1], H],
        x === 'E' ? [m.z0 - (t.porta && t.porta !== 'alta' ? 0.07 : 0), 0, m.z1 + (t.porta && t.porta !== 'alta' ? 0.07 : 0), 2] : null,
      )) {
        let D = Et[x](T[0], 0, q),
          L = Et[x](T[2], H, q + Z);
        if (
          (K(
            x,
            D.map((A, G) => (A + L[G]) / 2),
            D.map((A, G) => Math.abs(A - L[G])),
            it,
            { trace: !1, rad: F ? 0.003 : 0.006 },
          ),
          F)
        ) {
          let A = Et[x](T[0], H - 0.001, q),
            G = Et[x](T[2], H + 0.008, q + 0.009);
          K(
            x,
            A.map((J, at) => (J + G[at]) / 2),
            A.map((J, at) => Math.abs(J - G[at])),
            it,
            { trace: !1, rad: 0.003 },
          );
        }
      }
  }
  let j = t.movel === 'fechada' || t.movel === 'aberta',
    wt = 2,
    ft = r - Math.min(0.35, (e - 3.4) * 0.3),
    _t = ft - wt,
    Xt = j ? (s + _t) / 2 : 0,
    ot = e > 5.6,
    Mt = ot ? 1.45 : 1.23,
    Dt = ot ? 0.83 : 0.71,
    Ut = 1.24;
  t.eletrica &&
    (K('N', [Xt, Ut, a + 0.055], [Mt, Dt, 0.038], i.material({ col: [0.012, 0.012, 0.013], r: 0.3 }), { alb: [0.02, 0.02, 0.02], rad: 0.006 }),
    z(
      'N',
      rt([[Xt - Mt / 2 + 0.008, Ut - Dt / 2 + 0.012, Xt + Mt / 2 - 0.008, Ut + Dt / 2 - 0.008]], (F, H) => [F, H, a + 0.0748], [0, 0, 1]),
      i.material({ col: [0.006, 0.006, 0.008], r: 0.07, f0: [0.05, 0.05, 0.055] }),
      p.length - 1,
    ));
  let St = (F, H, Z, q, it) => {
    let x = t.eletrica,
      T = x ? [0.82, 0.82, 0.81] : [0.6, 0.53, 0.38],
      D = t.parede && t.parede !== 'Pintar' && Z < Pt ? 0.01 : 0,
      L = 0.081 + (q - 1) * 0.071,
      A = (at, lt, yt) => Et[F](H + at, Z + lt, D + yt),
      G = F === 'N' || F === 'S',
      J = (at, lt, yt) => (G ? [at, lt, yt] : [yt, lt, at]);
    K(F, A(0, 0, 0.005), J(L, 0.081, 0.011), i.material({ col: T, r: x ? 0.3 : 0.5 }), { trace: !1, rad: 0.004 });
    for (let at = 0; at < q; at++) {
      let lt = (at - (q - 1) / 2) * 0.071;
      if (it === 'sw')
        K(F, A(lt, 0, 0.011), J(0.055, 0.055, 0.006), i.material({ col: T.map((yt) => yt * 0.97), r: 0.28 }), { trace: !1, rad: 0.002 });
      else {
        let yt = new CylinderGeometry(0.0205, 0.0205, 0.002, 32);
        (yt.rotateX(Math.PI / 2),
          G || yt.rotateY(Math.PI / 2),
          yt.translate(...A(lt, 0, 0.0105)),
          z(F, yt, i.material({ col: T.map((bt) => bt * 0.5), r: 0.5 })));
        for (let bt of [-1, 1]) {
          let ut = new CylinderGeometry(0.0026, 0.0026, 0.003, 12);
          (ut.rotateX(Math.PI / 2), G || ut.rotateY(Math.PI / 2), ut.translate(...A(lt + bt * 0.0095, 0, 0.0112)), z(F, ut, P));
        }
      }
    }
  };
  t.eletrica
    ? (St('N', Math.max(s + 0.3, Xt - Mt / 2 - 0.32), 0.3, 3),
      j || St('N', Math.min(r - 0.3, Xt + Mt / 2 + 0.32), 0.3, 2),
      St('E', m.z0 - 0.2, 1.08, 2, 'sw'),
      St('E', a + 0.55, 0.3, 2))
    : (St('N', s + 0.6, 0.3, 1), St('E', m.z0 - 0.18, 1.08, 1, 'sw'));
  let te = (F, H, Z, q, it, x, T) => {
    let D = [],
      L = Math.round((H - F) / 0.026),
      A = (H - F) / L;
    for (let G = 0; G < L; G++) {
      let J = new RoundedBoxGeometry(A * 0.56, q - Z, 0.016, 1, 0.002);
      (J.translate(F + (G + 0.5) * A, (Z + q) / 2, it), D.push(J));
    }
    z('F', mergeGeometries(D), x, T);
  };
  if (t.movel === 'tv') {
    let F = Math.min(2.2, e - 0.8),
      H = 0.42,
      Z = 0.13,
      q = 0.37,
      it = a + H / 2 + 0.02,
      x = i.material(V(0)),
      T = i.material(V(1)),
      D = [0.18, 0.1, 0.06];
    K('F', [0, Z + q / 2, it], [F - 0.004, q - 0.04, H - 0.03], i.material({ col: [0.03, 0.02, 0.015] }), { alb: [0.03, 0.02, 0.015] });
    let L = p.length - 1;
    (K('F', [0, Z + q - 0.011, it], [F, 0.022, H], x, { alb: D }), K('F', [0, Z + 0.011, it], [F, 0.022, H], x, { alb: D }));
    for (let at of [-1, 1]) K('F', [at * (F / 2 - 0.011), Z + q / 2, it], [0.022, q, H], T, { alb: D });
    let A = F - 0.05,
      G = A / 4,
      J = it + H / 2 - 0.012;
    K('F', [0, Z + q / 2, J], [2 * G - 0.006, q - 0.052, 0.018], x, { alb: D });
    for (let at of [-1, 1])
      (gt([at * 1.5 * G, Z + q / 2, J], [G - 0.006, q - 0.052, 0.016], [0.12, 0.07, 0.04]),
        te(at * 1.5 * G - G / 2 + 0.003, at * 1.5 * G + G / 2 - 0.003, Z + 0.026, Z + q - 0.026, J, T, p.length - 1));
    K('F', [0, Z + q / 2, J + 0.0092], [0.003, q - 0.052, 0.001], P, { proxy: L });
    for (let at of [-1, 1])
      for (let lt of [-1, 1]) {
        let yt = new CylinderGeometry(0.011, 0.008, Z, 16);
        (yt.translate(at * (F / 2 - 0.16), Z / 2, it + lt * (H / 2 - 0.07)), z('F', yt, P));
      }
  } else if (j) {
    let F = t.movel === 'aberta',
      H = Math.min(2.16, u - (t.sancas ? sh : 0) - 0.04),
      Z = F ? 0.32 : 0.4,
      q = a + Z / 2 + 0.012,
      it = (_t + ft) / 2,
      x = (wt - 0.02) / 4,
      T = [0.48, 0.35, 0.22],
      D = i.material(Y(0)),
      L = i.material(Y(1)),
      A = i.material({ col: [0.6, 0.585, 0.545], r: 0.5 });
    if (F) {
      K('F', [it, H / 2, a + 0.018], [wt - 0.01, H - 0.02, 0.012], i.material({ ...Y(1), col: [0.86, 0.84, 0.82] }), {
        alb: T.map((Ft) => Ft * 0.85),
      });
      for (let Ft = 0; Ft <= 4; Ft++) K('F', [_t + 0.01 + Ft * x, H / 2, q], [0.02, H, Z], L, { alb: T });
      let G = [0.07, 0.5, 0.9, 1.3, 1.7, 2.15].map((Ft) => (Ft * H) / 2.16);
      (G.forEach((Ft) => K('F', [it, Ft, q], [wt - 0.024, 0.02, Z - 0.012], D, { alb: T })),
        K('F', [it, 0.03, q - 0.01], [wt - 0.03, 0.058, Z - 0.05], P, { alb: [0.03, 0.03, 0.03] }));
      let J = (Ft, Kt) => [_t + 0.02 + Ft * x, G[Kt] + 0.01, x - 0.02, G[Kt + 1] - G[Kt] - 0.02];
      (N(...J(0, 3), q, 1),
        N(...J(2, 2), q, 2),
        N(...J(3, 1), q, 3),
        N(...J(1, 1), q, 5, 0.6),
        N(...J(1, 4), q, 6, 0.7),
        ee(...Vt(J(1, 3)), q, 0.085, 0.23, [0.62, 0.55, 0.46]),
        ee(...Vt(J(3, 3)), q, 0.06, 0.26, [0.1, 0.13, 0.12]),
        ee(...Vt(J(0, 1)), q, 0.1, 0.17, [0.42, 0.22, 0.14]),
        ee(...Vt(J(2, 4)), q, 0.09, 0.14, [0.7, 0.69, 0.66]));
      for (let [Ft, Kt, Bt] of [
        [0, 0, [0.5, 0.42, 0.32]],
        [1, 0, [0.5, 0.42, 0.32]],
        [2, 0, [0.5, 0.42, 0.32]],
        [3, 0, [0.5, 0.42, 0.32]],
      ]) {
        let [Ct, ht, ce] = J(Ft, Kt);
        K('F', [Ct + ce / 2, ht + 0.145, q + 0.01], [ce - 0.05, 0.29, Z - 0.07], i.material({ tex: f(9, 0.5, 0.5, 512), col: Bt, ns: 1 }), {
          alb: Bt,
          rad: 0.015,
          seg: 3,
        });
      }
      let [at, lt, yt] = J(3, 4);
      (K('F', [at + yt / 2, lt + 0.13, q - 0.02], [0.2, 0.25, 0.02], i.material({ col: [0.75, 0.73, 0.69] }), { alb: [0.7, 0.7, 0.66] }),
        K('F', [at + yt / 2, lt + 0.13, q - 0.009], [0.13, 0.17, 0.002], i.material({ col: [0.18, 0.26, 0.3], r: 0.3 }), { proxy: p.length - 1 }));
      let [bt, ut, qt] = J(0, 4);
      [
        [0.3, 0.035, [0.55, 0.5, 0.42]],
        [0.26, 0.03, [0.15, 0.2, 0.28]],
        [0.22, 0.028, [0.6, 0.32, 0.2]],
      ].reduce(
        (Ft, [Kt, Bt, Ct]) => (K('F', [bt + qt / 2, Ft + Bt / 2, q], [Kt, Bt, 0.2], i.material({ col: Ct, r: 0.6 }), { alb: Ct }), Ft + Bt),
        ut,
      );
    } else {
      K('F', [it, H / 2 + 0.03, q - 0.012], [wt, H - 0.06, Z - 0.028], L, { alb: T });
      let G = p.length - 1;
      K('F', [it, 0.03, q - 0.03], [wt - 0.03, 0.058, Z - 0.06], P, { alb: [0.03, 0.03, 0.03] });
      for (let J = 0; J < 4; J++)
        K('F', [_t + 0.01 + (J + 0.5) * x, H / 2 + 0.03, q + Z / 2 - 0.012], [x - 0.005, H - 0.068, 0.02], (J % 3, A), {
          alb: [0.6, 0.585, 0.545],
          rad: 0.002,
        });
      for (let J of [1, 3])
        for (let at of [-1, 1])
          K('F', [_t + 0.01 + J * x + at * 0.022, 1.06, q + Z / 2 + 0.006], [0.012, 0.5, 0.018], i.material({ ...V(1) }), { proxy: G, rad: 0.004 });
    }
  }
  function Vt([F, H, Z, q]) {
    return [F + Z / 2, H];
  }
  function ee(F, H, Z, q, it, x) {
    let T = [
        [0, 0],
        [0.55, 0],
        [0.62, 0.02],
        [0.95, 0.3],
        [1, 0.5],
        [0.86, 0.72],
        [0.5, 0.88],
        [0.42, 0.95],
        [0.47, 1],
        [0.4, 1],
        [0.36, 0.94],
        [0.3, 0.85],
      ].map(([L, A]) => new Vector2(L * q, A * it)),
      D = new LatheGeometry(new SplineCurve(T).getPoints(40), 40);
    (D.translate(F, H, Z), z('F', D, i.material({ col: x, r: 0.42, double: 1 }), gt([F, H + it / 2, Z], [q * 0.95, it, q * 0.95], x)));
  }
  function N(F, H, Z, q, it, x, T = 0.92) {
    let D = seededRandom(x * 991 + 7),
      L = [],
      A = [
        [0.62, 0.57, 0.48],
        [0.7, 0.67, 0.6],
        [0.16, 0.2, 0.24],
        [0.42, 0.2, 0.13],
        [0.28, 0.31, 0.24],
        [0.55, 0.42, 0.24],
        [0.75, 0.73, 0.7],
        [0.1, 0.1, 0.11],
        [0.36, 0.42, 0.46],
      ],
      G = F + 0.01,
      J = 0;
    for (; G < F + Z * T - 0.02;) {
      let at = 0.016 + D() * 0.026,
        lt = Math.min(q - 0.03, 0.19 + D() * 0.11),
        yt = A[Math.floor(D() * A.length)],
        bt = new RoundedBoxGeometry(at - 0.0015, lt, 0.15 + D() * 0.05, 1, 0.002);
      bt.translate(G + at / 2, H + lt / 2, it + 0.02);
      let ut = bt.attributes.position.count,
        qt = new Float32Array(ut * 3);
      for (let Ft = 0; Ft < ut; Ft++) {
        let Kt = bt.attributes.normal.getY(Ft) > 0.9 ? [0.78, 0.74, 0.64] : yt;
        qt.set(Kt, Ft * 3);
      }
      (bt.setAttribute('color', new BufferAttribute(qt, 3)), L.push(bt), (G += at), (J = Math.max(J, lt)));
    }
    z(
      'F',
      mergeGeometries(L),
      i.material({ vcol: 1, r: 0.62 }),
      gt([(F + G) / 2, H + J * 0.46, it + 0.02], [G - F - 0.01, J * 0.92, 0.17], [0.4, 0.36, 0.3]),
    );
  }
  let W = { type: 0, n: 0 },
    et = y.uLP.value,
    dt = y.uLD.value,
    vt = y.uLNr.value,
    Gt = null,
    ve = [1, 0.84, 0.66],
    me = ['N', 'E', 'W', 'S'].slice(0, t.sancas || 0),
    Qt = 0.34,
    Se = u - sh,
    mn = (i.lamp = { value: new Vector3() }),
    yn = (F) => {
      let H = i.material({ col: [0.8, 0.78, 0.74] });
      return ((H.uniforms.uEmis = { value: new Vector3() }), (yn.all ||= []).push([H, F]), H);
    },
    Jn = (F) => me.includes(F),
    an = (F, H) => (F === 'N' || F === 'S' ? [s + (Jn('W') ? H : 0), r - (Jn('E') ? H : 0)] : [a + (Jn('N') ? H : 0), o - (Jn('S') ? H : 0)]);
  for (let F of me) {
    let H = F === 'N' || F === 'S',
      Z = F === 'N' || F === 'W' ? 1 : -1,
      q = F === 'N' ? a : F === 'S' ? o : F === 'W' ? s : r,
      it = 0.018,
      x = i.material({ tex: R, col: [0.86, 0.855, 0.84], ns: 0.3 }),
      T = (L, A, G, J, at) => {
        let lt = (L[0] + L[1]) / 2,
          yt = L[1] - L[0],
          bt = q + Z * (J + at / 2);
        K(F, H ? [lt, A, bt] : [bt, A, lt], H ? [yt, G, at] : [at, G, yt], x, { alb: [0.85, 0.84, 0.82], rad: 0.0015 });
      },
      D = H ? [s, r] : an(F, Qt);
    (T(D, Se, 0.05, 0, Qt - it), T(an(F, Qt - it), Se + 0.015, 0.08, Qt - it, it));
    for (let L of [0, 1])
      if (H || D[L] === [a, o][L]) {
        let A = D[L] + (L ? 0.003 : -0.003),
          G = Math.min(q, q + Z * Qt),
          J = Math.max(q, q + Z * Qt);
        H ? kt(F, [A - 0.0015, Se - 0.025, G], [A + 0.0015, Se + 0.055, J], jt) : kt(F, [G, Se - 0.025, A - 0.0015], [J, Se + 0.055, A + 0.0015], jt);
      }
  }
  if (
    ((y.uNZ.value = t.luz === 'Led' ? me.length : 0),
    me.forEach((F, H) => {
      y.uZ.value[H].set(F === 'E' ? r - 1.5 : s, F === 'S' ? o - 1.5 : a, F === 'W' ? s + 1.5 : r, F === 'N' ? a + 1.5 : o);
    }),
    t.luz === 'Led' && me.length)
  ) {
    W.type = 2;
    let F = yn(9);
    me.forEach((H, Z) => {
      let q = H === 'N' || H === 'S',
        it = an(H, Qt - 0.05),
        x = it[1] - it[0] - 0.02,
        T = H === 'N' || H === 'W' ? 1 : -1,
        D = T * 0.1,
        L = (it[0] + it[1]) / 2,
        A = q ? [L, Se + 0.034, (H === 'N' ? a : o) + D] : [(H === 'W' ? s : r) + D, Se + 0.034, L];
      (et[Z].set(A[0], A[1] + 0.006, A[2], 0),
        dt[Z].set(q ? x / 2 : 0, 0, q ? 0 : x / 2, x * 0.95),
        vt[Z].set(q ? 0 : T * 0.8, 0.6, q ? T * 0.8 : 0).normalize(),
        (et[Z].w = 0.035),
        K(H, A, q ? [x, 0.01, 0.016] : [0.016, 0.01, x], F, { trace: !1 }),
        W.n++);
    });
  } else if (t.luz === 'Led') {
    W.type = 2;
    let F = yn(7),
      H = n > 4.4 ? 3 : 2,
      Z = e * 0.68;
    for (let q = 0; q < H; q++) {
      let it = a + (n * (q + 0.5)) / H,
        x = t.falso ? u : u - 0.037;
      (t.falso || K('C', [0, u - 0.006, it], [Z + 0.01, 0.012, 0.034], i.material({ col: [0.8, 0.8, 0.79], r: 0.4 }), { trace: !1 }),
        K('C', [0, t.falso ? u + 0.001 : u - 0.024, it], [Z, t.falso ? 0.006 : 0.026, t.falso ? 0.035 : 0.03], F, {
          trace: !1,
          rad: t.falso ? 0.001 : 0.008,
          seg: 4,
        }),
        et[q].set(0, x - 0.008, it, 0),
        dt[q].set(Z / 2, 0, 0, Z * 0.95),
        vt[q].set(0, -1, 0),
        W.n++);
    }
  } else if (t.luz === 'Focos') {
    W.type = 1;
    let F = Math.max(2, Math.min(4, Math.round(e / 1.55))),
      H = Math.max(2, Math.min(3, Math.round(n / 1.55))),
      Z = yn(16);
    for (let q = 0; q < F; q++)
      for (let it = 0; it < H; it++) {
        let x = s + (e * (q + 0.5)) / F,
          T = a + (n * (it + 0.5)) / H,
          D = t.falso ? u : u - 0.1;
        if (t.falso) {
          let A = new RingGeometry(0.034, 0.046, 40);
          (A.rotateX(Math.PI / 2), A.translate(x, u - 0.002, T), z('C', A, i.material({ col: [0.82, 0.82, 0.81], r: 0.3 })));
        } else {
          let A = new CylinderGeometry(0.042, 0.042, 0.1, 36, 1);
          (A.translate(x, u - 0.05, T), z('C', A, P));
        }
        let L = new CircleGeometry((t.falso, 0.034), 32);
        (L.rotateX(Math.PI / 2),
          L.translate(x, D - (t.falso ? 0.001 : 0.0012), T),
          z('C', L, Z),
          et[W.n].set(x, D - 0.01, T, 0.03),
          dt[W.n].set(0, 0, 0, 1),
          W.n++);
      }
  } else {
    ((W.type = 0), (W.n = 1));
    let F = u - 0.42,
      H = new CylinderGeometry(0.0025, 0.0025, 0.34, 8);
    (H.translate(0, u - 0.17, 0), z('C', H, P));
    let Z = new CylinderGeometry(0.018, 0.016, 0.06, 20);
    (Z.translate(0, F + 0.075, 0), z('C', Z, P));
    let q = new SphereGeometry(0.036, 24, 18);
    (q.translate(0, F + 0.02, 0), z('C', q, yn(12)), et[0].set(0, F, 0, 0.04), dt[0].set(0, 0, 0, 1));
  }
  let es = dt.slice(0, W.n).reduce((F, H) => F + H.w, 0),
    Is = ((W.type === 2 ? (me.length ? 3.3 : 1.15) : W.type === 1 ? 2.7 : 3.2) * t.area) / (W.type === 0 ? 10 : 1) / Math.max(es, 0.001);
  ((y.uLT.value = W.type), (y.uLN.value = W.n));
  let yi = y.uRoomAlb.value,
    Kn = C;
  ([Kn, Kn, b[2], t.teto ? [0.85, 0.845, 0.83] : [0.79, 0.78, 0.755], Kn, Kn].forEach((F, H) => yi[H].set(...F)),
    y.uBandAlb.value.set(...U),
    (y.uBandH.value = Pt),
    y.uWin.value.copy(Lt),
    y.uDoor.value.copy(w),
    i.g.uPC.value.set(0, 1.25, 0),
    i.setup(p, { floor: 74, wall: 46, ceil: 42, box: 46 }));
  let ns = c;
  return {
    root: c,
    grp: h,
    caps,
    poche: le,
    W: e,
    D: n,
    Hc: u,
    win: g,
    door: m,
    tvx: Xt,
    est: j ? (_t + ft) / 2 : 0,
    lit: yn.all || [],
    flux: Is,
    warm: ve,
    used: l,
    dispose() {
      c.traverse((F) => {
        F.isMesh && (F.geometry.dispose(), F.material.dispose());
      });
    },
  };
}
var clamp = (i, t, e) => Math.min(e, Math.max(t, i)),
  lerp = (i, t, e) => i + (t - i) * e,
  RoomViewer = class {
    constructor(t) {
      ((this.c = t),
        (this.E = new RoomRenderer(t)),
        (this.cam = new PerspectiveCamera(46, 1, 0.04, 80)),
        (this.mode = 'maquete'),
        (this.focus = 'geral'),
        (this.cur = null),
        (this.off = { az: 0, el: 0, z: 1 }),
        (this.dirty = !0),
        (this.dpr = Math.min(devicePixelRatio || 1, 2)),
        (this.E.onProbe = (n) => {
          for (let s in this.room.grp) {
            let r = this.room.grp[s];
            n && ((r.visible = !0), (r.scale.y = 1), (r.position.y = 0));
          }
          (!n && this.vis && this.pose(0), this.room.root.updateMatrixWorld(!0));
        }),
        this.input(),
        (this.ro = new ResizeObserver(() => this.resize())),
        this.ro.observe(t.parentElement),
        this.resize(),
        (this.last = 0),
        (this.slow = 0));
      let e = (n) => {
        ((this.raf = requestAnimationFrame(e)), this.tick(n));
      };
      ((this.loop = e),
        t.addEventListener('webglcontextlost', (n) => {
          (n.preventDefault(), this.onLost?.());
        }));
    }
    dispose() {
      cancelAnimationFrame(this.raf);
      this.ro.disconnect();
      this.onLost = this.onFrame = null;
      this.room?.dispose();
      this.E.r.dispose();
      this.E.r.forceContextLoss();
    }
    start() {
      this.raf = requestAnimationFrame(this.loop);
    }
    resize() {
      let t = this.c.parentElement.getBoundingClientRect();
      ((this.w = Math.max(2, t.width)),
        (this.h = Math.max(2, t.height)),
        this.E.r.setPixelRatio(this.dpr),
        this.E.r.setSize(this.w, this.h, !1),
        (this.cam.aspect = this.w / this.h),
        (this.dirty = !0));
    }
    build(t, e = 3) {
      let n = this.room;
      (n && (this.E.scene.remove(n.root), n.dispose()),
        (this.room = buildRoom(this.E, t)),
        this.E.scene.add(this.room.root),
        this.E.dropTextures(this.room.used),
        this.light());
      for (let s = 0; s < e; s++) this.E.step(!0);
      this.dirty = !0;
    }
    light() {
      let t = this.E.tu,
        e = this.room,
        off = t.uLT.value === 0;
      t.uSun.value.set(12.5, 10.6, 8.2);
      t.uSky.value.set(5, 5.35, 5.6);
      t.uLC.value.set(...e.warm).multiplyScalar(off ? 0 : e.flux * 1.04);
      t.uFill.value.setScalar(0.14);
      t.uHall.value.set(0.34, 0.31, 0.27).multiplyScalar(0.8);
      this.E.pg.uHallC.value.setRGB(0.62, 0.57, 0.5).multiplyScalar(1.1);
      this.E.pg.uGain.value = 1.5;
      for (let [o, c] of e.lit) o.uniforms.uEmis.value.set(...e.warm).multiplyScalar(off ? 0 : c * 0.45);
    }
    view() {
      let { W: t, D: e, Hc: n, door: s, tvx: r, est: a } = this.room,
        o = e / 2,
        c = t / 2,
        h = (f, u, g = 46) => ({ p: f, t: u, f: g }),
        l;
      if (this.mode === 'maquete') return this.maq(this.focus);
      switch (this.focus) {
        case 'piso':
          l = h([t * 0.16, 1.95, o + 0.55], [-t * 0.06, 0.15, -e * 0.22], 56);
          break;
        case 'rodape':
          l = h([-c * 0.1, 0.62, d(0.05)], [-c + 0.15, 0.22, -o + 0.1], 46);
          break;
        case 'paredes':
          l = h([t * 0.33, 1.45, o + 0.55], [-t * 0.1, 1.15, -o], 56);
          break;
        case 'eletrica':
          l = h([r + t * 0.16, 1.35, o * 0.95], [r - 0.1, 0.92, -o], 48);
          break;
        case 'porta':
          l = h([-c * 0.55, 1.42, -o * 0.35], [c, 1.05, s.z0 + 0.3], 50);
          break;
        case 'teto':
          l = h([t * 0.3, 1.05, o + 0.4], [-t * 0.08, 1.95, -o], 60);
          break;
        case 'movel':
          l = h([(a || 0) + (a ? -t * 0.22 : t * 0.2), 1.4, o * 0.9], [a ? a - 0.12 : 0, a ? 1.05 : 0.82, -o], 50);
          break;
        default:
          l = h([t * 0.37, 1.5, o + 0.55], [-t * 0.1, 1.08, -o], 56);
      }
      function d(f) {
        return -o + e * (0.45 + f);
      }
      return this.sph(l);
    }
    sph(t) {
      let e = clamp(1.25 / this.cam.aspect, 1, 1.75),
        n = new Vector3(...t.p).sub(new Vector3(...t.t)),
        s = n.length() * (1 + (e - 1) * 0.75);
      return { az: Math.atan2(n.x, n.z), el: Math.asin(n.y / n.length()), r: s, t: new Vector3(...t.t), f: t.f + (e - 1) * 9 };
    }
    orb(t, e, n, s, r = 0, a = 0) {
      let o = Math.max(7.5, this.room.W * 1.9),
        c = Math.PI / 180;
      return { az: t * c, el: e * c, r: o, t: new Vector3(...n), f: (2 * Math.atan(Math.max(s, r / this.cam.aspect) / 2 / o)) / c, hold: a };
    }
    low(t, e, n, s = 0) {
      return { ...this.sph({ p: t, t: e, f: n }), hold: s };
    }
    maq(t) {
      let { W: e, D: n, tvx: s, est: r } = this.room,
        a = n / 2,
        o = e / 2;
      switch (t) {
        case 'rodape':
          return this.orb(38, 30, [-o * 0.3, 0.55, -a * 0.3], 3.3, 4.2);
        case 'paredes':
          return this.orb(32, 24, [-e * 0.04, 1.15, -a * 0.5], 3.9, e * 1.22);
        case 'eletrica':
          return this.orb(24, 18, [s * 0.8, 1.15, -a * 0.8], 3.6, e * 0.98);
        case 'porta':
          return this.orb(-50, 26, [o * 0.55, 1.05, n * 0.08], 4, 4.6);
        case 'teto':
          return this.low([e * 0.34, 0.42, a + 2.5], [-e * 0.04, 1.62, -n * 0.1], 50);
        case 'movel':
          return this.orb(26, 20, [r ? r * 0.5 : 0, r ? 1.2 : 1.1, -a * 0.7], 3.7, e * 0.98);
        default:
          return this.sph({ p: [e * 0.66, ceilingHeight * 0.55 + e * 0.92, n * 0.55 + e * 0.92], t: [-e * 0.02, 0.62, n * 0.02], f: 40 });
      }
    }
    maqShots(t, e, n) {
      let { W: s, D: r, Hc: a, door: o, tvx: c, est: h } = this.room,
        l = r / 2,
        d = s / 2,
        f = !!e,
        u = { ...this.maq(this.focus), hold: 0 },
        g = (...m) => this.orb(...m),
        v = (...m) => this.low(...m);
      switch (t) {
        case 'pt':
          return [g(36, 27, [-s * 0.08, 0, -r * 0.02], 1.7, 2.2, 0.8), u];
        case 'rm':
          return [g(40, 20, [-d + 0.35, 0.14, -l + 0.2], 0.85, 1.1, 1), u];
        case 'rt':
          return [g(30, 13, [-d * 0.25, 1.3, -l], 1.7, 2.2, 0.9), u];
        case 'ele':
          return f ? [g(27, 12, [c - 0.62, 0.58, -l], 1.15, 1.5, 0.9), u] : [u];
        case 'por':
          return f ? [g(-60, 12, [d, 1.02, o.z0 + 0.28], 1, 1.2, 0.9), u] : [u];
        case 'tf':
          return f ? [v([d * 0.75, 1.9, l + 2.1], [d * 0.25, 2.52, l], 30, 1.1), u] : [u];
        case 'san':
          return [
            [u],
            [v([0.7, 0.75, l + 1.9], [-0.2, a - 0.12, -l + 0.2], 27, 0.9), u],
            [v([-s * 0.25, 0.75, l + 1.9], [d - 0.35, a - 0.12, -l + 0.35], 28, 0.9), v([-s * 0.32, 0.42, l + 2.5], [s * 0.06, 1.62, -r * 0.1], 50)],
            [v([s * 0.25, 0.75, l + 1.9], [-d + 0.35, a - 0.12, -l + 0.35], 28, 0.9), v([0, 0.42, l + 2.8], [0, 1.6, -r * 0.1], 52)],
            [v([0.6, 0.75, -l - 1.9], [-0.2, a - 0.12, l - 0.2], 27, 0.9), v([s * 0.1, 0.42, -l - 2.8], [0, 1.6, r * 0.1], 52)],
          ][e || 0];
        case 'luz':
          return [
            n.sancas && e === 'Led'
              ? v([0.8, 0.75, l + 1.8], [-0.2, a - 0.05, -l + 0.4], 30, 1)
              : v([s * 0.15, 0.75, l + 1.8], [-s * 0.22, a, -r * 0.22], 27, 1),
            u,
          ];
        case 'mt':
          return [h ? g(24, 11, [h - 0.1, 1.35, -l + 0.2], 1.35, 1.8, 0.9) : g(30, 13, [0.25, 0.36, -l + 0.3], 1, 1.7, 0.9), u];
        default:
          return [u];
      }
    }
    shots(t, e, n) {
      let { W: s, D: r, Hc: a, door: o, tvx: c, est: h } = this.room,
        l = r / 2,
        d = s / 2,
        f = (m, p, y = 46, b = 0) => ({ ...this.sph({ p: m, t: p, f: y }), hold: b }),
        u = () => ({ ...this.view(), hold: 0 });
      if (this.mode === 'maquete') return this.maqShots(t, e, n);
      let g = !!e,
        v = f([s * 0.35, 1.32, l + 0.5], [-s * 0.08, 1.5, -l], 62);
      switch (t) {
        case 'pt':
          return [f([s * 0.1, 0.6, l * 0.62], [-s * 0.2, 0, -l * 0.3], 46, 0.7), u()];
        case 'rm':
          return [f([-d + 1.05, 0.36, -l + 1.1], [-d + 0.1, 0.07, -l + 0.05], 40, 1), u()];
        case 'rt':
          return [f([d * 0.62, 1.2, -l + 1.05], [-d * 0.05, 1.35, -l], 46, 0.9), u()];
        case 'ele':
          return g ? [f([c - 0.15, 0.72, -l + 1.3], [c - 0.72, 0.5, -l], 46, 0.9), u()] : [u()];
        case 'por':
          return g ? [f([d - 1, 1.28, o.z0 - 0.42], [d, 1.04, o.z0 + 0.2], 42, 0.9), u()] : [u()];
        case 'tf':
          return g ? [f([-d + 1.35, 1.62, -l + 1.5], [-d + 0.1, a - 0.02, -l + 0.1], 46, 0.9), u()] : [u()];
        case 'san':
          return [
            [u()],
            [f([0.45, 1.62, -l + 1.55], [-0.25, a - 0.08, -l + 0.2], 46, 0.9), u()],
            [f([d - 1.75, 1.6, -l + 1.7], [d - 0.2, a - 0.1, -l + 0.2], 48, 0.9), f([-s * 0.3, 1.05, l + 0.3], [s * 0.2, 1.95, -l], 60)],
            [f([-d + 1.75, 1.6, -l + 1.7], [-d + 0.2, a - 0.1, -l + 0.2], 48, 0.9), f([0, 1, l + 0.45], [0, 1.98, -l], 62)],
            [f([0.3, 1.55, l - 1.7], [-0.25, a - 0.1, l - 0.2], 48, 0.9), f([s * 0.06, 0.95, -l + 0.3], [-s * 0.04, 1.95, l], 62)],
          ][e || 0];
        case 'luz':
          return [
            n.sancas && e === 'Led'
              ? f([0.55, 1.58, -l + 1.75], [-0.2, a - 0.06, -l + 0.25], 48, 1)
              : f([s * 0.02, 1.42, r * 0.16], [-s * 0.26, a, -r * 0.25], 46, 1),
            v,
          ];
        case 'mt': {
          let m = Math.min(2.2, s - 0.8);
          return h
            ? [f([h - 1.25, 1.52, -l + 1.6], [h - 0.05, 1.3, -l + 0.2], 46, 0.9), u()]
            : [f([m * 0.5 + 0.15, 0.86, -l + 1.65], [m * 0.1, 0.36, -l + 0.3], 42, 0.9), u()];
        }
        default:
          return [u()];
      }
    }
    play(t, e) {
      matchMedia('(prefers-reduced-motion:reduce)').matches && (t = t.slice(-1));
      let n = this.cur,
        s = this.sm;
      (n && s && ((n.az += s.az), (n.el += s.el), (n.r *= s.z)),
        (this.sm = { az: 0, el: 0, z: 1 }),
        (this.off = { az: 0, el: 0, z: 1 }),
        (this.path = t.slice()),
        (this.quick = e),
        (this.leg = null),
        (this.dirty = !0));
    }
    go(t, e) {
      (t && (this.focus = t), e && (this.mode = e), this.room && this.play([this.view()]));
    }
    show(t, e, n, s) {
      this.room && this.play(this.shots(t, e, n), s);
    }
    grab() {
      (!this.leg && !this.path?.length) || ((this.path = []), (this.leg = null), (this.off = { az: 0, el: 0, z: 1 }));
    }
    jump() {
      let t = this.path?.at(-1);
      (t && (this.cur = { ...t, t: t.t.clone() }), (this.path = []), (this.leg = null), (this.dirty = !0));
    }
    input() {
      let t = this.c,
        e = new Map(),
        n = 0;
      t.addEventListener('pointerdown', (r) => {
        (t.setPointerCapture(r.pointerId), e.set(r.pointerId, [r.clientX, r.clientY]), (n = 0), this.grab());
      });
      let s = (r) => {
        (e.delete(r.pointerId), (n = 0));
      };
      (t.addEventListener('pointerup', s),
        t.addEventListener('pointercancel', s),
        t.addEventListener('pointermove', (r) => {
          let a = e.get(r.pointerId);
          if (!a) return;
          let o = r.clientX - a[0],
            c = r.clientY - a[1];
          if ((e.set(r.pointerId, [r.clientX, r.clientY]), e.size === 1)) ((this.off.az -= o * 0.0052), (this.off.el += c * 0.0042));
          else {
            let [h, l] = [...e.values()],
              d = Math.hypot(h[0] - l[0], h[1] - l[1]);
            (n && (this.off.z = clamp((this.off.z * n) / d, 0.45, 1.8)), (n = d));
          }
          this.dirty = !0;
        }),
        t.addEventListener(
          'wheel',
          (r) => {
            (r.preventDefault(), this.grab(), (this.off.z = clamp(this.off.z * Math.exp(r.deltaY * 0.0011), 0.45, 1.8)), (this.dirty = !0));
          },
          { passive: !1 },
        ),
        t.addEventListener('keydown', (r) => {
          /^Arrow|^[-+=]$/.test(r.key) && this.grab();
          let a = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[r.key];
          if (a) ((this.off.az += a[0]), (this.off.el += a[1]));
          else if (r.key === '+' || r.key === '=') this.off.z = clamp(this.off.z * 0.9, 0.45, 1.8);
          else if (r.key === '-') this.off.z = clamp(this.off.z * 1.1, 0.45, 1.8);
          else return;
          (r.preventDefault(), (this.dirty = !0));
        }));
    }
    camera(t) {
      if (!this.cur) {
        let g = this.path?.at(-1) || this.view();
        ((this.cur = { ...g, t: g.t.clone() }), (this.path = []), (this.leg = null));
      }
      let e = this.cur,
        n = !1;
      if (!this.leg && this.path?.length) {
        let g = this.path.shift(),
          v = { ...e, t: e.t.clone() },
          m = (g.az - v.az) % (Math.PI * 2);
        (m > Math.PI && (m -= Math.PI * 2), m < -Math.PI && (m += Math.PI * 2));
        let p = Math.abs(m) * 1.3 + Math.abs(g.el - v.el) + Math.abs(g.r - v.r) * 0.35 + g.t.distanceTo(v.t) * 0.5;
        this.leg = { fr: v, to: g, da: m, k: 0, T: this.quick ? 0.45 : clamp(0.75 + p * 0.32, 0.8, 1.8), wait: g.hold || 0 };
      }
      let s = this.leg;
      if (s)
        if (((n = !0), s.k < 1)) {
          s.k = Math.min(1, s.k + t / 1e3 / s.T);
          let g = s.k,
            v = this.quick ? 1 - (1 - g) ** 3 : g < 0.5 ? 4 * g ** 3 : 1 - (2 - 2 * g) ** 3 / 2;
          ((e.az = s.fr.az + s.da * v),
            (e.el = lerp(s.fr.el, s.to.el, v)),
            (e.r = lerp(s.fr.r, s.to.r, v)),
            (e.f = lerp(s.fr.f, s.to.f, v)),
            e.t.lerpVectors(s.fr.t, s.to.t, v));
        } else (s.wait -= t / 1e3) <= 0 && ((this.leg = null), (n = !!this.path.length));
      this.off.el = clamp(e.el + this.off.el, this.mode === 'maquete' ? Math.min(e.el, -0.3) : -1.2, 1.45) - e.el;
      let r = (this.sm ||= { az: 0, el: 0, z: 1 }),
        a = 1 - Math.exp(-t * 0.018);
      for (let g in r) ((r[g] = lerp(r[g], this.off[g], a)), Math.abs(r[g] - this.off[g]) > 6e-4 ? (n = !0) : (r[g] = this.off[g]));
      let o = { az: e.az + r.az, el: e.el + r.el, r: e.r * r.z, f: e.f, t: e.t },
        c = this.cam.position;
      (c
        .set(Math.sin(o.az) * Math.cos(o.el), Math.sin(o.el), Math.cos(o.az) * Math.cos(o.el))
        .multiplyScalar(o.r)
        .add(o.t),
        c.y < 0.12 && (c.y = 0.12),
        (this.cam.near = this.mode === 'maquete' ? o.r * 0.1 : 0.04),
        (this.cam.fov = o.f));
      let h = this.mode === 'maquete' && this.h < 450 ? 14 : 0;
      (h ? this.cam.setViewOffset(this.w, this.h, 0, h, this.w, this.h) : this.cam.clearViewOffset(),
        this.cam.updateProjectionMatrix(),
        this.cam.lookAt(o.t),
        this.cam.updateMatrixWorld());
      let { W: l, D: d, Hc: f } = this.room;
      this.vis = { N: c.z > -d / 2, S: c.z < d / 2, W: c.x > -l / 2, E: c.x < l / 2, C: c.y < f, F: !0 };
      let u = this.vis;
      return ((u.NW = u.N && u.W), (u.NE = u.N && u.E), (u.SW = u.S && u.W), (u.SE = u.S && u.E), this.pose(t) && (n = !0), n);
    }
    pose(t) {
      let e = (this.k ||= {}),
        n = this.mode !== 'maquete' || t >= 900 || (!e.N && e.N !== 0),
        s = !1;
      for (let r in this.vis) {
        let a = this.vis[r] ? 1 : 0,
          o = n ? a : (e[r] ?? a);
        (o !== a && ((o = a ? Math.min(1, o + t / 520) : Math.max(0, o - t / 380)), (s = !0)), (e[r] = o));
        let c = o * o * (3 - 2 * o),
          h = this.room.grp[r];
        ((h.visible = o > 0.01), r === 'C' ? (h.position.y = (1 - c) * 1.1) : r !== 'F' && (h.scale.y = Math.max(0.001, c)));
      }
      for (let [cap, side] of this.room.caps) cap.visible = e[side] < 1;
      return s;
    }
    render() {
      (this.E.filter(),
        (this.E.r.toneMappingExposure = 0.96),
        this.E.r.setRenderTarget(null),
        this.E.r.setClearColor(BACKGROUND, 1),
        this.E.r.clear(),
        this.E.r.render(this.E.scene, this.cam),
        this.onFrame?.(this.cam, this.w, this.h));
    }
    tick(t) {
      if (!this.room) return;
      let e = Math.min(100, t - this.last || 16);
      this.last = t;
      let n = this.E,
        s = !1;
      n.done ||
        (e > 34 ? this.slow++ : e < 21 && this.slow--,
        this.slow > 5
          ? ((n.slices = Math.min(10, n.slices + 1)), (this.slow = 0), n.slices >= 8 && this.dpr > 1.25 && ((this.dpr = 1.25), this.resize()))
          : this.slow < -24 && ((n.slices = Math.max(1, n.slices - 1)), (this.slow = 0)),
        (n.hold = this.moving && !!n.env),
        (this.moving && e > 26 && (this.alt = !this.alt)) || (s = n.step()));
      let r = n.passes < 60 || n.passes % 4 === 0;
      (this.dirty || (s && r) || this.moving) && ((this.moving = this.camera(e)), (this.dirty = !1), this.render());
    }
  };

export { RoomViewer };
