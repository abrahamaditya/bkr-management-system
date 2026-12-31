// Boneka tangan sebagai rumus bentuk (SDF). Setiap boneka menjadi satu shader yang dirender dengan ray marching.
const f = (n) => (Number.isInteger(n) ? `${n}.` : `${n}`)
const v = (...n) => `vec3(${n.map(f).join(',')})`
export const hex = (c) => { const n = parseInt(c.slice(1), 16); return `lin(vec3(${[n >> 16, (n >> 8) & 255, n & 255].map((x) => f(+(x / 255).toFixed(4))).join(',')}))` }
export const M = { SKIN: 1, HAIR: 2, EYE: 3, THREAD: 4, NOSE: 5, MOUTH: 6, TONGUE: 7, CLOTH: 8, SLEEVE: 9, ACCENT: 10, WHITE: 11, CUFF: 12, HAT: 13, PLASTIC: 14, INNER: 15, YARN: 17 }

export const COMMON = `#version 300 es
precision highp float; precision highp int;
uniform vec2 res; uniform vec4 view; out vec4 o;
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float noise(vec3 x){vec3 i=floor(x),u=fract(x);u=u*u*(3.-2.*u);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),u.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),u.x),u.y),
 mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),u.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),u.x),u.y),u.z);}
float curls(vec3 x){vec3 i=floor(x),u=fract(x);float m=1.;for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++)for(int c=-1;c<=1;c++){vec3 g=vec3(a,b,c);vec3 r=g+.5+.38*sin(6.28*vec3(hash(i+g),hash(i+g+7.),hash(i+g+13.)))-u;m=min(m,dot(r,r));}return sqrt(m);}
float ell(vec3 p,vec3 r){float a=length(p/r),b=length(p/(r*r));return a<1e-4?-min(r.x,min(r.y,r.z)):a*(a-1.)/b;}
float cap(vec3 p,vec3 a,vec3 b,float r,float s){vec3 q=p-a,d=b-a;float h=clamp(dot(q,d)/dot(d,d),0.,1.);return length(q-d*h)-mix(r,s,h);}
float ring(vec3 p,float R,float r){return length(vec2(length(p.xy)-R,p.z))-r;}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
void u(inout vec2 h,float d,float m){if(d<h.x)h=vec2(d,m);}
vec3 headSpace(vec3 p);
`

