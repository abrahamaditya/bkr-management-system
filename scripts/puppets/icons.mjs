// Ikon flanel untuk tugas pelayanan, bagian formulir, dan kartu menu, dengan cara menggambar yang sama seperti bonekanya.
import { COMMON, hex, RENDER } from './shapes.mjs'

const HELP = `
float bx(vec3 p,vec3 b,float r){vec3 d=abs(p)-b+r;return length(max(d,0.))+min(max(d.x,max(d.y,d.z)),0.)-r;}
float cyl(vec3 p,float R,float h,float r){vec2 d=vec2(length(p.xz)-R,abs(p.y)-h)+r;return min(max(d.x,d.y),0.)+length(max(d,0.))-r;}
float disc(vec3 p,float R,float h,float r){return cyl(p.xzy,R,h,r);}
float bow(vec2 p,vec2 b,float r){vec2 d=abs(p)-b+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}
float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
/* Jahitan jelujur: d jarak ke garisnya, along panjang sepanjang garis itu. */
float sew(float d,float along){return smoothstep(.034,.020,abs(d))*smoothstep(-.35,-.05,sin(along*26.));}
float heart(vec2 p){p.x=abs(p.x);p.y+=.42;if(p.x+p.y>1.)return length(p-vec2(.25,.75))-.35355;vec2 a=p-vec2(0.,1.),b=p-.5*max(p.x+p.y,0.);return sqrt(min(dot(a,a),dot(b,b)))*sign(p.x-p.y);}
float star(vec2 p,float r){vec2 k=vec2(.809017,-.587785),l=vec2(-k.x,k.y);p.x=abs(p.x);p-=2.*max(dot(k,p),0.)*k;p-=2.*max(dot(l,p),0.)*l;p.x=abs(p.x);p.y-=r;vec2 b=.48*vec2(-k.y,k.x)-vec2(0.,1.);float h=clamp(dot(p,b)/dot(b,b),0.,r);return length(p-b*h)*sign(p.y*b.x-p.x*b.y);}
/* Bentuk datar yang diberi tebal, dengan tepi membulat. */
float puff(float d,float z,float t,float r){return smax(d,abs(z)-t,r);}
`
/** Satu tangan. x menjauhi telapak pasangannya. */
const FINGERS = (tip) => `for(int k=0;k<4;k++){float g=float(k)-1.5;${tip}}`

const SMILE = `u(h,ell(vec3(abs(e.x)-.165,e.y-.37,e.z-.395),vec3(.050,.066,.035))*S,29.);{float k=clamp(e.x,-.10,.10);u(h,(length(e-vec3(k,.215+3.2*k*k,.405))-.026)*S*.8,29.);}`
/** Mata terpejam dan mulut terbuka. mouth dan tongue nomor bahannya. */
const SINGING = (mouth, tongue) => `{vec3 w=vec3(abs(e.x)-.175,e.y-.40,e.z-.400);float k=clamp(w.x,-.082,.082);u(h,(length(w-vec3(k,6.*k*k-.03,0.))-.027)*S*.8,29.);}
      u(h,ell(e-vec3(0,.165,.375),vec3(.098,.118,.058))*S,${mouth}.);u(h,ell(e-vec3(0,.105,.415),vec3(.060,.042,.032))*S,${tongue}.);`
/** Satu orang dari kepala sampai dada. at letak lehernya, bun untuk rambut dicepol. */
const PERSON = ([x, y, z], size, shirt, hair, { bun = false, face = SMILE } = {}) => `{vec3 e=(q-vec3(${[x, y, z].map((n) => n.toFixed(3)).join(',')}))/${size.toFixed(3)};float S=${size.toFixed(3)};
      u(h,ell(e-vec3(0,.40,0.),vec3(.47,.44,.42))*S,1.);u(h,ell(vec3(abs(e.x)-.46,e.y-.36,e.z),vec3(.09,.11,.07))*S,1.);
      u(h,smax(ell(e-vec3(0,.46,-.04),vec3(.525,.49,.48)),.15-dot(e-vec3(0,.38,0.),normalize(vec3(.12,.86,-.50))),.05)*S,${hair}.);${bun ? `u(h,(length(e-vec3(0,1.00,-.06))-.20)*S,${hair}.);` : ''}
      u(h,smax(ell(e-vec3(0,-.66,0.),vec3(.52,.66,.40)),-e.y-.86,.12)*S,${shirt}.);
      ${face}}`
/** Lencana tambah di sudut kanan bawah. */
const PLUS = `{vec3 z=q-vec3(.66,-.66,.52);u(h,disc(z,.44,.10,.07),27.);u(h,min(bx(z-vec3(0,0,.12),vec3(.25,.075,.05),.04),bx(z-vec3(0,0,.12),vec3(.075,.25,.05),.04)),28.);}`
const CALENDAR = `u(h,bx(q-vec3(0,-.12,0.),vec3(.96,.92,.17),.15),20.);u(h,bx(q-vec3(0,.60,.02),vec3(.98,.27,.19),.13),21.);
      for(int i=0;i<2;i++){float s=i==0?-1.:1.;u(h,cap(q,vec3(.44*s,.72,.10),vec3(.44*s,1.08,.10),.085,.085),22.);}`
const DAYS = `for(int k=0;k<6;k++){vec2 c=vec2(float(k%3)-1.,float(k/3))*vec2(.52,-.46)+vec2(0.,-.06);u(h,bx(q-vec3(c,.17),vec3(.155,.145,.05),.05),k==4?24.:23.);}`
const CALENDAR_PAINT = `if(m==21.)a=mix(a,THR,sew(q.y-.40,q.x)*step(.1,q.z));`

