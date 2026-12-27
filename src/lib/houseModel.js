import imagemReserva from '../assets/maquete-apartamento.webp';

export function mountHouseModel(casa){
/* ===== AJUSTES RÁPIDOS ===== */
var CICLO   = 22;      // segundos de cada abrir + fechar (a casa roda meia volta)
var MONTAGEM= 1;       // 1 = monta-se uma vez ao início; 0 = começa já montada
var LARANJA = '#d97742';
var ANGULO  = 37;      // inclinação da câmara, em graus
var CORTE   = .30;     // altura das paredes da frente com a casa aberta (1 = não baixam)
var LUZ     = 1;       // sol dentro de casa (0 = sem luz)
var FOCOS   = 1;       // candeeiros (0 = apagados)
var NOITE   = 1;       // 1 = alterna dia e noite a cada abertura; 0 = sempre de dia

/* ===== CORES ===== */
function hex(h){return [1,3,5].map(function(i){return parseInt(h.substr(i,2),16)/255;});}
var OR=hex(LARANJA), PAPEL=hex('#fdfbf7'), MOVEL=hex('#f7f2e9'), TECIDO=hex('#efe8db'),
    CHAO=hex('#fbf8f2'), TAPETE=hex('#efe7d8'), TINTA=hex('#1b1a17'), ESCURO=hex('#37332d'),
    L_PAR=hex('#1b1a17'), L_MOV=hex('#6b645a'), L_FINA=hex('#a59c8e'), VERDE=hex('#e6e0d0');
var E_PAR=1.55, E_MOV=.85, E_FINA=.7;

/* ===== GEOMETRIA =====
   IT = [centro x, centro y, ordem, tipo]. Tipo: -1 fixo; 0 parede interior;
   1 frente, 2 direita, 3 trás, 4 esquerda; 9 peça de mobiliário */
var V=[], L=[], G=[], g=0, pes=[[],[],[]], IT=[0,0,0,-1], NI=[0,0,0], NV=16, NL=26, NG=9;
var H=58, ST=7, T=8;
function sub(a,b){return[a[0]-b[0],a[1]-b[1],a[2]-b[2]];}
function cross(a,b){return[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
function norm(a){var l=Math.hypot(a[0],a[1],a[2])||1;return[a[0]/l,a[1]/l,a[2]/l];}
function add(a,b){return[a[0]+b[0],a[1]+b[1],a[2]+b[2]];}
function com(it,f){var o=IT;IT=it;f();IT=o;}
function zona(z){return[0,0,0,z];}
function vert(p,n,c,ao,k){V.push(p[0],p[1],p[2],n[0],n[1],n[2],c[0],c[1],c[2],ao,g,k||0,IT[0],IT[1],IT[2],IT[3]);}
function tri(a,b,c,na,nb,nc,col,oa,ob,oc,k){vert(a,na,col,oa,k);vert(b,nb,col,ob,k);vert(c,nc,col,oc,k);}
/* tipo: 0 aresta viva, 1 só silhueta, 2 sempre, 3 tracejada. za, zb: zona de cada ponta; zc: só se vê acima dessa zona */
function line(a,b,n1,n2,w,c,tipo,ga,gb,za,zb,zc){
  var m=IT[3]===9?-1:IT[3];
  L.push(a[0],a[1],a[2],ga==null?g:ga,b[0],b[1],b[2],gb==null?g:gb,
         n1[0],n1[1],n1[2],n2[0],n2[1],n2[2],w,tipo||0,c[0],c[1],c[2],
         IT[0],IT[1],IT[2],IT[3]===9?9:0,za==null?m:za,zb==null?m:zb,zc==null?-1:zc);
}
function pane(a,b,z0,z1,z){com(zona(z||0),function(){
  var p=[[a[0],a[1],z0],[b[0],b[1],z0],[b[0],b[1],z1],[a[0],a[1],z1]];
  [0,1,2,0,2,3].forEach(function(i){G.push(p[i][0],p[i][1],p[i][2],g,0,0,0,0,z||0);});
  var u=[0,0,1];line(p[3],p[2],u,u,.9,L_MOV,2);line(p[0],p[1],u,u,.9,OR,2);});}
function aresta(a,b,z){com(zona(z),function(){line(a,b,[0,0,1],[0,0,1],.9,L_MOV,2);});}
/* União de retângulos extrudida. o.dono(x,y) divide a peça em zonas que podem ter alturas
   diferentes; as juntas entre zonas só ganham traço quando as alturas divergem */
function extrude(on,off,h0,h1,o){
  o=o||{};var col=o.col||PAPEL,lc=o.lc||L_PAR,lw=o.lw||E_PAR,
      M=o.map||function(u,v,h){return[u,v,h];};
  var N=function(u,v,h){return sub(M(u,v,h),M(0,0,0));};
  var xs=[],ys=[];on.concat(off,o.grelha||[]).forEach(function(r){xs.push(r[0],r[2]);ys.push(r[1],r[3]);});
  function uq(a){return a.sort(function(p,q){return p-q;}).filter(function(v,i){return !i||v-a[i-1]>1e-6;});}
  xs=uq(xs.slice());ys=uq(ys.slice());
  function dentro(R,x,y){return R.some(function(r){return x>r[0]&&x<r[2]&&y>r[1]&&y<r[3];});}
  var nx=xs.length-1,ny=ys.length-1,C=[],i,j;
  for(i=0;i<nx;i++){C[i]=[];for(j=0;j<ny;j++){var mx=(xs[i]+xs[i+1])/2,my=(ys[j]+ys[j+1])/2;
    C[i][j]=dentro(on,mx,my)&&!dentro(off,mx,my)?(o.dono?o.dono(mx,my):IT[3]):null;}}
  function at(i,j){return i>=0&&j>=0&&i<nx&&j<ny?C[i][j]:null;}
  var up=N(0,0,1),dn=N(0,0,-1);
  function em(z,f){if(!o.dono)f();else com(zona(z),f);}
  function quad(a,b,c,d,n,oa,ob){
    var f=cross(sub(b,a),sub(c,a)),ok=f[0]*n[0]+f[1]*n[1]+f[2]*n[2]>0;
    if(ok){tri(a,b,c,n,n,n,col,oa,oa,ob,o.k);tri(a,c,d,n,n,n,col,oa,ob,ob,o.k);}
    else{tri(a,c,b,n,n,n,col,oa,ob,oa,o.k);tri(a,d,c,n,n,n,col,oa,ob,ob,o.k);}
  }
  for(i=0;i<nx;i++)for(j=0;j<ny;j++)if(C[i][j]!==null)em(C[i][j],function(){
    quad(M(xs[i],ys[j],h1),M(xs[i+1],ys[j],h1),M(xs[i+1],ys[j+1],h1),M(xs[i],ys[j+1],h1),up,0,0);
    if(o.map)quad(M(xs[i],ys[j],h0),M(xs[i+1],ys[j],h0),M(xs[i+1],ys[j+1],h0),M(xs[i],ys[j+1],h0),dn,0,0);
    if(o.pe)pes[g].push({p:[[xs[i],ys[j]],[xs[i+1],ys[j]],[xs[i+1],ys[j+1]],[xs[i],ys[j+1]]],d:-1});
  });
  var ab=o.ao==null?1:o.ao;
  function lado(hor,s){               // percorre todas as arestas com a mesma orientação
    var A=hor?ny:nx,B=hor?nx:ny,n=hor?N(0,s,0):N(s,0,0);
    for(var a=0;a<=A;a++){var ini=null,za=null,zc=null;for(var b=0;b<=B;b++){
      var me=null,ou=null;
      if(b<B){me=hor?at(b,s>0?a-1:a):at(s>0?a-1:a,b);ou=hor?at(b,s>0?a:a-1):at(s>0?a:a-1,b);if(me===ou)me=null;}
      var P=function(q,h){return hor?M(xs[q],ys[a],h):M(xs[a],ys[q],h);};
      if(ini!==null&&(me===null||me!==za||ou!==zc)){(function(i0,i1,z,c){em(z,function(){
        if(c===null){line(P(i0,h1),P(i1,h1),n,up,lw,lc);line(P(i0,h0),P(i1,h0),n,dn,lw,lc);}
        else line(P(i0,h1),P(i1,h1),n,up,lw,lc,0,null,null,z,z,c);});})(ini,b,za,zc);ini=null;}
      if(me!==null){em(me,function(){quad(P(b,h0),P(b+1,h0),P(b+1,h1),P(b,h1),n,ab,0);});if(ini===null){ini=b;za=me;zc=ou;}}
    }}
  }
  lado(0,1);lado(0,-1);lado(1,1);lado(1,-1);
  function canto(c){var t=c.filter(function(v){return v;}).length;return t===1||t===3||(t===2&&c[0]===c[2]);}
  for(i=0;i<=nx;i++)for(j=0;j<=ny;j++){
    var q=[at(i-1,j-1),at(i,j-1),at(i,j),at(i-1,j)],zs=q.filter(function(v,k){return v!==null&&q.indexOf(v)===k;});
    if(!zs.length)continue;var todo=canto(q.map(function(v){return v!==null;}));
    var a=M(xs[i],ys[j],h0),b=M(xs[i],ys[j],h1),u=[0,0,1];
    zs.forEach(function(z){if(!canto(q.map(function(v){return v===z;})))return;em(z,function(){
      if(zs.length===1||todo)line(a,b,u,u,lw,lc,2);
      else zs.forEach(function(w){if(w!==z)line(b,b,u,u,lw,lc,2,null,null,w,z,w);});});});
  }
}
/* Sólidos por anéis */
var X=[0,0,0],XC=[1,0],FZ=null;
function pos(x,y,rot,z,f){var a=(rot||0)*Math.PI/180,ox=X,oc=XC,oi=IT;
  if(IT[3]===-1&&g<2)IT=FZ!==null?zona(FZ):[x,y,NI[g]++,9];
  X=[x,y,z||0];XC=[Math.cos(a),Math.sin(a)];f();X=ox;XC=oc;IT=oi;}
function W(p){return[X[0]+p[0]*XC[0]-p[1]*XC[1],X[1]+p[0]*XC[1]+p[1]*XC[0],X[2]+p[2]];}
function loft(R,o){
  o=o||{};var col=o.col||MOVEL,lc=o.lc||L_MOV,lw=o.lw||E_MOV,n=R[0].p.length,m=R.length,k,i,F=[];
  var P=R.map(function(r){return r.p.map(function(q){return W([q[0],q[1],r.z]);});});
  if(R[0].z+X[2]<4&&!o.semPe)pes[g].push({p:P[0].map(function(q){return[q[0],q[1]];}),d:IT[3]===9?IT[2]:-1});
  for(k=0;k<m-1;k++){F[k]=[];for(i=0;i<n;i++){var j=(i+1)%n,a=P[k][i],b=P[k][j],c=P[k+1][j],d=P[k+1][i];
    F[k][i]=norm(add(cross(sub(b,a),sub(c,a)),cross(sub(c,a),sub(d,a))));}}
  function vivo(i){return R[0].p[i].v;}
  function nv(k,i,f,ring){                // normal suavizada nos cantos redondos
    var s=F[k][f];
    if(!vivo(i)){s=add(F[k][(i+n-1)%n],F[k][i]);}
    if(o.bola){var q=ring===k?k-1:k+1;if(q>=0&&q<m-1)s=add(norm(s),norm(add(F[q][(i+n-1)%n],F[q][i])));}
    return norm(s);
  }
  var z0=R[0].z;
  for(k=0;k<m-1;k++)for(i=0;i<n;i++){j=(i+1)%n;
    var A=P[k][i],B=P[k][j],C=P[k+1][j],D=P[k+1][i],oa=k===0&&!o.semPe?.8:0;
    tri(A,B,C,nv(k,i,i,k),nv(k,j,i,k),nv(k,j,i,k+1),col,oa,oa,0,o.k);
    tri(A,C,D,nv(k,i,i,k),nv(k,j,i,k+1),nv(k,i,i,k+1),col,oa,0,0,o.k);
    line(P[k][i],P[k+1][i],F[k][(i+n-1)%n],F[k][i],lw,lc,vivo(i)?0:1);
  }
  var up=[0,0,1],dn=[0,0,-1];
  for(k=0;k<m;k++)for(i=0;i<n;i++){j=(i+1)%n;
    var n1=k?F[k-1][i]:dn,n2=k<m-1?F[k][i]:up;
    if(R[k].s===2)continue;
    line(P[k][i],P[k][j],n1,n2,lw,lc,R[k].s?1:0);
  }
  if(!o.aberto)for(i=1;i<n-1;i++)tri(P[m-1][0],P[m-1][i],P[m-1][i+1],up,up,up,o.topo||col,0,0,0,o.k);
}
function rr(w,d,r,cx,cy){                // retângulo, r = raio dos cantos
  cx=cx||0;cy=cy||0;w/=2;d/=2;var p=[],s=r>4?6:4;
  if(!r){p=[[-w,-d],[w,-d],[w,d],[-w,d]].map(function(q){q=[q[0]+cx,q[1]+cy];q.v=1;return q;});return p;}
  [[1,-1,-90],[1,1,0],[-1,1,90],[-1,-1,180]].forEach(function(c){for(var i=0;i<=s;i++){
    var a=(c[2]+90*i/s)*Math.PI/180;p.push([cx+c[0]*(w-r)+Math.cos(a)*r,cy+c[1]*(d-r)+Math.sin(a)*r]);}});
  return p;
}
function ov(rx,ry,cx,cy){var p=[];for(var i=0;i<32;i++){var a=i/32*2*Math.PI;p.push([(cx||0)+Math.cos(a)*rx,(cy||0)+Math.sin(a)*(ry||rx)]);}return p;}
function cx(w,d,z0,z1,x,y,r,o){loft([{p:rr(w,d,r||0,x,y),z:z0},{p:rr(w,d,r||0,x,y),z:z1}],o);}
function alm(w,d,z0,z1,x,y,r,o){         // estofo: aresta superior boleada
  var c=Math.min(1.6,(z1-z0)*.4);
  loft([{p:rr(w,d,r,x,y),z:z0},{p:rr(w,d,r,x,y),z:z1-c,s:1},{p:rr(w-c*1.6,d-c*1.6,Math.max(.8,r-c*.8),x,y),z:z1}],o);
}
function cil(r,z0,z1,x,y,o){loft([{p:ov(r,r,x,y),z:z0},{p:ov(r,r,x,y),z:z1}],o);}
function bola(r,x,y,z,o){var R=[],q=9;for(var i=0;i<=q;i++){var a=(-90+180*i/q)*Math.PI/180,c=Math.max(.02,Math.cos(a))*r;R.push({p:ov(c,c,x,y),z:z+Math.sin(a)*r*.92,s:i&&i<q?1:2});}
  o=o||{};o.bola=1;o.semPe=1;loft(R,o);}
var tec={col:TECIDO},aceso={col:OR,lc:hex('#9c4f26')},LAMP=[],lar={col:OR,lc:hex('#9c4f26')},esc={col:ESCURO,lc:TINTA};

/* ===== MOBILIÁRIO (30 unidades = 1 m) ===== */
function sofa(w,n){return function(){
  var d=28;cx(w,d,2,9,0,0,3,tec);
  alm(w,8,9,24,0,-d/2+4,3,tec);
  alm(7,d,9,17,-w/2+3.5,0,3,tec);alm(7,d,9,17,w/2-3.5,0,3,tec);
  var c=(w-14)/n;for(var i=0;i<n;i++)alm(c-.6,d-9,9,14,-w/2+7+c*(i+.5),4,2.5,{col:MOVEL});
  pos(X[0]+XC[0]*(-w/2+14)-XC[1]*-3,X[1]+XC[1]*(-w/2+14)+XC[0]*-3,Math.atan2(XC[1],XC[0])*180/Math.PI,0,function(){alm(12,4.5,14,24,0,0,2,lar);});
};}
function poltrona(){cx(27,26,2,9,0,0,5,tec);alm(27,7,9,23,0,-9.5,3,tec);alm(5.5,24,9,16,-10.7,1,2.5,tec);alm(5.5,24,9,16,10.7,1,2.5,tec);alm(15.4,18,9,13.5,0,3.5,2.5,{col:MOVEL});}
function pernas(w,d,h,e){[[1,1],[1,-1],[-1,1],[-1,-1]].forEach(function(s){cx(e,e,0,h,s[0]*(w/2-e),s[1]*(d/2-e),0,{lw:E_FINA});});}
function mesa(w,d){return function(){pernas(w,d,21,2);cx(w,d,21,23,0,0,2);};}
function cadeira(){pernas(14,14,12,1.4);alm(14,14,12,14.5,0,0,3,tec);cx(13,2,14.5,27,0,-6.4,0,tec);}
function cama(w){return function(){
  cx(w+4,64,2,8,0,0,2);alm(w+6,4,2,30,0,-32,1.8,tec);alm(w,60,8,16,0,1,3,{col:PAPEL});
  var q=w>40?2:1,pw=w/q-5;for(var i=0;i<q;i++)alm(pw,12,16,20,-w/2+w/q*(i+.5),-20,3.5,{col:PAPEL});
  alm(w+2,24,9,17.4,0,19.6,3,lar);
};}
function cabec(){LAMP.push([X[0],X[1],21,g,56,15]);cx(14,13,0,13,0,0,1);cil(2.6,13,14,0,0);cil(.6,14,19,0,0,{lw:E_FINA});loft([{p:ov(4.4),z:18},{p:ov(3),z:24}],luzk(aceso));}
function abajur(){LAMP.push([X[0],X[1],X[2]+9,g,58,15]);cil(2.6,0,1,0,0);cil(.6,1,7,0,0,{lw:E_FINA});loft([{p:ov(4.6),z:5.5},{p:ov(3.1),z:12}],luzk(aceso));}
function luzk(o){return{col:o.col,lc:o.lc,k:10+LAMP.length-1};}
function planta(r){return function(){loft([{p:ov(r*.55),z:0},{p:ov(r*.75),z:r*1.25},{p:ov(r*.62),z:r*1.25},{p:ov(r*.62),z:r*1.1}]);
  var o=function(){return{col:VERDE};};bola(r*.95,-r*.35,r*.1,r*2.5,o());bola(r*.8,r*.5,-r*.2,r*2.7,o());bola(r*.75,r*.05,r*.1,r*3.5,o());};}
function estante(w,h,col){return function(){        // corpo com nichos reais
  var c=Math.atan2(XC[1],XC[0])*180/Math.PI,x=X[0],y=X[1],m=function(u,v,q){var p=W([u,-q,v]);return p;};
  var f=[],nx=col||3,nz=3,a=(w-2*(nx+1))/nx,b=(h-2*(nz+1))/nz;
  for(var i=0;i<nx;i++)for(var j=0;j<nz;j++)f.push([-w/2+2+i*(a+2),2+j*(b+2),-w/2+2+i*(a+2)+a,2+j*(b+2)+b]);
  cx(w,2,0,h,0,-5,0);
  extrude([[-w/2,0,w/2,h]],f,-5,4,{map:m,col:MOVEL,lc:L_MOV,lw:E_MOV,ao:0});
  var liv=[[0,0,.55],[1,1,.7],[2,2,.5],[0,2,.4],[2,0,.6]];
  liv.forEach(function(l,k){if(l[0]<nx)cx(a*l[2],5,2+l[1]*(b+2),2+l[1]*(b+2)+b*.72,-w/2+2+l[0]*(a+2)+a*l[2]/2+.6,0,0,k===1?lar:{lw:E_FINA,semPe:1});});
};}
function frente(w,y,z0,z1,n,puxa){       // divisões de portas no plano frontal
  var N=norm(sub(W([0,1,0]),W([0,0,0])));
  for(var i=1;i<n;i++){var u=-w/2+w*i/n;line(W([u,y,z0]),W([u,y,z1]),N,N,E_FINA,L_FINA);}
  if(puxa)for(i=0;i<n;i++){u=-w/2+w*(i+.5)/n;line(W([u-2.4,y,z1-3]),W([u+2.4,y,z1-3]),N,N,1.3,OR);}
}
function roupeiro(w,n){return function(){cx(w,18,0,54,0,0,0);var N=norm(sub(W([0,1,0]),W([0,0,0])));frente(w,9,1,53,n);
  for(var i=1;i<n;i+=2){var u=-w/2+w*i/n;line(W([u-1.6,9,24]),W([u-1.6,9,33]),N,N,1.3,OR);line(W([u+1.6,9,24]),W([u+1.6,9,33]),N,N,1.3,OR);}};}
function banca(w,n){return function(){cx(w,17,0,25,0,-.5,0);cx(w,18.5,25,27,0,0,0,{col:PAPEL});frente(w,8,1,25,n,1);};}
function cuba(w,d,z){loft([{p:rr(w,d,2),z:z},{p:rr(w-1.6,d-1.6,1.6),z:z},{p:rr(w-2,d-2,1.6),z:z+.05}],{col:TECIDO,semPe:1,topo:hex('#dcd3c4')});
  cil(.7,z,z+6,0,-d/2-1.6,{lw:E_FINA});cx(1.2,6,z+5.4,z+6.4,0,-d/2+1,0,{lw:E_FINA});}
function placa(){var z=0;cx(20,12,z,z+.3,0,0,1,{col:ESCURO,lc:TINTA});}
function sanita(){alm(13,6,10,25,0,-8,1.5,{col:PAPEL});loft([{p:ov(4,6,0,0),z:0},{p:ov(6,8.4,0,2),z:11,s:1},{p:ov(6.4,8.8,0,2),z:13}],{col:PAPEL});loft([{p:ov(6.4,8.8,0,2),z:13},{p:ov(6.4,8.8,0,2),z:14.2}],{col:PAPEL});}
function banheira(){loft([{p:rr(56,25,8),z:0},{p:rr(58,27,9),z:16},{p:rr(53,22,8),z:16},{p:rr(47,17,7),z:5}],{col:PAPEL});cil(.8,16,23,-30.4,0,{lw:E_FINA});}
function lavatorio(w){return function(){cx(w,15,6,22,0,0,1,{semPe:1});frente(w,7.5,6,22,2);
  [-1,1].forEach(function(s){pos(W([s*w/4,1,0])[0],W([s*w/4,1,0])[1],Math.atan2(XC[1],XC[0])*180/Math.PI,22,function(){loft([{p:ov(5,4,0,0),z:0},{p:ov(6.4,5,0,0),z:4},{p:ov(5.5,4.2,0,0),z:4},{p:ov(3.6,2.6,0,0),z:1.4}],{col:PAPEL});});});};}
function tapete(w,d){return function(){cx(w,d,0,.7,0,0,2,{col:TAPETE,lc:L_FINA,semPe:1});var u=[0,0,1],a=w/2-4,b=d/2-4,q=[[-a,-b],[a,-b],[a,b],[-a,b]];
  q.forEach(function(p,i){var r=q[(i+1)%4];line(W([p[0],p[1],.8]),W([r[0],r[1],.8]),u,u,.9,OR);});};}
function porta(hx,hy,larg,ang,varr){      // folha aberta + arco de abertura
  var a0=ang*Math.PI/180,u=[0,0,1],ant=null;
  pos(hx,hy,ang,0,function(){cx(larg,1.8,0,50,larg/2,0,0,{col:PAPEL,lw:1});});
  for(var i=0;i<=20;i++){var a=a0+varr*Math.PI/180*i/20,p=[hx+Math.cos(a)*larg,hy+Math.sin(a)*larg,.25];if(ant)com(zona(0),function(){line(ant,p,u,u,.95,OR);});ant=p;}
}
function candeeiro(){LAMP.push([X[0],X[1],43,g,74,25]);cil(5,0,1.2,0,0);cil(.6,1.2,40,0,0,{lw:E_FINA});loft([{p:ov(8),z:38},{p:ov(5.6),z:48}],luzk(aceso));}

/* ===== ARQUITETURA ===== */
var ax=160,ay=116,HX=[44,78,148,108],F=-ay,B=ay,E=-ax,D=ax;
function dono(x,y){return x<E+T?4:x>D-T?2:y<F+T?1:y>B-T?3:0;}
function piso(paredes,vaos,vidros,laje,buraco){
  extrude([[E-5,F-5,D+5,B+5]].concat(laje),buraco||[],-ST,0,{col:CHAO,k:1,ao:0,lw:1.35});
  extrude([[E,F,D,F+T],[E,B-T,D,B],[E,F,E+T,B],[D-T,F,D,B]].concat(paredes),vaos,0,H,{pe:1,dono:dono});
  vidros.forEach(function(v){pane([v[0],v[1]],[v[2],v[3]],0,H,v[4]);});
}
function jan(l){var v=[],p=[];l.forEach(function(j){var z=j[0],a=j[1],b=j[2],h=T/2;   // janelas do chão ao teto: [lado, início, fim]
  if(z===1){v.push([a,F,b,F+T]);p.push([a,F+h,b,F+h,1]);}if(z===3){v.push([a,B-T,b,B]);p.push([a,B-h,b,B-h,3]);}
  if(z===4){v.push([E,a,E+T,b]);p.push([E+h,a,E+h,b,4]);}if(z===2){v.push([D-T,a,D,b]);p.push([D-h,a,D-h,b,2]);}});return{v:v,p:p};}
/* Piso 0: sala e jantar, cozinha, entrada com escada, terraço */
g=0;
var j0=jan([[1,-12,-2],[1,8,18],[1,60,130],[4,44,54],[4,66,76],[3,-118,-34],[3,62,72],[3,86,96],[3,110,120]]);
piso([[28,F,36,B],[28,10,D,18]],
  j0.v.concat([[E,F,-46,F+T],[E,F,E+T,-22],[28,-58,36,-14],[28,34,36,64],[112,10,138,18],[D-T,30,D,58]]),
  j0.p.concat([[E+4,F+4,-46,F+4,1],[E+4,F+4,E+4,-22,4]]),
  [[-128,F-38,-28,F-5],[D+5,20,D+26,68]]);
aresta([E+4,F+4,0],[E+4,F+4,H],4);
FZ=2;pos(D-4,44,90,0,function(){cx(28,2.4,0,H,0,0,0,{col:OR,lc:hex('#7d3d1b'),lw:1.1});cil(.9,24,34,10,2.4,{lw:E_FINA,semPe:1});});
FZ=0;porta(112.6,14,25,90,-90);FZ=null;
pos(-78,-46,0,0,tapete(104,74));
pos(-80,-6,180,0,sofa(88,3));
pos(-78,-46,0,0,function(){cx(44,22,9,11,0,0,3);pernas(38,18,9,1.8);cx(12,9,11,12.6,-8,1,0,{semPe:1});cil(3,11,15,11,0,lar);});
pos(-130,-46,-90,0,poltrona);
pos(20,-74,90,0,function(){cx(54,13,3,14,0,0,1);frente(54,6.5,3,14,3);cx(46,1.6,17,43,0,-3,0,esc);cx(12,3,14,17,0,-3,0,esc);});
pos(-20,-14,0,0,candeeiro);
pos(-138,-90,0,0,planta(8));
pos(-22,97,0,0,candeeiro);
pos(-76,62,0,0,function(){mesa(74,32)();cil(4.6,23,24,0,0);loft([{p:ov(2.4),z:24},{p:ov(3.6),z:28},{p:ov(1.8),z:33}],lar);});
[-24,0,24].forEach(function(x){pos(-76+x,41,0,0,cadeira);pos(-76+x,83,180,0,cadeira);});
pos(20,86,90,0,estante(38,50,3));
pos(-140,94,0,0,planta(8));
pos(D-T-9.5,-49,90,0,function(){banca(84,5)();pos(D-T-10,-32,90,27,placa);pos(D-T-9,-66,90,27,function(){cuba(20,12,0);});});
pos(D-T-9.5,-1,90,0,function(){cx(20,18,0,54,2,0,0);var N=[-1,0,0],x=D-T-18.5;line([x,-9,34],[x,11,34],N,N,E_FINA,L_FINA);line([x,-6,20],[x,-6,31],N,N,1.3,OR);line([x,-6,37],[x,-6,44],N,N,1.3,OR);});
pos(D-T-9,-17,0,27,abajur);
pos(82,-48,90,0,function(){cx(62,22,0,25,0,0,0);cx(66,30,25,27.4,0,3,1,{col:PAPEL});cil(6,27.4,30,-14,0,lar);});
[-20,0,20].forEach(function(y){pos(62,-48+y,0,0,function(){cil(4,0,1,0,0);cil(.8,1,17,0,0,{lw:E_FINA});alm(11,11,17,19.6,0,0,5,tec);});});
pos(48,-6,0,0,planta(7));
com(zona(0),function(){var n=11,r=[],w=(HX[2]-HX[0])/n;
  for(var i=0;i<n-1;i++)r.push([HX[0]+w,(H+ST)/n*i,HX[2]-w*i,(H+ST)/n*(i+1)]);
  extrude(r,[],-HX[3],-(HX[1]+3),{map:function(u,v,q){return[u,-q,v];},lw:1,ao:0});
  pes[0].push({p:[[HX[0]+w,HX[1]+3],[HX[2],HX[1]+3],[HX[2],HX[3]],[HX[0]+w,HX[3]]],d:-1});});
pos(76,27,0,0,function(){cx(40,11,16,20,0,0,1,{semPe:1});pernas(38,10,16,1.6);pos(76,27,0,20,abajur);});
pos(124,48,0,0,tapete(34,22));
pos(D+18,26,0,0,planta(5));

/* Piso 1: suite com zona de vestir e varanda, casa de banho, quarto, patamar */
g=1;
var j1=jan([[1,-118,-38],[1,30,40],[2,82,91],[2,97,106],[4,-62,-52],[4,-40,-30],[4,64,94],[3,60,132]]);
piso([[-4,F,4,B],[E,36,-60,44],[-68,36,-60,B],[-4,28,D,36]],
  j1.v.concat([[74,F,D,F+T],[D-T,F,D,-34],[-4,46,4,72],[14,28,40,36],[-68,62,-60,88]]),
  j1.p.concat([[74,F+4,D-4,F+4,1],[D-4,F+4,D-4,-34,2]]),
  [[-128,F-38,-28,F-5],[D+5,16,D+30,72]],[HX]);
aresta([D-4,F+4,0],[D-4,F+4,H],2);
FZ=0;porta(0,46.6,25,180,-90);porta(14.6,32,25,-90,90);porta(-64,87.4,25,180,90);
/* guarda em vidro da varanda e da escada */
[[-125,F-35,-31,F-35],[-125,F-35,-125,F-5],[-31,F-35,-31,F-5]].forEach(function(v){pane([v[0],v[1]],[v[2],v[3]],0,27,0);});
aresta([-125,F-35,0],[-125,F-35,27],0);aresta([-31,F-35,0],[-31,F-35,27],0);
pane([HX[0],HX[1]-1.5],[HX[2]+4,HX[1]-1.5],0,27,0);aresta([HX[0],HX[1]-1.5,0],[HX[0],HX[1]-1.5,27],0);
/* ripado na janela da escada */
FZ=3;for(var r=0;r<13;r++)pos(60+r*6,B+2,0,0,function(){cx(2.2,2.6,0,H,0,0,0,{col:TECIDO,lw:.8,semPe:1});});FZ=null;
pos(-80,-40,0,0,tapete(112,64));
pos(-80,-24,180,0,cama(54));
pos(-118,2,180,0,cabec);pos(-42,2,180,0,cabec);
pos(-20,-84,0,0,planta(8));
pos(-138,-86,-45,0,poltrona);
pos(-32,98,180,0,roupeiro(54,4));
pos(-56,F-18,168,0,poltrona);
pos(-90,F-20,0,0,function(){cil(6,0,1,0,0);cil(.9,1,13,0,0,{lw:E_FINA});cil(8,13,14.4,0,0);cil(2,14.4,18,1,0,lar);});
pos(-114,F-22,0,0,planta(6.5));
pos(-116,90,180,0,banheira);
pos(-96,52,0,0,function(){lavatorio(44)();pos(-96,52,0,22,abajur);});
pos(-136,56,0,0,sanita);
pos(-104,72,0,0,tapete(26,12));
pos(78,-48,0,0,tapete(74,58));
pos(76,-4,180,0,cama(40));
pos(46,16,180,0,cabec);
pos(18,-62,-90,0,function(){pernas(56,20,21,1.8);cx(56,20,21,23,0,0,1);cx(20,1.2,25,37,-4,-6,0,esc);cx(6,4,23,25,-4,-6,0,esc);cx(16,6,23,23.8,-4,2,.8);});
pos(38,-60,90,0,cadeira);
pos(124,18.5,180,0,roupeiro(40,2));
pos(138,-90,0,0,planta(8));
pos(100,46,0,0,function(){estante(44,26,3)();pos(108,44,0,26,abajur);});
/* divisão que cada candeeiro ilumina, pela ordem em que foram postos */
var SALAS=[[E+4,F+4,28,B-4],[E+4,F+4,28,B-4],[36,F+4,D-4,10],[36,18,D-4,B-4],
           [E+4,F+4,-4,36],[E+4,F+4,-4,B-4],[E+4,44,-68,B-4],[4,F+4,D-4,28],[4,36,D-4,B-4]],NL_=LAMP.length;
if(NL_!==SALAS.length)throw new Error('candeeiros '+NL_);
var V01=V.length/NV,L01=L.length/NL;

/* Cobertura com platibanda e cruz em relevo */
g=2;
extrude([[E+3,F+3,D-3,B-3]],[],-ST,0,{k:1,ao:0,lw:1.35});
extrude([[E-5,F-5,D+5,B+5]],[[E+3,F+3,D-3,B-3]],-ST,8,{pe:1,ao:.5,lw:1.45});
(function(){var c=46,e=8.5,h=9,r=3.4,p=[],q=[0,0,1],k,i;
  for(k=0;k<4;k++){var w=k*Math.PI/2,co=Math.cos(w),si=Math.sin(w),v=[e*co+e*si,e*si-e*co];v.v=1;p.push(v);
    for(i=0;i<14;i++){var a=(-90+15*(i<7?i:i-1))*Math.PI/180,x=c-r+Math.cos(a)*r,y=(i<7?r-e:e-r)+Math.sin(a)*r;p.push([x*co-y*si,x*si+y*co]);}}
  var o={col:OR,lc:hex('#7d3d1b'),lw:1.3,k:4,semPe:1,aberto:1};
  loft([{p:p,z:0},{p:p,z:h}],o);
  p.forEach(function(m,j){var n=p[(j+1)%p.length];tri([0,0,h],[m[0],m[1],h],[n[0],n[1],h],q,q,q,OR,0,0,0,4);});
  [rr(2*c,2*e,r),rr(2*e,2*c,r)].forEach(function(q){pes[g].push({p:q,d:-1});});})();
var L2=L.length/NL;
/* linhas de projeção entre pisos */
[1,0].forEach(function(q){[[-1,-1],[1,-1],[1,1],[-1,1]].forEach(function(s){var u=[0,0,1];
  line([s[0]*ax,s[1]*ay,H],[s[0]*ax,s[1]*ay,-ST],u,u,1,hex('#a08f7f'),3,q,q+1,s[0]<0?4:2,-1);});});

/* Oclusão ambiente do pavimento: R paredes, G mobília, B ordem de chegada da mobília */
var AW=(ax+5)*2,AH=(ay+5)*2,AO=new Uint8Array(AW*AH*4*3);
(function(){for(var q=0;q<3;q++){var x,y,i,K=[0,1,2].map(function(){return new Float32Array(AW*AH);});
  pes[q].forEach(function(o){var p=o.p,x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;p.forEach(function(c){x0=Math.min(x0,c[0]);x1=Math.max(x1,c[0]);y0=Math.min(y0,c[1]);y1=Math.max(y1,c[1]);});
    for(y=Math.floor(y0);y<=y1;y++)for(x=Math.floor(x0);x<=x1;x++){var px=x+.5,py=y+.5,s=0,ok=1;
      for(i=0;i<p.length;i++){var a=p[i],b=p[(i+1)%p.length],c=(b[0]-a[0])*(py-a[1])-(b[1]-a[1])*(px-a[0]);if(Math.abs(c)<1e-6)continue;if(!s)s=c>0?1:-1;else if(c*s<0){ok=0;break;}}
      var ix=x+ax+5,iy=y+ay+5;if(ok&&ix>=0&&iy>=0&&ix<AW&&iy<AH){var k=iy*AW+ix;if(o.d<0)K[0][k]=1;else{K[1][k]=1;K[2][k]=o.d/NI[q];}}}});
  function blur(m,r){for(var e=0;e<2;e++){var o=new Float32Array(AW*AH),s;for(y=0;y<AH;y++){s=0;for(x=-r;x<AW;x++){if(x+r<AW)s+=m[y*AW+x+r];if(x-r-1>=0)s-=m[y*AW+x-r-1];if(x>=0)o[y*AW+x]=s/(2*r+1);}}
    m=new Float32Array(AW*AH);for(x=0;x<AW;x++){s=0;for(y=-r;y<AH;y++){if(y+r<AH)s+=o[(y+r)*AW+x];if(y-r-1>=0)s-=o[(y-r-1)*AW+x];if(y>=0)m[y*AW+x]=s/(2*r+1);}}}return m;}
  K=K.map(function(m){return blur(m,5);});
  for(i=0;i<AW*AH;i++){var d=(q*AW*AH+i)*4;AO[d]=Math.min(255,K[0][i]*255);AO[d+1]=Math.min(255,K[1][i]*255);AO[d+2]=K[1][i]>1e-4?Math.min(255,K[2][i]/K[1][i]*255):0;}}})();

/* ===== WEBGL ===== */
var cv=document.createElement('canvas'),gl,pM,pL,pG,pD,pH,vM,vL,vG,vD,vC,vH;
casa.appendChild(cv);
var SOL=norm([-.58,-.72,.50]),SR=norm(cross([0,0,1],SOL)),SU=cross(SOL,SR),SM=1536,CV01=[0,0];
var CAM='uniform vec4 uR;uniform vec4 uC;uniform vec3 uK;uniform float uH[10];uniform vec2 uI;uniform vec2 uN;'+
 'float alt(float z,float g){return z<-.5?1.:uH[int(z+.5)+(g>.5?5:0)];}'+
 'float cheg(float d,float g){float q=(g<.5?uI.x:uI.y)*1.35-d/(g<.5?uN.x:uN.y);return clamp(q/.35,0.,1.);}'+
 'vec3 peca(vec3 p,vec4 it,float g,out float s){float q=cheg(it.z,g),r=1.-q;float t=min(q*1.25,1.)-1.;s=q<=0.?0.:1.+2.1*t*t*t+1.1*t*t;return vec3(it.xy+(p.xy-it.xy)*s,p.z*s+r*r*r*52.);}'+
 'vec3 cam(vec3 p,float g){p.z+=g<.5?0.:(g<1.5?uK.x:uK.y);p.z-=uK.z;float x=p.x*uR.x-p.y*uR.y,y=p.x*uR.y+p.y*uR.x;return vec3(x,p.z*uR.z+y*uR.w,p.z*uR.w-y*uR.z);}'+
 'vec4 clip(vec3 c){return vec4(c.xy*uC.xy,-c.z/1600.,1.);}';
var S={
 mv:'in vec3 p;in vec3 n;in vec3 c;in vec3 a;in vec4 t;out vec3 vc;out vec3 vn;out vec3 vm;out vec3 vp;out vec2 va;out float vg;void main(){vc=c;vm=n;float s=1.;vec3 q=p;if(t.w>8.5){vp=p;q=peca(p,t,a.y,s);}else{if(t.w>-.5)q.z*=alt(t.w,a.y);vp=q;}'+
  'va=vec2(t.w>-.5&&t.w<8.5?(n.z>.5?0.:(1.-q.z/58.)*min(1.,uH[(a.y>.5?5:0)]*1.2)):a.x,t.w>-.5&&t.w<8.5&&n.z>.5?-1.:a.z);vg=a.y;vn=vec3(n.x*uR.x-n.y*uR.y,n.z*uR.z+(n.x*uR.y+n.y*uR.x)*uR.w,n.z*uR.w-(n.x*uR.y+n.y*uR.x)*uR.z);gl_Position=s<=.001?vec4(2,2,2,1):clip(cam(q,a.y));}',
 mf:'in vec3 vc;in vec3 vn;in vec3 vm;in vec3 vp;in vec2 va;in float vg;uniform mediump sampler2DArray uA;uniform highp sampler2DArrayShadow uD;uniform vec4 uS;uniform vec3 uX,uY,uZ;uniform float uL;uniform float uF;uniform float uH[10];uniform vec2 uI;uniform vec4 uJ[9];uniform vec4 uB[9];uniform float uW[9];uniform float uQ[9];uniform float uV;out vec4 o;'+
  'vec2 foco(){vec2 w=vec2(0.);if(vg>1.5||va.y<-.5)return w;for(int i=0;i<9;i++){if(abs(uJ[i].w-vg)>.5||uQ[i]<=0.)continue;vec4 b=uB[i];if(vp.x<b.x-.2||vp.y<b.y-.2||vp.x>b.z+.2||vp.y>b.w+.2)continue;'+
  'vec3 d=uJ[i].xyz-vp;float r=length(d),a=clamp(1.-r*r/(uW[i]*uW[i]),0.,1.),e=clamp(1.-r/(uW[i]*2.5),0.,1.);d/=max(r,.01);float c=smoothstep(.62,.86,abs(d.z)),m=smoothstep(-.25,.45,dot(vm,d));w+=vec2(a*(.30+.95*c)*m,e*e*(.42+.58*m)*.98+a*(.22+.62*c)*m)*uQ[i];}return min(w,vec2(1.,1.25));}'+
  'float sol(){if(vg>1.5||va.y<-.5||abs(vp.x)>uS.z-(vm.z>.5?3.5:0.)||abs(vp.y)>uS.w-(vm.z>.5?3.5:0.))return -1.;vec3 p=vp+vm*.9;float w=0.;vec3 q=vec3(dot(p,uX),dot(p,uY),dot(p,uZ))/250.*.5+.5;float z=1.-q.z-.0012;'+
  'for(int i=0;i<8;i++){float a=float(i)*2.399+.4,r=sqrt((float(i)+.5)/8.)*.0032;w+=texture(uD,vec4(q.xy+vec2(cos(a),sin(a))*r,vg,z));}return w/8.*smoothstep(0.,.25,dot(vm,uZ));}'+
  'void main(){vec3 n=normalize(vn);float l=clamp(dot(n,normalize(vec3(-.45,.72,.62)))*.5+.5,0.,1.);l=smoothstep(.22,.98,l);vec3 k=mix(vec3(.80,.765,.715),vec3(1.),l);float ao=va.x*va.x*.13;'+
  'if(va.y>.5&&vp.z>-.5&&vp.z<.5){vec2 u=(vp.xy+uS.xy*.5)/uS.xy;if(all(greaterThan(u,vec2(0)))&&all(lessThan(u,vec2(1)))){vec4 t=texture(uA,vec3(u,vg));float pr=vg<.5?uI.x:uI.y;float ch=vg>1.5?1.:smoothstep(.12,.35,pr*1.35-t.b);float ri=vg>1.5?1.:min(1.,uH[vg>.5?5:0]*1.2);ao=min(1.,t.r*ri+t.g*ch)*.34;}}'+
  'float s=sol();if(vg<1.5&&abs(vp.x)<uS.z&&abs(vp.y)<uS.w&&va.y>-.5)s=max(s,0.);vec3 c=vc*k*(1.-ao*vec3(.9,1.,1.12));if(s>-.5&&uL>0.)c*=mix(vec3(1.),mix(vec3(.94,.922,.905),vec3(1.045,.968,.872),s),uL);vec2 f=foco();c*=mix(vec3(1.),vec3(1.12,.935,.655),f.x*(1.-uV));'+
  'if(uV>0.){vec3 b=vc*mix(vec3(1.),k,.8)*(1.-ao*.8);bool dn=s>-.5;vec3 am=dn?vec3(.395,.375,.365):vec3(.505,.483,.468);vec3 n=b*(am+vec3(.72,.50,.235)*f.y);'+
  'if(va.y>3.5&&va.y<5.)n=vc*k*.96;c=mix(c,n,uV);float cr=uV*(1.-uV)*4.;c*=1.+cr*vec3(.05,-.03,-.10);}'+
  'if(va.y>8.)c=mix(c,vec3(1.,.72,.38),.86*uQ[int(va.y-9.5)]);o=vec4(min(c,1.)*uF,uF);}',
 dv:'in vec3 p;uniform vec3 uX,uY,uZ;void main(){gl_Position=vec4(dot(p,uX)/250.,dot(p,uY)/250.,-dot(p,uZ)/250.,1.);}',
 df:'void main(){}',
 lv:'in vec2 q;in vec4 A;in vec4 B;in vec3 n1;in vec3 n2;in vec2 w;in vec3 c;in vec4 t;in vec3 zz;uniform vec2 uP;uniform float uE;uniform float uF;uniform vec2 uT;out vec3 vc;out float vd;out float vt;out float vk;void main(){vec3 v=vec3(-uR.y*uR.z,-uR.x*uR.z,uR.w);float a=dot(n1,v),b=dot(n2,v);vec3 pa=A.xyz,pb=B.xyz;float s=1.,ka=1.;'+
  'if(t.w>8.5){pa=peca(pa,t,A.w,s);pb=peca(pb,t,B.w,s);}else{pa.z*=alt(zz.x,A.w);pb.z*=alt(zz.y,B.w);if(zz.z>-.5)ka=smoothstep(.004,.05,alt(zz.y,B.w)-alt(zz.z,B.w));if(zz.x>-.5&&w.y<2.5){float r=fract(sin(dot(A.xy,vec2(12.9,78.2)))*437.5),d=clamp((A.w<.5?uT.x:uT.y)*1.7-r*.7,0.,1.);pb=mix(pa,pb,d);if(d<=0.)ka=0.;}}'+
  'vec3 ca=cam(pa,A.w),cb=cam(pb,B.w);bool ok=s>.05&&ka>0.&&(w.y>1.5||(w.y>.5?(a>1e-4)!=(b>1e-4):(a>1e-4||b>1e-4)));'+
  'vec2 sa=ca.xy*uC.xy*uP,sb=cb.xy*uC.xy*uP,d=sb-sa;float len=length(d);d=len>1e-4?d/len:vec2(1,0);float hw=max(w.x*uE,.55*uC.w)*.5;vec2 e=(q.x<.5?sa-d*hw*.6:sb+d*hw*.6)+vec2(-d.y,d.x)*q.y*hw;float z=q.x<.5?ca.z:cb.z;vk=ka*uF*(w.y>2.5?smoothstep(.86,.99,abs(ca.x)/(160.*abs(uR.x)+116.*abs(uR.y))):1.);vt=w.y;vd=q.x*len/uE;vc=c;if(w.y>2.5&&len<6.*uE)ok=false;gl_Position=ok?vec4(e/uP,-(z+.7)/1600.,1.):vec4(2,2,2,1);}',
 lf:'in vec3 vc;in float vd;in float vt;in float vk;uniform float uV;out vec4 o;void main(){if(vt>2.5&&mod(vd,9.)>4.)discard;o=vec4(vc*mix(vec3(1.),vec3(.78,.76,.76),uV)*vk,vk);}',
 gv:'in vec4 p;in vec4 t;in float z;out float vz;void main(){vz=z;vec3 q=p.xyz;q.z*=alt(z,p.w);gl_Position=clip(cam(q,p.w));}',
 hv:'in vec2 q;in vec4 A;in vec2 w;uniform float uQ[9];uniform float uV;out vec2 vq;out float vk;void main(){vec3 c=cam(A.xyz,A.w);vq=q;vk=uQ[int(w.y+.5)]*(.62+.26*uV);c.xy+=q*w.x*(.7+.3*vk)*(1.+.55*uV);c.z+=9.;gl_Position=clip(c);}',
 hf:'in vec2 vq;in float vk;out vec4 o;void main(){float r=length(vq);float a=pow(max(0.,1.-r),2.2)*vk;o=vec4(vec3(1.,.72,.38)*a,a);}',
 gf:'in float vz;uniform vec3 uO;uniform vec2 uV2;out vec4 o;void main(){float n=vz>.5?uV2.x:0.;vec3 c=mix(uO,vec3(1.,.77,.44),n);float a=mix(vz>.5?.20:mix(.20,.12,uV2.x),.18+.40*uV2.y,n);o=vec4(c*a,a);}'
};
function prog(v,f,cam){var p=gl.createProgram();[[gl.VERTEX_SHADER,(cam===0?'':CAM)+v],[gl.FRAGMENT_SHADER,f]].forEach(function(s){var h=gl.createShader(s[0]);gl.shaderSource(h,'#version 300 es\nprecision highp float;'+s[1]);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS)&&!gl.isContextLost())throw new Error(gl.getShaderInfoLog(h));gl.attachShader(p,h);});
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS)&&!gl.isContextLost())throw new Error(gl.getProgramInfoLog(p));
  var u={};['uR','uC','uK','uH','uI','uN','uA','uD','uS','uX','uY','uZ','uL','uF','uP','uE','uT','uO','uJ','uB','uW','uQ','uV','uV2'].forEach(function(n){u[n]=gl.getUniformLocation(p,n);});p.u=u;return p;}