export const RENDER = `
float grain(vec3 p,float m){
 if(m<.5)return 0.;
 if(m==3.||m==14.)return 0.;
 if(m==12.||m==13.)return .010*noise(p*46.)+.004*noise(p*95.);
 if(m==2.)return .006*noise(p*vec3(60,24,60));
 vec3 w=p+.05*vec3(noise(p*9.),noise(p*9.+5.),0.);return .0045*noise(p*22.)+.0065*noise(w*vec3(74.,40.,74.))+.0055*noise(w.yxz*vec3(96.,60.,96.))+.0035*noise(p*150.);}
vec3 normalAt(vec3 p,float m){vec3 n=vec3(0.),g=vec3(0.);
 for(int i=min(0,int(res.x)-9);i<4;i++){vec3 e=2.*vec3(float(((i+3)>>1)&1),float((i>>1)&1),float(i&1))-1.;n+=e*map(p+e*.0016).x;g+=e*grain(p+e*.006,m);}
 n=normalize(n);g/=.024;return normalize(n-1.05*(g-dot(g,n)*n));}
float shadow(vec3 p,vec3 l){float r=1.,t=.03;for(int i=0;i<34;i++){float h=map(p+l*t).x;r=min(r,7.*h/t);t+=clamp(h,.025,.16);if(r<.004||t>2.6)break;}return smoothstep(0.,1.,clamp(r,0.,1.));}
float occ(vec3 p,vec3 n){float a=0.,s=1.;for(int i=0;i<5;i++){float h=.02+.075*float(i);a+=(h-map(p+n*h).x)*s;s*=.72;}return clamp(1.-1.25*a,0.,1.);}
void main(){
 vec2 uv=(gl_FragCoord.xy+view.xy)/res*2.-1.;
 vec3 ro=vec3(0.,view.w+.25,7.5),ta=vec3(0.,view.w,0.);
 vec3 w=normalize(ta-ro),r=normalize(cross(w,vec3(0,1,0))),up=cross(r,w);
 vec3 rd=normalize(uv.x*r*view.z+uv.y*up*view.z+w*length(ta-ro));
 float t=5.4;vec2 h=vec2(0);bool hit=false;
 for(int i=0;i<190;i++){h=map(ro+rd*t);if(h.x<.0007){hit=true;break;}t+=h.x*.72;if(t>10.)break;}
 if(!hit&&h.x>.012){o=vec4(0);return;}
 vec3 p=ro+rd*t;float m=h.y;vec3 n=normalAt(p,m);
 vec3 a=paint(p,m);
 bool gloss=m==3.||m==14.;bool wet=m==6.||m==7.;
 vec3 l=normalize(vec3(-.55,.85,.95)),f=normalize(vec3(.95,.15,.75)),b=normalize(vec3(.55,.55,-.75));
 float ao=occ(p,n),sh=shadow(p+n*.012,l),nv=clamp(-dot(n,rd),0.,1.);
 float wrap=gloss?.15:.32;
 float d=clamp((dot(n,l)+wrap)/(1.+wrap),0.,1.);d*=mix(sh,1.,.16);
 vec3 col=a*d*vec3(1.,.96,.90)*1.62;
 col+=a*clamp(dot(n,f)*.5+.5,0.,1.)*vec3(.62,.72,1.)*.30*ao;
 col+=a*mix(vec3(.62,.50,.46),vec3(.92,.97,1.08),n.y*.5+.5)*.52*ao;
 if(m==1.||m==5.)col+=a*vec3(1.,.28,.16)*.20*pow(1.-abs(dot(n,l)),2.)*ao;
 float rim=pow(1.-nv,2.6);
 if(!gloss&&!wet)col+=(a*.75+.10)*rim*.62*(.55+.45*clamp(dot(n,b)+.5,0.,1.))*ao*(.75+.5*noise(p*70.));
 col+=a*clamp(dot(n,b),0.,1.)*.45*ao;
 vec3 hv=normalize(l-rd);
 if(gloss){col+=vec3(1.)*pow(clamp(dot(n,hv),0.,1.),90.)*1.1*sh+rim*.12;}
 else if(wet)col+=vec3(1.)*pow(clamp(dot(n,hv),0.,1.),30.)*.18*sh;
 else if(m==2.)col+=(a+.05)*pow(clamp(dot(n,hv),0.,1.),14.)*.55*sh;
 col*=1.02;col=col*(1.+col*.10)/(1.+col*.42);
 o=vec4(pow(clamp(col,0.,1.),vec3(1./2.2)),1.);
}`

const both = (code) => `for(int i=0;i<2;i++){float s=i==0?-1.:1.;vec3 e=vec3(q.x*s,q.y,q.z);${code}}`