/** turn: miring dan arah hadap. colors dipakai bahan 20, 21, dan seterusnya. Bahan 1 adalah kulit. */
/** Angka di medali, sebagai garis. a0 dan a1 sudut awal dan akhir lengkungnya. */
const ARC = `float arc(vec2 p,float r,float a0,float a1){float m=.5*(a0+a1),w=.5*(a1-a0),t=atan(p.y,p.x)-m;t=clamp(atan(sin(t),cos(t)),-w,w)+m;return length(p-r*vec2(cos(t),sin(t)));}`
const DIGITS = {
  1: `min(seg(n,vec2(-.17,.21),vec2(.04,.36)),seg(n,vec2(.04,.36),vec2(.04,-.36)))`,
  2: `min(min(arc(n-vec2(0.,.15),.21,-.75,2.95),seg(n,vec2(.153,.007),vec2(-.20,-.36))),seg(n,vec2(-.20,-.36),vec2(.23,-.36)))`,
  3: `min(arc(n-vec2(-.01,.18),.18,-1.57,2.75),arc(n-vec2(-.01,-.18),.18,-2.75,1.57))`,
}
/** Medali peringkat: cakram bergerigi di bawah dua helai pita. */
const medal = (digit, [face, rim, ribbon, ink]) => ({
  turn: [0, -0.2], at: [0, 0.04], colors: [face, rim, ribbon, ink],
  map: `for(int i=0;i<2;i++){float s=i==0?-1.:1.;vec3 z=q-vec3(.40*s,.74,-.10);z.xy=rot(-.46*s)*z.xy;u(h,bx(z,vec3(.29,.46,.075),.07),22.);}
    {vec3 z=q-vec3(0.,-.22,0.);float l=length(z.xy);u(h,puff(l-.93-.035*cos(atan(z.y,z.x)*16.),z.z,.15,.10)*.85,20.);u(h,puff(abs(l-.80)-.045,z.z-.15,.045,.04)*.9,21.);
    vec2 n=z.xy/1.42;u(h,puff(${DIGITS[digit]}*1.42-.145,z.z-.17,.075,.055)*.8,23.);}`,
  paint: `if(m==22.){float s=sign(q.x);vec2 z=rot(-.46*s)*(q.xy-vec2(.40*s,.74));a=mix(a,THR,sew(abs(z.x)-.205,z.y));}`,
})

/** Dua not yang disatukan. at letaknya, body dan beam nomor bahannya. */
const NOTES = ([x, y, z], size, body, beam) => `{vec3 o=(q-vec3(${[x, y, z].map((n) => n.toFixed(3)).join(',')}))/${size.toFixed(3)};float S=${size.toFixed(3)};
      for(int i=0;i<2;i++){float s=i==0?-1.:1.;vec3 z=o-vec3(.58*s-.13,-.74+.10*s,0.);z.xy=rot(-.42)*z.xy;u(h,ell(z,vec3(.43,.33,.27))*S,${body}.);
      u(h,bx(o-vec3(.58*s+.17,.10+.10*s,0.),vec3(.115,.86,.13),.10)*S,${body}.);}
      {vec3 z=o-vec3(.17,.86,0.);z.y-=z.x*.172;u(h,bx(z,vec3(.695,.225,.175),.13)*S,${beam}.);}}`