function attr(p,n,s,st,of,div){var l=gl.getAttribLocation(p,n);if(l<0)return;gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,s,gl.FLOAT,false,st*4,of*4);if(div)gl.vertexAttribDivisor(l,1);}
function buf(d){var b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(d),gl.STATIC_DRAW);return b;}
var V0=0;for(var i0=0;i0<V.length;i0+=NV)if(V[i0+10]===0)V0++;else break;
function sombra(bV){                     // sol calculado uma vez, com a casa completa
  var t=gl.createTexture(),fb=gl.createFramebuffer();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D_ARRAY,t);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,gl.DEPTH_COMPONENT24,SM,SM,2);
  [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL]].forEach(function(q){gl.texParameteri(gl.TEXTURE_2D_ARRAY,q[0],q[1]);});
  var teto=[],q=function(r){[[0,1],[2,1],[2,3],[0,1],[2,3],[0,3]].forEach(function(i){teto.push(r[i[0]],r[i[1]],H+1);});};
  q([E-5,F-5,D+5,B+5]);q([-128,F-38,-28,F-5]);q([D+5,16,D+30,72]);
  vD=gl.createVertexArray();gl.bindVertexArray(vD);gl.bindBuffer(gl.ARRAY_BUFFER,bV);attr(pD,'p',3,NV,0);
  vC=gl.createVertexArray();gl.bindVertexArray(vC);buf(teto);attr(pD,'p',3,3,0);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,SM,SM);gl.useProgram(pD);eixos(pD);gl.disable(gl.CULL_FACE);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);
  for(var k=0;k<2;k++){gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,t,0,k);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.bindVertexArray(vD);gl.drawArrays(gl.TRIANGLES,k?V0:0,k?V01-V0:V0);gl.bindVertexArray(vC);gl.drawArrays(gl.TRIANGLES,0,k?6:18);}
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.activeTexture(gl.TEXTURE0);
}
function eixos(p){gl.uniform3fv(p.u.uX,SR);gl.uniform3fv(p.u.uY,SU);gl.uniform3fv(p.u.uZ,SOL);}
function init(){
  gl=cv.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true,powerPreference:'low-power'});
  if(!gl)return false;
  pM=prog(S.mv,S.mf);pL=prog(S.lv,S.lf);pG=prog(S.gv,S.gf);pD=prog(S.dv,S.df,0);pH=prog(S.hv,S.hf);
  vM=gl.createVertexArray();gl.bindVertexArray(vM);var bV=buf(V);attr(pM,'p',3,NV,0);attr(pM,'n',3,NV,3);attr(pM,'c',3,NV,6);attr(pM,'a',3,NV,9);attr(pM,'t',4,NV,12);
  vL=gl.createVertexArray();gl.bindVertexArray(vL);buf([0,-1,1,-1,0,1,1,1]);attr(pL,'q',2,2,0);vL.b=buf(L);
  vG=gl.createVertexArray();gl.bindVertexArray(vG);buf(G);attr(pG,'p',4,NG,0);attr(pG,'z',1,NG,8);
  vH=gl.createVertexArray();gl.bindVertexArray(vH);buf([-1,-1,1,-1,-1,1,1,1]);attr(pH,'q',2,2,0);var hl=[];LAMP.forEach(function(l){hl.push(l[0],l[1],l[2],l[3],l[5],LAMP.indexOf(l));});buf(hl);attr(pH,'A',4,6,0,1);attr(pH,'w',2,6,4,1);
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(0,0,0,0);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D_ARRAY,gl.createTexture());
  gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.RGBA8,AW,AH,3,0,gl.RGBA,gl.UNSIGNED_BYTE,AO);
  [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]].forEach(function(t){gl.texParameteri(gl.TEXTURE_2D_ARRAY,t[0],t[1]);});
  sombra(bV);
  gl.useProgram(pM);gl.uniform1i(pM.u.uA,0);gl.uniform1i(pM.u.uD,1);
  gl.uniform4fv(pM.u.uJ,[].concat.apply([],LAMP.map(function(l){return l.slice(0,4);})));gl.uniform4fv(pM.u.uB,[].concat.apply([],SALAS));gl.uniform1fv(pM.u.uW,LAMP.map(function(l){return l[4];}));
  return true;
}
function linhas(de,n){gl.bindVertexArray(vL);gl.bindBuffer(gl.ARRAY_BUFFER,vL.b);var o=de*NL;
  [['A',4,0],['B',4,4],['n1',3,8],['n2',3,11],['w',2,14],['c',3,16],['t',4,19],['zz',3,23]].forEach(function(a){attr(pL,a[0],a[1],NL,o+a[2],1);});
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n);}
function medir(){var r=casa.getBoundingClientRect(),d=Math.min(3,Math.max(2,window.devicePixelRatio||1)),w=Math.max(1,r.width),q=Math.max(1,r.height);
  d=Math.min(d,Math.sqrt(4.5e6/(w*q)));cv.width=Math.round(w*d);cv.height=Math.round(q*d);cv.d=d;}