/** Rambut benang: gurat dari ubun-ubun ke bawah. */
const STRANDS = `float strand=.010*sin(atan(q.x,q.z+.16)*44.+3.*noise(q*5.));`
const cut = (n, t, bangs = 0) => `(${f(t)}-dot(q,normalize(${v(...n)}))${bangs ? `+${f(bangs)}*abs(sin(q.x*9.5+.4))*smoothstep(-.1,.4,q.z)` : ''})`
const HAIRS = {
  pendek: () => `{${STRANDS}float d=smax(ell(q-vec3(0,.06,-.05),vec3(.87,.78,.77)),${cut([0, 0.9, -0.43], 0.265, 0.04)},.05)+strand;
   d=smin(d,cap(q,vec3(-.28,.70,.34),vec3(.20,.92,.52),.19,.12)+strand,.14);d=smin(d,cap(q,vec3(-.05,.74,.28),vec3(.42,.80,.44),.17,.08)+strand,.12);u(h,d*.8,2.);}`,
  keriting: () => `{float b=smax(ell(q-vec3(0,.12,-.08),vec3(.95,.84,.84)),${cut([0, 0.88, -0.47], 0.245)},.08);if(b<.22)b+=.11*curls(q*6.2)-.055;else b-=.05;u(h,b*.7,2.);}`,
  kepang: () => `{${STRANDS}float d=smax(ell(q-vec3(0,.05,-.05),vec3(.865,.775,.77)),${cut([0, 0.74, -0.67], 0.055, 0.045)},.05)+strand;u(h,d*.8,2.);
   ${both(`float c=1e5;for(int k=0;k<4;k++){float g=float(k);vec3 z=e-vec3(.90+.05*g,-.02-.215*g,.10+.05*g);z.xy=rot(k%2==0?.5:-.5)*z.xy;c=smin(c,ell(z,vec3(.165-.012*g,.145,.15-.01*g))+.007*sin(z.x*70.+z.y*50.),.035);}
     c=smin(c,cap(e,vec3(1.06,-.80,.26),vec3(1.12,-.98,.28),.075,.12)+.008*sin(e.x*90.),.02);u(h,c*.75,2.);
     vec3 z=e-vec3(.90,.17,.18);z.xy=rot(-.25)*z.xy;u(h,min(ell(vec3(abs(z.x)-.15,z.y,z.z),vec3(.15,.105-.0,.06)),length(z)-.065),10.);u(h,ring(vec3(e.x-1.06,e.z-.25,e.y+.76),.075,.032),10.);`)}}`,
  cepol: () => `{${STRANDS}float d=smax(ell(q-vec3(0,.05,-.05),vec3(.865,.775,.77)),${cut([0, 0.76, -0.65], 0.08, 0.045)},.05)+strand;u(h,d*.8,2.);
   ${both(`vec3 z=e-vec3(.56,.76,-.04);float w=atan(z.y,z.x);float c=ell(z,vec3(.30,.29,.28))+.014*sin(length(z.xy)*48.+w*2.);u(h,c*.75,2.);vec3 y=e-vec3(.42,.585,.20);y.xy=rot(-.55)*y.xy;u(h,min(ell(vec3(abs(y.x)-.13,y.y,y.z),vec3(.13,.095,.06)),length(y)-.06),10.);`)}}`,
  bob: () => `{${STRANDS}float d=smax(ell(q-vec3(0,.05,-.05),vec3(.875,.785,.78)),${cut([0, 0.74, -0.67], 0.055, 0.035)},.05);
   float c=ell(q-vec3(0,-.10,-.16),vec3(.99,.88,.72));c=smax(c,-ell(q-vec3(0,-.16,.62),vec3(.745,.72,.80)),.06);c=smax(c,-q.y-.66,.10);u(h,(smin(d,c,.05)+strand)*.75,2.);
   float k=smax(ell(q-vec3(0,.05,-.05),vec3(.935,.850,.84)),abs(dot(q,normalize(vec3(0,.30,1.)))-.30)-.062,.03);u(h,smax(k,-q.y+.12,.02),10.);
   vec3 z=q-vec3(.50,.70,.16);z.xy=rot(.62)*z.xy;u(h,min(ell(vec3(abs(z.x)-.17,z.y,z.z),vec3(.17,.125,.07)),length(z)-.075),10.);}`,
  jabrik: () => `{${STRANDS}float d=smax(ell(q-vec3(0,.05,-.05),vec3(.86,.765,.765)),${cut([0, 0.9, -0.43], 0.27, 0.045)},.05);
   for(int k=0;k<7;k++){float g=float(k)-3.;d=smin(d,cap(q,vec3(g*.19,.62-.018*g*g,.12),vec3(g*.285+.04,1.02-.045*g*g,.26),.17,.045),.10);}u(h,(d+strand)*.75,2.);}`,
  panjang: () => `{${STRANDS}float d=smax(ell(q-vec3(0,.05,-.05),vec3(.875,.785,.78)),${cut([0.30, 0.74, -0.60], 0.10)},.05);
   float c=1e5;${both(`c=smin(c,cap(e,vec3(.78,.20,-.02),vec3(.90,-.78,.16),.17,.20)+.02*sin(e.y*13.),.12);`)}u(h,(smin(d,c,.10)+strand)*.75,2.);
   vec3 z=q-vec3(.60,.55,.42);z.xy=rot(.6)*z.xy;for(int k=0;k<5;k++){float g=6.2832*float(k)/5.;u(h,ell(z-vec3(.085*cos(g),.085*sin(g),0.),vec3(.07,.07,.05)),10.);}u(h,length(z-vec3(0,0,.03))-.055,11.);}`,
  topi: () => `{${STRANDS}float d=smax(ell(q-vec3(0,.03,-.06),vec3(.86,.75,.76)),${cut([0, 0.86, -0.51], 0.06)},.05)+strand;u(h,d*.8,2.);
   float c=smax(ell(q-vec3(0,.12,-.03),vec3(.93,.84,.84)),.27-dot(q,normalize(vec3(0,.95,-.30))),.03);u(h,c,13.);vec3 z=q-vec3(0,.42,.80);z.yz=rot(-.16)*z.yz;u(h,smax(ell(z,vec3(.62,.075,.50)),-z.z-.22,.03),10.);u(h,ell(q-vec3(0,.96,-.03),vec3(.09,.05,.09)),10.);}`,
  kupluk: () => `{${STRANDS}float d=smax(ell(q-vec3(0,.03,-.06),vec3(.86,.75,.76)),${cut([0, 0.86, -0.51], 0.05, 0.05)},.05)+strand;u(h,d*.8,2.);
   vec3 k=normalize(vec3(0,.95,-.31));float y=dot(q,k),a=atan(q.x,q.z);float c=smax(ell(q-vec3(0,.12,-.03),vec3(.92,.86,.84)),.27-y,.03)+.012*cos(a*30.)*smoothstep(1.,.5,y);u(h,c*.8,13.);
   float b=smax(ell(q-vec3(0,.10,-.03),vec3(.985,.90,.90)),abs(y-.35)-.105,.07)+.014*cos(a*34.);u(h,b*.8,10.);float g=length(q-vec3(0,1.06,-.08))-.20;if(g<.12)g+=.07*curls(q*13.)-.02;u(h,g*.7,11.);}`,
}

