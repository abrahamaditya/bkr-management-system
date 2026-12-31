// Membuat ulang gambar boneka dan ikon flanel di src/puppets. Digambar oleh Edge di laptop ini, tidak ada yang diunduh atau dikirim.
// node scripts/puppets/render.mjs            semua boneka, sekitar 3 menit
// node scripts/puppets/render.mjs buns,mic  hanya yang disebut
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { icons } from './icons.mjs'
import { kidShader, YARN } from './shapes.mjs'

const SKIN = { a: { skin: '#eab088', nose: '#cf8462' }, b: { skin: '#d99a6c', nose: '#b87048' }, c: { skin: '#9c6542', nose: '#7d4b2f', blush: '#c9584f' }, d: { skin: '#f2c29c', nose: '#db9474' } }
const LOW = { at: [0.7, -0.46, 0.4] }
/** Setiap baju memakai warna kegiatannya. Pilihan style dan outfit ada di shapes.mjs. arms: tangan di kanan gambar, lalu di kiri. */
const KIDS = {
  braids: { ...SKIN.a, hair: '#4a2a1c', style: 'kepang', lashes: true, outfit: 'overall', cloth: '#f6b21c', sleeve: '#fff1cf', accent: '#ef5a3c', cuff: '#e8940c', plastic: '#ef5a3c', tilt: 0.03, yaw: -0.04, arms: [{ at: [0.93, 0.24, 0.44] }, { at: [0.93, 0.24, 0.44] }] },
  buns: { ...SKIN.d, hair: '#2c1c22', style: 'cepol', lashes: true, outfit: 'gaun', cloth: '#f0609c', accent: '#ffd0e2', cuff: '#d23c80', plastic: '#fff3f8', tilt: -0.12, yaw: 0.1, arms: [{ at: [0.6, 0.06, 0.66], to: [-0.6, 0.8, 0] }, { at: [0.6, 0.06, 0.66], to: [-0.6, 0.8, 0] }] },
  curls: { ...SKIN.c, hair: '#1f1614', style: 'keriting', outfit: 'rompi', cloth: '#2fa565', sleeve: '#fbfbf2', accent: '#f4a62a', cuff: '#1f7f4b', tilt: 0.1, yaw: 0.16, arms: [LOW, { at: [0.94, 0.38, 0.32] }] },
  quiff: { ...SKIN.a, hair: '#3a2318', style: 'pendek', outfit: 'jaket', cloth: '#3b83ee', accent: '#2a63c4', cuff: '#2a63c4', tilt: -0.05, yaw: -0.16, arms: [{ at: [0.6, -0.26, 0.72], hand: 'thumb', to: [0, 1, 0.1] }, LOW] },
  headband: { ...SKIN.d, hair: '#5a3220', style: 'bob', lashes: true, outfit: 'hati', cloth: '#8d6be8', accent: '#ffcf4a', cuff: '#6f4fcc', tilt: 0.15, yaw: 0.14, arms: [{ at: [0.72, -0.08, 0.6], hand: 'open', to: [0.12, 1, 0] }, { at: [0.72, -0.08, 0.6], hand: 'open', to: [0.12, 1, 0] }] },
  cap: { ...SKIN.b, hair: '#2b1a14', style: 'topi', outfit: 'garis', cloth: '#ee5568', accent: '#ffc93c', hat: '#ee5568', cuff: '#c93a50', tilt: -0.06, yaw: -0.14, arms: [LOW, { at: [0.86, 0.62, 0.46], to: [-1, 0.1, 0] }] },
  glasses: { ...SKIN.d, hair: '#a8642c', style: 'jabrik', glasses: true, outfit: 'garis', cloth: '#1fb4c9', accent: '#f2604e', cuff: '#128a9c', plastic: '#24406e', tilt: 0.06, yaw: -0.12, arms: [{ at: [0.83, 0.2, 0.52], hand: 'open', to: [0.1, 1, 0] }, LOW] },
  long: { ...SKIN.b, hair: '#33201a', style: 'panjang', lashes: true, outfit: 'gaun', cloth: '#a06bd6', accent: '#ffb3d1', cuff: '#7c47b5', plastic: '#fff3d8', tilt: 0.02, yaw: 0, arms: [{ at: [0.16, -0.26, 0.74], to: [-0.1, 1, -0.2] }, { at: [0.16, -0.26, 0.74], to: [-0.1, 1, -0.2] }] },
  beanie: { ...SKIN.a, hair: '#4a2c1c', style: 'kupluk', outfit: 'overall', cloth: '#2f9d74', sleeve: '#ffe39a', accent: '#ffc93c', hat: '#38b487', white: '#fff6dd', cuff: '#20775a', plastic: '#ffc93c', tilt: -0.08, yaw: 0.12, arms: [{ at: [0.86, -0.1, 0.36], hand: 'thumb', to: [0, 1, 0] }, { at: [0.86, -0.1, 0.36], hand: 'thumb', to: [0, 1, 0] }] },
}