const ICONS = {
  'medal-1': medal(1, ['#ffc62f', '#e89a12', '#ef4d6d', '#6b3d00']),
  'medal-2': medal(2, ['#cdd3e8', '#97a1c6', '#3b83ee', '#363c62']),
  'medal-3': medal(3, ['#e39a62', '#b9672f', '#2fa565', '#5a2609']),
  mic: {
    turn: [-0.62, 0.25], at: [0.06, 0.06], colors: ['#b9b4d6', '#ffc93c', '#ef4d8d', '#fff6e6'],
    map: `u(h,length(q-vec3(0,.66,0))-.53,20.);u(h,cyl(q-vec3(0,.15,0),.40,.105,.06),21.);u(h,cap(q,vec3(0,0,0),vec3(0,-1.12,0),.31,.215),22.);u(h,ell(q-vec3(0,-.36,.27),vec3(.085,.14,.055)),23.);`,
    paint: `if(m==20.){vec3 z=q-vec3(0,.66,0);float g=min(abs(fract(atan(z.x,z.z)*2.4)-.5),abs(fract(z.y*4.6)-.5));a=mix(a*.62,a,smoothstep(.03,.13,g));}if(m==22.)a=mix(a,THR,sew(q.y+.92,atan(q.x,q.z)*.62));`,
  },
  pray: {
    turn: [0, -0.62], at: [0, 0.1], colors: ['#3b83ee', '#ffc93c'], skin: '#efb48a',
    map: `for(int i=0;i<2;i++){float s=i==0?-1.:1.;vec3 e=vec3(q.x*s,q.y,q.z);
      float c=ell(e-vec3(.155,-.12,0.),vec3(.165,.46,.37));${FINGERS(`c=smin(c,cap(e,vec3(.135,.10,.205*g),vec3(.085,.98-.075*abs(g-.4),.165*g+.02),.128,.105),.035);`)}
      c=smin(c,cap(e,vec3(.17,-.20,.34),vec3(.12,.30,.50),.125,.105),.05);u(h,c,1.);
      u(h,cap(e,vec3(.29,-.66,0.),vec3(.50,-.98,0.),.36,.40),20.);u(h,cap(e,vec3(.225,-.545,0.),vec3(.27,-.62,0.),.375,.375),21.);}`,
    paint: `if(m==21.)a*=.86+.14*smoothstep(-.4,.4,sin(atan(q.z,q.x)*22.));`,
  },
  /** Memimpin doa persiapan: bernyanyi sambil berdoa. */
  doper: {
    turn: [0, -0.16], at: [0, 0], colors: ['#3b83ee', '#33201a', '#ffc93c', '#7d2036', '#f58fa6', '#8d6be8', '#7450d6'],
    map: `${PERSON([-0.24, 0.02, -0.12], 1.36, 20, 21, { face: SINGING(23, 24) })}
      {vec3 e=q-vec3(-.24,.02,-.12);vec3 w=vec3(abs(e.x),e.yz);
      u(h,cap(w,vec3(.60,-.74,.18),vec3(.25,-.82,.66),.215,.175),20.);u(h,cap(w,vec3(.25,-.82,.66),vec3(.17,-.74,.72),.190,.185),22.);
      float c=ell(w-vec3(.085,-.47,.80),vec3(.105,.27,.175));c=smin(c,cap(w,vec3(.080,-.40,.80),vec3(.045,-.10,.80),.105,.075),.05);c=smin(c,cap(w,vec3(.10,-.52,.90),vec3(.06,-.30,.98),.070,.058),.03);u(h,c,1.);}
      ${NOTES([0.94, 0.62, 0.1], 0.42, 25, 26)}`,
    paint: `if(m==20.)a*=.94;if(m==22.)a*=.88+.12*sin(q.x*60.);`,
  },
  wave: {
    turn: [-0.2, 0.18], at: [0.02, -0.04], colors: ['#f0609c', '#fff3f8'], skin: '#f1bb92',
    map: `{float c=ell(q-vec3(0,-.08,0.),vec3(.47,.50,.25));${FINGERS(`c=smin(c,cap(q,vec3(.225*g,.18,0.),vec3(.335*g,.98-.10*g*g+.03*g,.02),.150,.128),.05);`)}
      c=smin(c,cap(q,vec3(-.30,-.22,.05),vec3(-.82,.20,.10),.165,.135),.08);u(h,c,1.);}
      u(h,cyl(q-vec3(0,-.98,0.),.47,.34,.12),20.);u(h,cyl(q-vec3(0,-.66,0.),.47,.13,.10),21.);`,
    paint: `if(m==1.)a=mix(a,a*.80,smoothstep(.030,.012,min(abs(seg(q.xy,vec2(-.24,-.02),vec2(.22,.10))-.0),seg(q.xy,vec2(-.20,-.20),vec2(.16,-.10))))*step(0.,q.z)*.6);if(m==20.)a=mix(a,THR,sew(q.y+1.02,atan(q.x,q.z)*.9));`,
  },
  note: {
    turn: [0.1, 0.3], at: [0, 0.02], colors: ['#8d6be8', '#7450d6'],
    map: NOTES([0, 0, 0], 1, 20, 21),
    paint: `if(m==21.){float y=q.y-.86-(q.x-.17)*.172;a=mix(a,THR,sew(abs(y)-.115,q.x*1.1)*step(0.,q.z)*step(abs(q.x-.17),.60));}`,
  },
  keyboard: {
    turn: [-0.1, 0.34], at: [0, 0], colors: ['#f08a2c', '#fffaf0', '#33294f', '#ffd25e', '#7450d6'],
    map: `u(h,bx(q,vec3(1.18,.80,.20),.17),20.);
      for(int k=0;k<7;k++)u(h,bx(q-vec3((float(k)-3.)*.292,-.21,.20),vec3(.130,.44,.085),.05),21.);
      for(int k=0;k<6;k++)if(k!=2)u(h,bx(q-vec3((float(k)-2.5)*.292,-.03,.31),vec3(.080,.27,.075),.045),22.);
      for(int k=0;k<2;k++)u(h,disc(q-vec3(-.86+.30*float(k),.50,.22),.105,.07,.04),23.);u(h,bx(q-vec3(.48,.50,.20),vec3(.50,.125,.05),.05),24.);`,
    paint: ``,
  },
  offering: {
    turn: [0.05, -0.2], at: [0, 0.02], colors: ['#2fa565', '#ffc93c', '#fff6e2', '#ffb928'],
    map: `{float c=ell(q-vec3(-.06,-.36,0.),vec3(.94,.78,.66));c=smin(c,cyl(q-vec3(-.06,.34,0.),.36,.30,.10),.34);c=smin(c,cyl(q-vec3(-.06,.80,0.),.30+.34*clamp(q.y-.45,0.,.6),.24,.08)*.8,.10);u(h,c,20.);}
      u(h,length(vec2(length((q.xz-vec2(-.06,0.))*vec2(1.,1.1))-.42,q.y-.46))-.085,21.);
      {vec3 z=q-vec3(-.06,-.40,.64);float d=heart(z.xy/.66)*.66;u(h,puff(d,z.z,.10,.07)*.7,22.);}
      u(h,disc(q-vec3(.86,-.86,.46),.34,.09,.05),23.);u(h,ring(q-vec3(.86,-.86,.55),.23,.035),21.);`,
    paint: `if(m==20.)a=mix(a,THR,sew(q.y+.92,atan(q.x+.06,q.z)*.9));`,
  },
  book: {
    turn: [0.09, -0.42], at: [0, 0.02], colors: ['#3b83ee', '#fff6e2', '#ffcf4a', '#ef4d6a'],
    map: `u(h,bx(q-vec3(.05,0.,0.),vec3(.74,.93,.185),.04),21.);u(h,bx(q-vec3(0,0.,.235),vec3(.80,1.01,.075),.07),20.);u(h,bx(q-vec3(0,0.,-.235),vec3(.80,1.01,.075),.07),20.);u(h,bx(q-vec3(-.755,0.,0.),vec3(.085,1.01,.30),.08),20.);
      u(h,min(bx(q-vec3(.04,.02,.325),vec3(.105,.52,.05),.045),bx(q-vec3(.04,.20,.325),vec3(.35,.105,.05),.045)),22.);u(h,bx(q-vec3(.42,-1.05,.02),vec3(.09,.22,.03),.025),23.);`,
    paint: `if(m==21.)a*=.90+.10*sin(q.z*95.);if(m==20.)a=mix(a,THR,sew(bow(q.xy,vec2(.80,1.01),.10)+.095,q.x+q.y)*step(.25,q.z));`,
  },
  pencil: {
    turn: [-0.72, 0.2], at: [0.02, 0.02], colors: ['#ffc02e', '#f4cfa0', '#3a3350', '#c4c9da', '#f58fb4'],
    map: `{float w=.285+.018*cos(atan(q.x,q.z)*6.);u(h,max(length(q.xz)-w,abs(q.y-.12)-.80)-.02,20.);}
      {float t=clamp((-.66-q.y)/.62,0.,1.);float c=max(length(q.xz)-mix(.300,.035,t),max(q.y+.66,-q.y-1.28));u(h,c*.8-.012,21.);}u(h,cap(q,vec3(0,-1.10,0),vec3(0,-1.30,0),.105,.045),22.);
      u(h,cyl(q-vec3(0,.99,0),.315,.115,.03),23.);u(h,cyl(q-vec3(0,1.22,0),.29,.17,.13),24.);`,
    paint: `if(m==20.){a*=.90+.13*step(0.,sin(atan(q.x,q.z)*3.));a=mix(a,THR,sew(q.y-.72,atan(q.x,q.z)*.6));}if(m==23.)a*=.86+.14*sin(q.y*70.);`,
  },
  box: {
    turn: [0.05, -0.5], at: [0, -0.02], colors: ['#ef5a4c', '#ffc93c', '#fff3dd', '#a53b30'],
    map: `u(h,bx(q-vec3(0,-.36,0.),vec3(.98,.54,.56),.13),20.);u(h,bx(q-vec3(0,.17,0.),vec3(1.04,.145,.62),.11),21.);
      {vec3 z=q-vec3(0,.34,0.);u(h,max(ring(vec3(z.x*.86,z.y,z.z),.42,.105),-z.y-.08),23.);}
      u(h,bx(q-vec3(0,.02,.63),vec3(.17,.20,.07),.06),22.);u(h,disc(q-vec3(0,-.02,.70),.055,.03,.02),23.);`,
    paint: `if(m==20.)a=mix(a,THR,max(sew(bow(q.xy-vec2(0.,-.36),vec2(.98,.54),.13)+.115,q.x+q.y)*step(.5,q.z),sew(bow(q.zy-vec2(0.,-.36),vec2(.56,.54),.13)+.115,q.z+q.y)*step(.9,abs(q.x))));`,
  },
  speaker: {
    turn: [0.05, -0.42], at: [0, 0], colors: ['#5b4bb8', '#ffc93c', '#2e2752', '#f58fb4'],
    map: `u(h,bx(q,vec3(.70,1.12,.42),.17),20.);
      {vec3 z=q-vec3(0,-.38,.42);float c=smax(disc(z,.47,.085,.05),-(length(z-vec3(0,0,.42))-.50),.03);u(h,c,21.);u(h,length(z-vec3(0,0,-.02))-.15,22.);}
      {vec3 z=q-vec3(0,.58,.42);float c=smax(disc(z,.29,.085,.05),-(length(z-vec3(0,0,.30))-.33),.03);u(h,c,23.);u(h,length(z-vec3(0,0,-.01))-.10,22.);}`,
    paint: `if(m==20.)a=mix(a,THR,sew(bow(q.xy,vec2(.70,1.12),.17)+.085,q.x+q.y)*step(.36,q.z));`,
  },
  screen: {
    turn: [0.04, -0.34], at: [0, 0.02], colors: ['#1fb4c9', '#23315e', '#fff6e2', '#178fa1'],
    map: `u(h,bx(q-vec3(0,.24,0.),vec3(1.14,.80,.15),.13),20.);u(h,bx(q-vec3(0,.24,.12),vec3(.97,.63,.055),.05),21.);
      {vec2 z=q.xy-vec2(-.03,.24);float t=max(abs(z.y)*.87+z.x*.5-.155,-z.x-.17)-.05;u(h,max(t,abs(q.z-.18)-.05)*.8-.014,22.);}
      u(h,bx(q-vec3(0,-.70,-.02),vec3(.17,.24,.10),.07),23.);u(h,bx(q-vec3(0,-.98,.02),vec3(.58,.10,.30),.09),20.);`,
    paint: `if(m==20.)a=mix(a,THR,sew(bow(q.xy-vec2(0.,.24),vec2(1.14,.80),.13)+.082,q.x+q.y)*step(.08,q.z)*step(-.6,q.y));`,
  },
  clipboard: {
    turn: [0.1, -0.38], at: [0, 0], colors: ['#c98645', '#fffaf0', '#8b93ad', '#2fa565'],
    map: `u(h,bx(q-vec3(0,-.05,0.),vec3(.86,1.10,.12),.12),20.);u(h,bx(q-vec3(0,-.14,.12),vec3(.70,.90,.05),.04),21.);u(h,bx(q-vec3(0,1.00,.13),vec3(.36,.155,.13),.10),22.);u(h,disc(q-vec3(0,1.16,.10),.15,.09,.06),22.);
      for(int k=0;k<3;k++){float y=.44-.46*float(k);u(h,min(cap(q,vec3(-.52,y,.20),vec3(-.43,y-.09,.20),.043,.043),cap(q,vec3(-.43,y-.09,.20),vec3(-.27,y+.10,.20),.043,.043)),23.);}`,
    paint: `if(m==21.&&q.z>.13){for(int k=0;k<3;k++){float y=.44-.46*float(k);a=mix(a,lin(vec3(.55,.58,.70)),smoothstep(.034,.022,seg(q.xy,vec2(-.05,y),vec2(.50,y))));}}`,
  },
  heart: {
    turn: [0.12, -0.22], at: [0, 0], colors: ['#ef4d8d'],
    map: `{float d=heart(q.xy/1.62)*1.62;float w=.34*sqrt(clamp(-d/.55,0.,1.));float c=max(d,abs(q.z)-w-.10);u(h,smax(d+.04,abs(q.z)-.12-w*.9,.16)*.6,20.);}`,
    paint: `{float d=heart(q.xy/1.62)*1.62;a=mix(a,THR,sew(d+.20,atan(q.y-.05,abs(q.x))*.72)*step(0.,q.z));}`,
  },
  cake: {
    turn: [0, 0.2], at: [0, -0.06], colors: ['#f7a8c6', '#fff6ea', '#62c9a5', '#ffb02e', '#ef4d6a'],
    map: `u(h,cyl(q-vec3(0,-.62,0.),.98,.40,.12),20.);u(h,cyl(q-vec3(0,.02,0.),.70,.32,.12),22.);
      {float g=atan(q.x,q.z);float drip=.10*sin(g*7.)+.05*sin(g*13.+1.);u(h,smax(cyl(q-vec3(0,-.30,0.),1.03,.15+.0,.09),-(q.y+.42-drip),.05)*.8,21.);u(h,smax(cyl(q-vec3(0,.29,0.),.75,.14,.09),-(q.y-.20-drip*.7),.05)*.8,21.);}
      for(int k=0;k<3;k++){float g=(float(k)-1.)*.36;float y=k==1?.0:-.06;vec3 c=vec3(g,.40,k==1?.20:.05);u(h,cap(q,c,c+vec3(0,.36+y,0),.062,.062),k==1?24.:20.);u(h,ell(q-c-vec3(0,.54+y,0),vec3(.072,.115,.072)),23.);}`,
    paint: ``,
  },
  house: {
    turn: [0.02, -0.5], at: [0, -0.02], colors: ['#ffd98a', '#ef5a4c', '#3b83ee', '#fff6e2', '#ffc93c'],
    map: `u(h,bx(q-vec3(0,-.42,0.),vec3(.80,.62,.62),.09),20.);{vec3 z=q-vec3(0,.12,0.);float s=abs(z.x)*.70+z.y*.714;u(h,max(max(s-.60,-z.y-.02),abs(z.z)-.60)-.02,20.);
      vec3 w=vec3(abs(q.x),q.y,q.z)-vec3(.50,.50,0.);w.xy=rot(-.775)*w.xy;u(h,bx(w,vec3(.74,.105,.80),.09),21.);}
      u(h,bx(q-vec3(.52,.86,-.12),vec3(.13,.30,.13),.05),23.);u(h,bx(q-vec3(0,-.66,.62),vec3(.235,.38,.055),.05),22.);u(h,length(q-vec3(.13,-.68,.70))-.045,24.);u(h,ring(q-vec3(0,.20,.63),.17,.055),23.);u(h,disc(q-vec3(0,.20,.61),.15,.04,.02),22.);`,
    paint: `if(m==21.)a=mix(a,THR,sew(abs(q.z)-.68,q.y*1.4));`,
  },
  kids: {
    turn: [0, -0.12], at: [0, -0.04], colors: ['#4a2a1c', '#f0609c', '#3b83ee', '#2c1c22', '#ffc93c'],
    map: `${PERSON([-0.56, 0, -0.1], 0.98, 21, 20, { bun: true })}${PERSON([0.54, -0.06, 0.12], 0.98, 22, 23)}`,
    paint: `if(m==22.||m==21.)a=mix(a,THR,sew(q.y+.62,q.x)*step(0.,q.z));`,
  },
  helper: {
    turn: [0, 0.12], at: [0, -0.02], colors: ['#2fa565', '#33201a', '#ffc93c', '#a8642c', '#ef4d8d'],
    map: `${PERSON([-0.32, 0.12, -0.12], 1.14, 20, 21)}${PERSON([0.62, -0.42, 0.32], 0.7, 22, 23)}{vec3 z=q-vec3(-.36,-.56,.36);float d=heart(z.xy/.44)*.44;u(h,puff(d,z.z,.07,.06)*.7,24.);}`,
    paint: ``,
  },
  trophy: {
    turn: [0.05, -0.28], at: [0, 0], colors: ['#ffc02e', '#7450d6', '#fff6e2', '#e89a12'],
    map: `{float c=smax(ell(q-vec3(0,.62,0.),vec3(.66,.88,.60)),q.y-.86,.06);c=smax(c,-ell(q-vec3(0,.90,0.),vec3(.52,.62,.46)),.05);u(h,c,20.);}
      u(h,length(vec2(length(q.xz*vec2(1.,1.1))-.60,q.y-.86))-.085,23.);u(h,ring(vec3(abs(q.x)-.68,q.y-.46,q.z),.25,.085),23.);
      u(h,cap(q,vec3(0,-.20,0.),vec3(0,-.62,0.),.15,.20),20.);u(h,bx(q-vec3(0,-.88,0.),vec3(.56,.24,.42),.11),21.);
      {vec3 z=q-vec3(0,.36,.57);z.yz=rot(-.22)*z.yz;u(h,puff(star(z.xy,.27),z.z,.07,.05)*.7,22.);}`,
    paint: `if(m==21.)a=mix(a,THR,sew(bow(q.xy-vec2(0.,-.88),vec2(.56,.24),.11)+.075,q.x+q.y)*step(.35,q.z));`,
  },
  care: {
    turn: [0.04, -0.3], at: [0.02, 0.02], colors: ['#ef4d6a', '#8d6be8', '#ffc93c'], skin: '#efb48a',
    map: `{vec3 z=q-vec3(.20,.27,.06);float d=heart(z.xy/1.32)*1.32;float w=.30*sqrt(clamp(-d/.45,0.,1.));u(h,smax(d+.03,abs(z.z)-.11-w*.85,.15)*.6,20.);}
      {float c=ell(q-vec3(.02,-.62,0.),vec3(.52,.215,.44));for(int k=0;k<4;k++){float g=float(k)-1.5;vec3 b=vec3(.72-.05*abs(g),-.60,.215*g);c=smin(c,cap(q,vec3(.25,-.63,.20*g),b,.150,.140),.06);c=smin(c,cap(q,b,b+vec3(.28,.17,0.),.140,.120),.03);}
       c=smin(c,cap(q,vec3(-.26,-.56,.36),vec3(.12,-.36,.52),.150,.130),.07);c=smin(c,cap(q,vec3(-.30,-.66,0.),vec3(-.62,-.76,0.),.25,.25),.10);u(h,c,1.);}
      u(h,cap(q,vec3(-.68,-.78,0.),vec3(-.76,-.81,0.),.33,.33),22.);u(h,cap(q,vec3(-.90,-.86,0.),vec3(-1.10,-.93,0.),.345,.37),21.);`,
    paint: `if(m==20.){vec3 z=q-vec3(.20,.27,.06);float d=heart(z.xy/1.32)*1.32;a=mix(a,THR,sew(d+.16,atan(z.y-.05,abs(z.x))*.60)*step(0.,q.z));}`,
  },
  chat: {
    turn: [0.06, -0.3], at: [0, 0.02], colors: ['#34b56f', '#fff8ec'],
    map: `{float c=bx(q-vec3(0,.12,0.),vec3(1.08,.80,.27),.24);c=smin(c,cap(vec3(q.xy,q.z*1.5),vec3(-.46,-.52,0.),vec3(-.80,-1.06,0.),.26,.05),.14);u(h,c*.85,20.);}
      for(int k=0;k<3;k++)u(h,ell(q-vec3(.50*(float(k)-1.),.12,.27),vec3(.155,.155,.09)),21.);`,
    paint: `if(m==20.)a=mix(a,THR,sew(bow(q.xy-vec2(0.,.12),vec2(1.08,.80),.24)+.125,q.x+q.y)*step(.15,q.z));`,
  },
  idcard: {
    turn: [0.08, -0.32], at: [0, 0], colors: ['#fffaf0', '#ffb02e', '#cfe4ff', '#3b83ee', '#ef4d6a', '#8b93ad', '#4a2a1c'],
    map: `u(h,bx(q-vec3(0,-.30,0.),vec3(1.14,.80,.10),.10),20.);u(h,bx(q-vec3(0,.29,.05),vec3(1.14,.22,.10),.09),21.);u(h,bx(q-vec3(-.55,-.46,.09),vec3(.36,.42,.05),.045),22.);
      u(h,ell(q-vec3(-.55,-.36,.16),vec3(.185,.195,.10)),1.);u(h,smax(ell(q-vec3(-.55,-.31,.155),vec3(.215,.205,.115)),-(q.y+.31),.02),26.);u(h,smax(ell(q-vec3(-.55,-.86,.13),vec3(.29,.30,.11)),-q.y-.86,.03),23.);
      for(int i=0;i<2;i++){float s=i==0?-1.:1.;u(h,cap(vec3(q.xy,q.z*2.2),vec3(.05*s,.66,0.),vec3(.52*s,1.36,-.1),.085,.085)*.45,24.);}u(h,bx(q-vec3(0,.56,.06),vec3(.17,.13,.09),.06),25.);`,
    paint: `if(m==20.&&q.z>.06){a=mix(a,lin(vec3(.55,.58,.70)),max(smoothstep(.052,.036,seg(q.xy,vec2(.06,-.24),vec2(.82,-.24))),max(smoothstep(.044,.028,seg(q.xy,vec2(.06,-.50),vec2(.66,-.50))),smoothstep(.044,.028,seg(q.xy,vec2(.06,-.74),vec2(.50,-.74))))));}`,
  },
  chart: {
    turn: [0.03, -0.42], at: [0, 0.02], colors: ['#ffc93c', '#ef4d8d', '#1fb4c9', '#fff6e2'],
    map: `u(h,bx(q-vec3(0,-1.00,0.),vec3(1.12,.11,.44),.09),23.);u(h,bx(q-vec3(-.68,-.52,0.),vec3(.27,.42,.27),.12),20.);u(h,bx(q-vec3(0,-.24,0.),vec3(.27,.70,.27),.12),21.);u(h,bx(q-vec3(.68,.06,0.),vec3(.27,1.00,.27),.12),22.);`,
    paint: `if(m<23.){float c=m==20.?-.68:m==21.?0.:.68;a=mix(a,THR,sew(abs(q.x-c)-.165,q.y)*step(.2,q.z));}`,
  },
  calendar: {
    turn: [0.08, -0.34], at: [0, -0.02], colors: ['#fffaf0', '#ef4d8d', '#5b4bb8', '#c9d3ea', '#ffc02e'],
    map: `${CALENDAR}${DAYS}`, paint: CALENDAR_PAINT,
  },
  'calendar-check': {
    turn: [0.08, -0.34], at: [0, -0.02], colors: ['#fffaf0', '#3b83ee', '#23315e', '#2fa565'],
    map: `${CALENDAR}u(h,min(cap(q,vec3(-.42,-.34,.22),vec3(-.12,-.64,.22),.115,.115),cap(q,vec3(-.12,-.64,.22),vec3(.46,.06,.22),.115,.115)),23.);`, paint: CALENDAR_PAINT,
  },
  'calendar-plus': {
    turn: [0.05, -0.3], at: [0.05, -0.02], colors: ['#fffaf0', '#ef4d8d', '#5b4bb8', '#c9d3ea', '#c9d3ea', '#ffffff', '#ffffff', '#2fa565', '#ffffff'],
    map: `${CALENDAR}${DAYS}${PLUS}`, paint: CALENDAR_PAINT,
  },
  'kid-plus': {
    turn: [0, -0.16], at: [0.06, -0.06], colors: ['#3b83ee', '#4a2a1c', '#ffffff', '#ffffff', '#ffffff', '#ffffff', '#ffffff', '#2fa565', '#ffffff'],
    map: `${PERSON([-0.12, 0.02, -0.05], 1.18, 20, 21)}${PLUS}`, paint: `if(m==20.)a=mix(a,THR,sew(q.y+.70,q.x)*step(0.,q.z));`,
  },
  flag: {
    turn: [0.1, 0.2], at: [0.04, 0], colors: ['#8a5530', '#ffc02e', '#1fb4c9', '#fff6e2'],
    map: `u(h,cap(q,vec3(-.72,-1.22,0.),vec3(-.72,1.10,0.),.085,.085),20.);u(h,length(q-vec3(-.72,1.20,0.))-.155,21.);
      {vec3 z=q-vec3(.16,.42,.02+.09*sin(q.x*3.6+.6));float d=bow(z.xy,vec2(.88,.60),.07);d=max(d,(z.x-.46-abs(z.y)*.72)*.81);u(h,puff(d,z.z,.085,.06)*.75,22.);z.x+=.16;u(h,puff(star(z.xy,.32),z.z-.09,.055,.05)*.7,23.);}`,
    paint: `if(m==22.)a=mix(a,THR,sew(abs(q.y-.42)-.49,q.x)*step(0.,q.z)*step(q.x,.66));`,
  },
  key: {
    turn: [-0.72, 0.2], at: [0.02, 0.02], colors: ['#ffc02e', '#ef4d8d', '#e89a12'],
    map: `u(h,ring(q-vec3(0,.64,0.),.40,.165),20.);u(h,cap(q,vec3(0,.14,0.),vec3(0,-1.14,0.),.135,.135),20.);u(h,cyl(q-vec3(0,.12,0.),.215,.085,.06),22.);
      u(h,bx(q-vec3(.25,-.70,0.),vec3(.22,.095,.10),.06),20.);u(h,bx(q-vec3(.29,-1.02,0.),vec3(.26,.105,.10),.06),20.);`,
    paint: `if(m==20.)a=mix(a,THR,sew(length(q.xy-vec2(0.,.64))-.40,atan(q.y-.64,q.x)*.40)*step(.05,q.z)*step(.18,q.y));`,
  },
  lock: {
    turn: [0.07, -0.34], at: [0, 0], colors: ['#8d6be8', '#c3c8dc', '#ffc93c', '#3a3350'],
    map: `{vec3 z=q-vec3(0,.36,0.);float c=z.y>0.?ring(z,.47,.145):length(vec2(abs(z.x)-.47,z.z))-.145;u(h,max(c,-z.y-.5),21.);}
      u(h,bx(q-vec3(0,-.44,0.),vec3(.88,.70,.36),.19),20.);u(h,disc(q-vec3(0,-.44,.37),.27,.05,.04),22.);u(h,disc(q-vec3(0,-.38,.42),.085,.03,.02),23.);u(h,cap(q,vec3(0,-.40,.43),vec3(0,-.55,.43),.045,.055),23.);`,
    paint: `if(m==20.)a=mix(a,THR,sew(bow(q.xy-vec2(0.,-.44),vec2(.88,.70),.19)+.115,q.x+q.y)*step(.28,q.z));`,
  },
  gear: {
    turn: [0.12, -0.32], at: [0, 0], colors: ['#1fb4c9', '#fff6e2', '#ffc93c'],
    map: `{float r=length(q.xy),g=atan(q.y,q.x);float d=(r-.80-.22*smoothstep(-.35,.35,cos(g*8.)))*.72;d=max(d,.27-r);u(h,puff(d,q.z,.24,.10)*.8,20.);}u(h,ring(q-vec3(0,0,.17),.36,.105),21.);`,
    paint: `if(m==20.)a=mix(a,THR,sew(length(q.xy)-.63,atan(q.y,q.x)*.66)*step(.12,q.z));`,
  },
  clock: {
    turn: [0.1, -0.32], at: [0, -0.04], colors: ['#1fb4c9', '#fffaf0', '#23315e', '#ef4d8d', '#ffc02e'],
    map: `for(int i=0;i<2;i++){float s=i==0?-1.:1.;u(h,ell(q-vec3(.60*s,.86,0.),vec3(.30,.26,.20)),24.);u(h,cap(q,vec3(.52*s,-.78,0.),vec3(.76*s,-1.10,0.),.11,.09),24.);}
      u(h,disc(q,1.00,.24,.14),20.);u(h,disc(q-vec3(0,0,.20),.77,.07,.05),21.);
      for(int k=0;k<4;k++){float g=float(k)*1.5708;u(h,disc(q-vec3(.60*sin(g),.60*cos(g),.27),.055,.025,.02),22.);}
      u(h,cap(q,vec3(0,0,.30),vec3(0,.42,.30),.060,.060),22.);u(h,cap(q,vec3(0,0,.30),vec3(.29,.17,.30),.060,.060),22.);u(h,disc(q-vec3(0,0,.32),.105,.05,.04),23.);`,
    paint: `if(m==20.)a=mix(a,THR,sew(length(q.xy)-.885,atan(q.y,q.x)*.90)*step(.12,q.z));`,
  },
  sun: {
    turn: [0.1, -0.2], at: [0, 0], colors: ['#ffc02e', '#ff9d2e', '#7a4326'],
    map: `u(h,ell(q,vec3(.66,.66,.36)),20.);{float g=atan(q.y,q.x),n=.785398;g-=n*floor(g/n+.5);float r=length(q.xy);u(h,cap(vec3(cos(g)*r,sin(g)*r,q.z),vec3(.90,0.,0.),vec3(1.16,0.,0.),.135,.115),21.);}
      u(h,ell(vec3(abs(q.x)-.20,q.y-.08,q.z-.335),vec3(.055,.075,.04)),22.);{float k=clamp(q.x,-.15,.15);u(h,(length(q-vec3(k,-.18+3.*k*k,.345))-.032)*.8,22.);}`,
    paint: ``,
  },
  moon: {
    turn: [0.2, -0.16], at: [0.12, 0], colors: ['#ffd56b', '#7a4326', '#f58fb4'],
    map: `u(h,puff(smax(length(q.xy)-1.08,.80-length(q.xy-vec2(.56,.22)),.08),q.z,.26,.18)*.85,20.);
      {float k=clamp(q.x+.56,-.12,.12);u(h,(length(q-vec3(k-.56,.10+3.2*k*k,.275))-.034)*.8,21.);k=clamp(q.x+.34,-.09,.09);u(h,(length(q-vec3(k-.34,-.36+3.4*k*k,.275))-.030)*.8,21.);}u(h,ell(q-vec3(-.66,-.20,.265),vec3(.11,.085,.03)),22.);`,
    paint: `if(m==20.)a=mix(a,THR,sew(length(q.xy)-.96,atan(q.y,q.x)*.96)*step(.08,q.z)*smoothstep(.90,1.0,length(q.xy-vec2(.56,.22))));`,
  },
  phone: {
    turn: [0.1, -0.36], at: [0, 0], colors: ['#5b4bb8', '#d6f3f8', '#ef4d8d', '#fff6e2'],
    map: `u(h,bx(q,vec3(.70,1.20,.15),.15),20.);u(h,bx(q-vec3(0,.08,.11),vec3(.55,.90,.07),.06),21.);{vec3 z=q-vec3(0,.12,.18);float d=heart(z.xy/.62)*.62;u(h,puff(d,z.z,.07,.06)*.7,22.);}u(h,disc(q-vec3(0,-1.00,.15),.085,.03,.025),23.);`,
    paint: ``,
  },
}

export const icons = Object.entries(ICONS).map(([name, { turn: [tilt, yaw], at, colors, skin, map, paint }]) => ({
  name,
  shader: `${COMMON}${HELP}${ARC}
  vec3 own(vec3 p){vec3 q=p-vec3(${at[0].toFixed(3)},${at[1].toFixed(3)},0.);q.yz=rot(.12)*q.yz;q.xy=rot(${tilt.toFixed(3)})*q.xy;q.xz=rot(${yaw.toFixed(3)})*q.xz;return q;}
  vec2 map(vec3 p){vec2 h=vec2(1e5,0.);vec3 q=own(p);${map}h.x*=.9;return h;}
  vec3 paint(vec3 p,float m){vec3 q=own(p),a=vec3(1.),THR=lin(vec3(1.,.97,.90));
   if(m==1.)a=${hex(skin ?? '#efb48a')};if(m==29.)a=lin(vec3(.16,.10,.12));${colors.map((color, i) => `if(m==${20 + i}.)a=${hex(color)};`).join('')}
   ${paint}
   return a*(.90+.20*noise(p*34.));}
  ${RENDER}`,
}))