const OUTFITS = {
  // Overall dengan kaus lengan panjang.
  overall: { map: `${both(`u(h,ell(vec3(p.x*s,p.y,p.z)-vec3(.235,-.40,.455),vec3(.06,.06,.035)),14.);`)}u(h,smax(ell(p-vec3(0,-.66,.44),vec3(.21,.17,.09)),p.y+.60,.03),10.);`, sleeve: 9,
    paint: `float bib=smoothstep(.012,0.,max(abs(p.x)-.29,p.y+.34));float strap=smoothstep(.012,0.,abs(abs(p.x)-.235)-.062);float down=smoothstep(.012,0.,p.y+.62);a=mix(SLV,a,max(max(bib,strap),down)*step(0.,p.z)+(1.-step(0.,p.z)));` },
  // Rompi leher V, kerah, dan dasi.
  rompi: { map: `${both(`vec3 z=vec3(p.x*s,p.y,p.z)-vec3(.15,-.20,.40);z.xy=rot(.62)*z.xy;u(h,ell(z,vec3(.17,.085,.05)),11.);`)}u(h,ell(p-vec3(0,-.27,.47),vec3(.075,.06,.05)),10.);vec3 z=p-vec3(0,-.47,.475);u(h,ell(z,vec3(.075+.03*smoothstep(.15,-.15,z.y),.19,.04)),10.);`, sleeve: 9,
    paint: `float vn=smoothstep(.012,0.,abs(p.x)*1.15-(p.y+.72)*.62);a=mix(a,SLV,vn*step(0.,p.z)*step(-.72,p.y));float edge=smoothstep(.034,.024,abs(abs(p.x)*1.15-(p.y+.72)*.62-.02))*step(-.76,p.y)*step(0.,p.z);a=mix(a,a*.62,edge);` },
  // Gaun polkadot dengan kerah bulat.
  gaun: { map: `${both(`vec3 z=vec3(p.x*s,p.y,p.z)-vec3(.17,-.235,.385);z.yz=rot(.35)*z.yz;u(h,ell(z,vec3(.20,.125,.055)),11.);`)}for(int k=0;k<3;k++)u(h,ell(p-vec3(0,-.42-.17*float(k),.475+.035*float(k)),vec3(.05,.05,.03)),14.);`, sleeve: 9,
    paint: `{vec2 g=vec2(atan(p.x,p.z)*2.9,p.y*4.6);g.x+=.5*mod(floor(g.y),2.);vec2 c=fract(g)-.5;a=mix(a,WHT,smoothstep(.24,.19,length(c)));}` },
  // Jaket bertudung dengan saku dan tali.
  jaket: { map: `u(h,length(vec2(length((p-vec3(0,-.17,.03)).xz)-.40,(p.y+.17)*.9))-.115,8.);${both(`vec3 z=vec3(p.x*s,p.y,p.z);u(h,cap(z,vec3(.12,-.27,.50),vec3(.14,-.52,.50),.022,.022),11.);u(h,length(z-vec3(.14,-.54,.50))-.035,11.);`)}u(h,smax(ell(p-vec3(0,-.78,.40),vec3(.33,.17,.17)),p.y+.68,.03),10.);`, sleeve: 8, paint: `` },
  // Kaus garis dengan dasi kupu-kupu.
  garis: { map: `{vec3 z=p-vec3(0,-.25,.47);u(h,min(ell(vec3(abs(z.x)-.14,z.y,z.z),vec3(.135,.10,.06)),length(z)-.06),10.);}`, sleeve: 8,
    paint: `a=mix(a,WHT,smoothstep(.10,.02,abs(fract(p.y*4.4+.2)-.5)-.17));` },
  // Baju dengan tambalan hati.
  hati: { map: `{vec3 z=p-vec3(0,-.56,.475);z.x=abs(z.x);z.xy=rot(.55)*z.xy;u(h,ell(z-vec3(.055,.02,0.),vec3(.105,.165,.04)),10.);}u(h,length(vec2(length((p-vec3(0,-.16,.02)).xz)-.38,p.y+.16))-.075,11.);`, sleeve: 8, paint: `` },
}