/** Untuk halaman yang gagal dibuka: benang rajutnya kusut sampai menyangkut di rambut. Kadang ia melirik ke benang itu, jadi gambarnya dua. */
const HOLD = { at: [0.42, -0.44, 0.66], to: [-0.2, 1, 0.3] }
const TANGLED = {
  ...KIDS.quiff, yarn: '#f2604e', tilt: 0.09, yaw: -0.02, arms: [HOLD, HOLD],
  tangle: YARN.ball([0, -0.46, 0.82], 0.29) +
    YARN.loop({ at: [0.02, 0.62, -0.04], size: [0.72, 0.66], roll: 0.17, pitch: 0.12, onHead: true }) +
    YARN.loop({ at: [0, 0.6, -0.04], size: [0.75, 0.68], roll: -0.1, pitch: 0.02, onHead: true }) +
    YARN.tail([[0.3, 1.2, 0.2], [0.7, 1.13, 0.12], [1, 0.8, 0.26], [1, 0.28, 0.44], [0.76, -0.1, 0.8], [0.24, -0.26, 0.98], [0, -0.4, 0.9]]),
}

const jobs = [
  ...Object.entries(KIDS).flatMap(([name, look]) => [
    { name, shader: kidShader(look), y: 0.32 },
    { name: `${name}-happy`, shader: kidShader(look, 'happy'), y: 0.32 },
  ]),
  { name: 'quiff-sad', shader: kidShader(TANGLED, 'sad'), y: 0.32 },
  { name: 'quiff-sad-look', shader: kidShader({ ...TANGLED, look: [0.03, 0.045] }, 'sad'), y: 0.32 },
  ...icons.map((icon) => ({ ...icon, y: 0, icon: true })),
]

const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 }

/** Boneka anak dibingkai sama besar dan bajunya berlanjut sampai tepi bawah, karena bagian itu disembunyikan tepi kartu. */
const frameKid = (png) => sharp(png).extract({ left: 33, top: 8, width: 894, height: 894 }).toBuffer()

/** Ikon dipotong pas di tepinya, jadi besarnya sama semua. */
async function frameIcon(png) {
  const { data, info } = await sharp(png).trim({ background: CLEAR, threshold: 8 }).toBuffer({ resolveWithObject: true })
  const side = Math.max(info.width, info.height)
  const [left, top] = [Math.floor((side - info.width) / 2), Math.floor((side - info.height) / 2)]
  return sharp(data).extend({ top, bottom: side - info.height - top, left, right: side - info.width - left, background: CLEAR }).toBuffer()
}

const save = async ({ name, icon }, png) =>
  sharp(await (icon ? frameIcon(png) : frameKid(png)))
    .resize(icon ? 192 : 352)
    .webp({ quality: 84, alphaQuality: 90, effort: 6 })
    .toFile(join(import.meta.dirname, `../../src/puppets/${icon ? 'icons/' : ''}${name}.webp`))

const only = process.argv[2]?.split(',')
const profile = mkdtempSync(join(tmpdir(), 'puppets-'))
const debug = 9200 + (process.pid % 700)
const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', `--remote-debugging-port=${debug}`, `--user-data-dir=${profile}`, '--no-first-run', '--ignore-gpu-blocklist', 'about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let page
for (let i = 0; i < 60 && !page; i++) { await sleep(250); page = await fetch(`http://127.0.0.1:${debug}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null) }
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r))
let n = 0; const waiting = new Map()
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id) } }
const send = (method, params = {}) => new Promise((r) => { const id = ++n; waiting.set(id, (m) => r(m.result ?? m.error)); ws.send(JSON.stringify({ id, method, params })) })
const js = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'js'); return r.result.value }
try {
  await js(`window.draw=async(src,size,zoom,cy,ss)=>{const N=size*ss;const c=document.createElement('canvas');c.width=c.height=N;const g=c.getContext('webgl2',{alpha:true,premultipliedAlpha:false,preserveDrawingBuffer:true,antialias:false});
   const s=(t,x)=>{const h=g.createShader(t);g.shaderSource(h,x);g.compileShader(h);if(!g.getShaderParameter(h,g.COMPILE_STATUS))throw new Error(g.getShaderInfoLog(h));return h};
   const p=g.createProgram();g.attachShader(p,s(g.VERTEX_SHADER,'#version 300 es\\nvoid main(){vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,0,1);}'));g.attachShader(p,s(g.FRAGMENT_SHADER,src));g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS))throw new Error(g.getProgramInfoLog(p));
   g.useProgram(p);g.viewport(0,0,N,N);g.uniform2f(g.getUniformLocation(p,'res'),N,N);g.uniform4f(g.getUniformLocation(p,'view'),0,0,zoom,cy);g.enable(g.SCISSOR_TEST);const T=128;const px=new Uint8Array(4);
   for(let y=0;y<N;y+=T){for(let x=0;x<N;x+=T){g.scissor(x,y,T,T);g.drawArrays(g.TRIANGLES,0,3)}g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,px);await new Promise(r=>setTimeout(r))}
   const url=c.toDataURL('image/png');g.getExtension('WEBGL_lose_context')?.loseContext();return url};
   0`)
  for (const job of jobs.filter(({ name }) => !only || only.includes(name))) {
    const url = await js(`draw(${JSON.stringify(job.shader)},320,1.5,${job.y},3)`)
    await save(job, Buffer.from(url.split(',')[1], 'base64'))
    console.log(job.name)
  }
} finally {
  await send('Browser.close').catch(() => {})
  ws.close()
  edge.kill()
  await sleep(500)
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
}