/* ===== COREOGRAFIA =====
   Montagem uma só vez até TA (casa montada e aberta); depois abre e fecha para sempre */
var TA=9.8;
var SEP1=170,SEP2=146,LARG=2*204;
function sat(x){return Math.max(0,Math.min(1,x));}
function ease(x){x=sat(x);return x<.5?8*x*x*x*x:1-Math.pow(-2*x+2,4)/2;}
function suave(a,b,x){x=sat((x-a)/(b-a));return x*x*(3-2*x);}
function desenha(t,fixo){
  if(fixo)t=TA;
  var s=Math.min(t,TA);
  var tr0=sat((s-.1)/1.6),tr1=sat((s-.4)/1.6);                 // traço da planta
  var pa0=ease((s-1.3)/2.4),pa1=ease((s-1.9)/2.4);             // paredes
  var mo0=sat((s-3)/4),mo1=sat((s-3.8)/4);                     // mobília
  var luz=suave(6.2,8.8,s)*LUZ;
  var ro=suave(7.2,8.6,s),rz=1-ease((s-7.2)/2.2);              // cobertura
  var x=(t-TA)/CICLO-.5;                                       // fechada em x inteiro, aberta a meio
  var a=t<TA?10:Math.abs(x-Math.round(x))*20;
  var e2=ease((a-1.7)/4),e1=ease((a-2.4)/4);
  /* dia e noite: escurece com a casa fechada (x=0) e amanhece na vez seguinte (x=1) */
  var y=t<TA?-.5:((x+.5)%2)-.5,noite=NOITE?suave(-.13,.05,y)*(1-suave(.87,1.05,y)):0;
  var la=LAMP.map(function(l,i){return FOCOS*(NOITE?suave(0,1,(y+.03-i*.011)/.035)*(1-suave(0,1,(y-.97-i*.006)/.03)):suave(6.7+l[3]*.8,7.5+l[3]*.8,s));});
  var yaw=t<TA?-45-28*(1-Math.exp((t-TA)*4/28*20/CICLO)):45+180*x-7.96*Math.sin(4*Math.PI*x);
  yaw*=Math.PI/180;
  var pt=ANGULO*Math.PI/180,sp=Math.sin(pt),cp=Math.cos(pt);
  var cs=Math.cos(yaw),sn=Math.sin(yaw),vis=[-1,cs,-sn,-cs,sn],hh=[];
  [[pa0,e1],[pa1,e2]].forEach(function(q){vis.forEach(function(v,i){var c=i?suave(.1,.5,v)*suave(.35,.95,q[1]):0;hh.push(Math.max(.009,q[0])*(1-c*(1-CORTE)));});});
  var z1=H+ST+SEP1*e1,z2=z1+H+ST+SEP2*e2,topo=z2+8+ST,semTeto=z1+H*.8;
  var pes_=suave(4.6,7.6,s),alt=semTeto+(topo+rz*24-semTeto)*pes_;
  var w=cv.width,q=cv.height,total=(H+ST)*2+SEP1+SEP2+8+ST;
  var esc=Math.min(w/(LARG*1.03),q/((LARG*sp+total*cp)*1.02));
  var perto=Math.min(w/(LARG*1.03),q/((LARG*sp+alt*cp)*1.02),esc*1.3);
  esc=perto;
  var R=[cs,sn,cp,sp],C=[2*esc/w,2*esc/q,0,cv.d];
  gl.viewport(0,0,w,q);gl.depthMask(true);gl.colorMask(true,true,true,true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  function usa(p){gl.useProgram(p);gl.uniform4fv(p.u.uR,R);gl.uniform4fv(p.u.uC,C);gl.uniform3f(p.u.uK,z1,z2+rz*24,alt/2-ST/2);gl.uniform1fv(p.u.uH,hh);gl.uniform2f(p.u.uI,mo0,mo1);gl.uniform2f(p.u.uN,NI[0],NI[1]);}
  function solido(de,n,f){usa(pM);gl.enable(gl.CULL_FACE);eixos(pM);gl.uniform4f(pM.u.uS,AW,AH,ax-.5,ay-.5);gl.uniform1f(pM.u.uL,luz);gl.uniform1f(pM.u.uF,f);gl.uniform1fv(pM.u.uQ,la);gl.uniform1f(pM.u.uV,noite);gl.bindVertexArray(vM);gl.drawArrays(gl.TRIANGLES,de,n);gl.disable(gl.CULL_FACE);}
  function traco(de,n,f){usa(pL);gl.uniform2f(pL.u.uP,w/2,q/2);gl.uniform1f(pL.u.uE,Math.max(.62*cv.d,esc*.92));gl.uniform1f(pL.u.uF,f);gl.uniform2f(pL.u.uT,tr0,tr1);gl.uniform1f(pL.u.uV,noite);linhas(de,n);}
  gl.disable(gl.BLEND);solido(0,V01,1);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
  traco(0,L01,1);
  usa(pG);gl.uniform3fv(pG.u.uO,OR);gl.uniform2f(pG.u.uV2,noite,1-e2);gl.bindVertexArray(vG);gl.drawArrays(gl.TRIANGLES,0,G.length/NG);
  if(Math.max.apply(0,la)>0){usa(pH);gl.uniform1fv(pH.u.uQ,la);gl.uniform1f(pH.u.uV,noite);gl.bindVertexArray(vH);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,LAMP.length);}
  traco(L2+4,4,1);
  if(ro>.002){var n=V.length/NV-V01;
    gl.depthMask(true);gl.colorMask(false,false,false,false);solido(V01,n,1);
    gl.colorMask(true,true,true,true);gl.depthMask(false);solido(V01,n,ro);traco(L01,L2-L01,ro);traco(L2,4,ro);}
}
var ok=false;try{ok=init();}catch(e){ok=false;}
if(!ok){cv.remove();casa.style.background='url('+imagemReserva+') center/contain no-repeat';return function(){casa.style.background='';};}
var t=MONTAGEM?0:TA,ant=0,vis=false,perdido=false,rq=0,calmo=matchMedia('(prefers-reduced-motion: reduce)');
function parado(){return calmo.matches;}
function passo(ts){rq=0;if(!vis||perdido||document.hidden)return;if(ant)t+=Math.min(.1,(ts-ant)/1000);ant=ts;desenha(t,parado());if(!parado())rq=requestAnimationFrame(passo);}
function arranca(){ant=0;if(!rq)rq=requestAnimationFrame(passo);}
function perde(e){e.preventDefault();perdido=true;}
function recupera(){if(init()){perdido=false;arranca();}}
medir();
var tamanho=new ResizeObserver(function(){medir();if(!perdido&&(t>0||parado()))desenha(t,parado());});
/* a montagem só começa com 40% da maquete à vista; pausa quando sai do ecrã */
var olho=new IntersectionObserver(function(e){var u=e[e.length-1];if(!u.isIntersecting)vis=false;else if(!vis&&(t>0||u.intersectionRatio>=.4)){vis=true;arranca();}},{threshold:[0,.4]});
tamanho.observe(casa);olho.observe(casa);
document.addEventListener('visibilitychange',arranca);
calmo.addEventListener('change',arranca);
cv.addEventListener('webglcontextlost',perde);
cv.addEventListener('webglcontextrestored',recupera);
return function(){
  cancelAnimationFrame(rq);vis=false;tamanho.disconnect();olho.disconnect();
  document.removeEventListener('visibilitychange',arranca);calmo.removeEventListener('change',arranca);
  cv.removeEventListener('webglcontextlost',perde);cv.removeEventListener('webglcontextrestored',recupera);
  var x=gl.getExtension('WEBGL_lose_context');if(x)x.loseContext();
  cv.remove();
};
}