/** Bentuk tangan. B pergelangan, D arah lengan, e koordinat lengan. Satu jari yang tegak sendiri mudah disangka jari tengah, jadi tidak dipakai. */
const HAND = {
  /** Sarung tangan dengan jempol ke arah to. */
  mitten: (to) => `vec3 T=${to ? `normalize(${v(...to)})` : 'normalize(vec3(-D.y,D.x,.15))'};float c=cap(e,B+D*.02,B+D*.20,.135,.150);c=smin(c,cap(e,B+D*.05,B+D*.15+T*${to ? '.27' : '.19'},.070,.066),.045);`,
  /** Telapak terbuka ke kamera: empat jari ke arah to, jempolnya di sisi kepala. */
  open: (to) => `vec3 U=normalize(${v(...to)}),W=normalize(vec3(-U.y,U.x,0.)),C=B+D*.15;float c=smin(cap(e,B-D*.02,C,.120,.130),cap(e,C-W*.045,C+W*.045+U*.02,.135,.130),.05);
   for(int k=0;k<4;k++){float g=float(k)-1.5;c=smin(c,cap(e,C+W*.075*g+U*.07,C+W*.118*g+U*(.300-.018*g*g),.056,.050),.018);}
   c=smin(c,cap(e,C+W*.06-U*.02,C+W*.235+U*.095,.060,.052),.030);`,
  /** Acungan jempol: empat jarinya terlipat di depan, jempolnya tebal di atas. */
  thumb: (to) => `vec3 T=normalize(${v(...to)}),W=normalize(vec3(-T.y,T.x,0.)),C=B+D*.15;float c=smin(cap(e,B-D*.02,C,.120,.130),ell(e-C,vec3(.150,.165,.130)),.05);
   for(int k=0;k<4;k++){float g=float(k);vec3 K=C+T*(.095-.078*g)+vec3(0,0,.105);c=smin(c,cap(e,K-W*(.085-.006*g),K+W*(.075-.008*g),.050,.047),.012);}
   c=smin(c,cap(e,C-W*.035+T*.10,C-W*.020+T*.315,.078,.070),.030);`,
}

/** Satu lengan. at letak pergelangannya, hand bentuk tangannya, to arah jari atau jempolnya. */
const arm = (side, { at, hand = 'mitten', to }, sleeve) => `{float s=${f(side)};vec3 e=vec3(p.x*s,p.y,p.z);vec3 A=vec3(.34,-.30,.06),B=${v(...at)};vec3 D=normalize(B-A);
 u(h,cap(e,A,B-D*.10,.165,.175)+.008*sin(dot(e,D)*26.)*.6,${f(sleeve)});{vec3 k=e-(B-D*.05);u(h,max(length(k-D*dot(k,D))-.195,abs(dot(k,D))-.045)-.012,12.);}
 {${HAND[hand](to)}u(h,c,1.);}}`

const BODY = (sleeve, arms) => `{float t=clamp((-.05-p.y)/.95,0.,1.),g=atan(p.x,p.z);float R=mix(.37,.60,t*t*.55+t*.45)+.020*sin(g*7.+.8)*t*t;
 float d=length(p.xz*vec2(1.,1.18))-R;float b=smax(smax(d,p.y+.06,.12),-p.y-1.6,.05);b=smin(b,ell(p-vec3(0,-.27,0),vec3(.50,.24,.37)),.10);u(h,b*.85,8.);
}
 ${arm(1, arms[0], sleeve)}${arm(-1, arms[1], sleeve)}`

/** Bibir kecil yang agak mencebik, dan alis yang terangkat di tengah. Kelopaknya tetap terbuka supaya tidak tampak lesu. */
const SAD_MOUTH = `{float k=clamp(q.x,-.085,.085);vec3 c=vec3(k,-.292-4.6*k*k,.693-.55*k*k);u(h,(length(q-c)-.021)*.6,4.);}`
const SAD_BROWS = `u(h,min(cap(e,vec3(.165,.535,.555),vec3(.285,.500,.545),.030,.031),cap(e,vec3(.285,.500,.545),vec3(.400,.430,.500),.031,.018)),2.);`

/** Benang rajut: gulungan, lingkaran, dan ujung yang menjuntai. at memakai koordinat badan, atau koordinat kepala kalau onHead. */
const strand = (d, thick, twist = 0) => `u(h,(${d}-${f(thick)}${twist ? `-${f(twist)}*sin(w*44.+k*2.)` : ''})*.75,17.);`
const loop = ({ at, size: [rx, rz], roll = 0, pitch = 0, onHead }) => `{vec3 z=${onHead ? 'q' : 'p'}-${v(...at)};z.xy=rot(${f(roll)})*z.xy;z.yz=rot(${f(pitch)})*z.yz;
 float g=(length(z.xz/vec2(${f(rx)},${f(rz)}))-1.)*${f(Math.min(rx, rz))};float w=atan(z.z,z.x)*${f(rx)},k=atan(z.y,g);float d=length(vec2(g,z.y));${strand('d', 0.034, 0.005)}}`
/** Garis lengkung yang mulus melewati semua titiknya (Catmull-Rom). */
const smooth = (points, steps = 5) => points.slice(1, -2).flatMap((_, i) => {
  const [a, b, c, d] = points.slice(i, i + 4)
  return Array.from({ length: steps }, (_, k) => b.map((_, n) => { const t = k / steps; return +(0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3)).toFixed(3) }))
}).concat([points.at(-2)])
const tail = (points) => { const path = smooth(points); let far = 0; return path.slice(1).map((to, i) => { const from = path[i], start = far; far += Math.hypot(...to.map((n, k) => n - from[k])); return `{vec3 a=${v(...from)},b=${v(...to)};vec3 e=normalize(b-a),y=p-a;float w=dot(y,e)+${f(+start.toFixed(3))};y-=e*dot(y,e);float k=atan(y.y,y.x);${strand('cap(p,a,b,0.,0.)', 0.034, 0.005)}}` }).join('') }
/** Setiap arah lilitan terdiri dari lima helai sejajar. Dari jauh cukup dihitung sebagai bola, supaya gambarnya cepat jadi. */
const ball = ([x, y, z], r) => `{vec3 c=p-${v(x, y, z)};float far=length(c)-${f(r)};if(far>.12)u(h,far-.04,17.);else{u(h,far+.03,17.);${
  [[0.2, 0.3, 0], [1.15, -0.5, 0.012], [-0.9, 0.75, 0.02], [0.5, 1.35, 0.028]].map(([roll, pitch, lift]) =>
    `{vec3 z=c;z.xy=rot(${f(roll)})*z.xy;z.yz=rot(${f(pitch)})*z.yz;float n=clamp(floor(z.y/.056+.5),-2.,2.)*.056;float d=length(vec2(length(z.xz)-sqrt(${f(+(r * r).toFixed(4))}-n*n)-${f(lift)},z.y-n));${strand('d', 0.026)}}`).join('')}}}`
export const YARN = { loop, tail, ball }

const FACE = ({ happy, sad, lashes, brows = true, glasses }) => `
 {float hd=ell(q,vec3(.80,.70,.68));hd=smin(hd,ell(q-vec3(0,-.20,.06),vec3(.68,.49,.60)),.12);
 ${both(`hd=smin(hd,ell(e-vec3(.81,-.03,-.02),vec3(.13,.165,.09)),.05);`)}
 ${sad ? `u(h,hd*.95,1.);${SAD_MOUTH}` : `float top=q.y+${happy ? '.205' : '.235'}-.55*q.x*q.x;float mo=smax(ell(q-vec3(0,${happy ? '-.235' : '-.25'},.60),${happy ? 'vec3(.335,.27,.36)' : 'vec3(.285,.215,.34)'}),top,.03);
 float cv=smax(hd,-mo,.03);u(h,cv*.95,(-mo>hd-.012)?6.:1.);
 u(h,ell(q-vec3(0,${happy ? '-.45' : '-.425'},.47),vec3(.18,.085,.17)),7.);`}
 u(h,ell(q-vec3(0,-.055,.715),vec3(.135,.12,.12)),5.);
 ${both(
   (happy
     ? `{vec3 z=e-vec3(.275,.12,.0);float k=clamp(z.x,-.135,.135);float w=.115-6.2*k*k;vec3 c=vec3(k,w,.655-.42*(k+.05)-.9*k*k*step(0.,k));u(h,(length(z-c)-.034)*.6,4.);}`
     : `u(h,ell(e-vec3(.275,.155,.565),vec3(.190,.215,.140)),3.);`) +
   (lashes && !happy ? `u(h,cap(e,vec3(.43,.27,.61),vec3(.55,.345,.58),.02,.012),4.);u(h,cap(e,vec3(.455,.20,.60),vec3(.585,.245,.55),.02,.012),4.);` : '') +
   (sad ? SAD_BROWS : brows ? `u(h,min(cap(e,vec3(.185,.462,.572),vec3(.300,.490,.545),.026,.031),cap(e,vec3(.300,.490,.545),vec3(.425,.436,.488),.031,.018)),2.);` : '') +
   (glasses ? `{vec3 z=e-vec3(.285,.145,.715);z.xz=rot(.18)*z.xz;u(h,ring(z,.245,.028),14.);u(h,cap(e,vec3(.52,.17,.67),vec3(.84,.10,.06),.022,.022),14.);}` : ''),
 )}${glasses ? `u(h,cap(q,vec3(-.05,.16,.765),vec3(.05,.16,.765),.024,.024),14.);` : ''}}`

const KID_PAINT = (c) => `
 vec3 SLV=${hex(c.sleeve ?? c.cloth)},WHT=${hex(c.white ?? '#fff8ec')};
 vec3 q=headSpace(p);vec3 a=vec3(1.);
 if(m==1.){a=${hex(c.skin)};if(p.y>-.18||abs(q.x)<.3){vec2 c=vec2(abs(q.x)-.50,q.y+.12);a=mix(a,${hex(c.blush ?? '#f2707c')},.55*smoothstep(.20,.03,length(c))*step(.1,q.z));}}
 else if(m==2.)a=${hex(c.hair)}*(.82+.36*noise(q*vec3(26,7,26)));
 else if(m==3.){vec2 c=vec2(abs(q.x)-.275+${f(c.look?.[0] ?? 0)}*sign(q.x),q.y-.140-${f(c.look?.[1] ?? 0)});float r=length(c+vec2(.022,0.));a=vec3(.93);a=mix(a,lin(vec3(.30,.17,.10)),smoothstep(.115,.105,r));a=mix(a,vec3(.006),smoothstep(.092,.082,r));vec2 k=vec2(q.x-sign(q.x)*.253+${f(c.look?.[0] ?? 0)},q.y-.140-${f(c.look?.[1] ?? 0)});a=mix(a,vec3(1.5),smoothstep(.040,.030,length(k-vec2(-.035,.045))));a=mix(a,vec3(1.1),smoothstep(.020,.013,length(k-vec2(.035,-.04))));}
 else if(m==4.)a=lin(vec3(.13,.09,.12));
 else if(m==5.)a=${hex(c.nose)};
 else if(m==6.)a=lin(vec3(.42,.07,.10))*.8;
 else if(m==7.)a=lin(vec3(.95,.42,.45));
 else if(m==8.){a=${hex(c.cloth)};CLOTH}
 else if(m==9.)a=SLV;
 else if(m==10.)a=${hex(c.accent)};
 else if(m==11.)a=WHT;
 else if(m==12.)a=${hex(c.cuff ?? c.accent)};
 else if(m==13.)a=${hex(c.hat ?? c.cloth)};
 else if(m==14.)a=${hex(c.plastic ?? c.accent)};
 else if(m==17.)a=${hex(c.yarn ?? c.accent)};
 if(m!=3.&&m!=14.&&m!=6.)a*=.90+.20*noise(p*34.);
 return a;`

export function kidShader(c, mood) {
  const happy = mood === 'happy', sad = mood === 'sad'
  const outfit = OUTFITS[c.outfit]
  const turn = `vec3 headSpace(vec3 p){vec3 q=p-vec3(0,-.10,0);q.xy=rot(${f(c.tilt ?? 0)})*q.xy;q.xz=rot(${f(c.yaw ?? 0)})*q.xz;return q-vec3(0,.65,0);}`
  return `${COMMON}${turn}
  vec2 map(vec3 p){vec2 h=vec2(1e5,0.);vec3 q=headSpace(p);
  ${FACE({ happy, sad, lashes: c.lashes, glasses: c.glasses })}
  ${HAIRS[c.style]()}
  ${BODY(outfit.sleeve, c.arms)}
  ${outfit.map}
  ${c.tangle ?? ''}
  return h;}
  vec3 paint(vec3 p,float m){${KID_PAINT(c).replace('CLOTH', outfit.paint)}}
  ${RENDER}`
}
