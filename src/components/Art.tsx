// Tiga anak dari logo BKR, digambar ulang supaya bisa dipakai di berbagai layar.
export type Hair = 'pigtail' | 'curl' | 'spike'

const KIDS: Record<Hair, { face: string; limb: string }> = {
  pigtail: { face: 'var(--pink)', limb: 'var(--pink-deep)' },
  curl: { face: 'var(--cyan)', limb: 'var(--blue-deep)' },
  spike: { face: 'var(--amber)', limb: 'var(--orange-deep)' },
}

const stroke = { fill: 'none', stroke: 'var(--shade)', strokeWidth: 2.6, strokeLinecap: 'round' } as const

function HairLines({ hair }: { hair: Hair }) {
  if (hair === 'pigtail')
    return (
      <g {...stroke}>
        <path d="M-2 -23C2 -12 -6 -6 -20 -4M-1 -14C8 -10 14 -10 19 -13" />
        <path d="M20 -13c5 -9 13 -10 17 -8c-2 7 -9 11 -17 8zM-20 -4c-9 1 -13 8 -13 13c7 1 13 -4 13 -13z" />
      </g>
    )
  if (hair === 'curl')
    return <path {...stroke} d="M-21 -8c7 1 13 -2 16 -8c5 7 15 9 25 6M-14 -16c4 0 7 -2 8 -5M6 -20c4 1 8 0 10 -2" />
  return (
    <g {...stroke}>
      {[-62, -44, -26, -8, 10, 28, 46, 64].map((deg) => (
        <path key={deg} d="M0 -20V-27" transform={`rotate(${deg})`} />
      ))}
    </g>
  )
}

export function KidFigure({ hair, x, y, scale = 1, tilt = 0 }: { hair: Hair; x: number; y: number; scale?: number; tilt?: number }) {
  const { face, limb } = KIDS[hair]
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <g stroke={limb} strokeWidth={13} strokeLinecap="round">
        <path d="M-6 26L-30 4M6 26L30 4" strokeWidth={9} />
        <path d="M0 26V62" strokeWidth={24} />
      </g>
      <g transform={`rotate(${tilt})`}>
        <circle r={23} fill={face} />
        <circle cx={-8} cy={-2} r={2.8} fill="var(--shade)" />
        <circle cx={8} cy={-2} r={2.8} fill="var(--shade)" />
        <path d="M-10 6c4 10 16 10 20 0c-5 3 -15 3 -20 0z" fill="var(--shade)" />
        <HairLines hair={hair} />
      </g>
    </g>
  )
}

const Cloud = ({ x, y, scale }: { x: number; y: number; scale: number }) => (
  <path
    transform={`translate(${x} ${y}) scale(${scale})`}
    d="M0 30a16 16 0 0 1 4 -31a24 24 0 0 1 45 -6a18 18 0 0 1 27 15a12 12 0 0 1 -2 22z"
    fill="var(--cloud)"
  />
)

const Flower = ({ x, y, color }: { x: number; y: number; color: string }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M0 0v16" stroke="var(--grass-deep)" strokeWidth={3} strokeLinecap="round" />
    {[0, 72, 144, 216, 288].map((deg) => (
      <ellipse key={deg} cy={-5.5} rx={3.6} ry={5} fill={color} transform={`rotate(${deg})`} />
    ))}
    <circle r={3} fill="var(--sun)" />
  </g>
)

const Sun = () => (
  <>
    <circle r={27} fill="var(--sun)" />
    <g stroke="var(--sun)" strokeWidth={7} strokeLinecap="round">
      {Array.from({ length: 10 }, (_, i) => (
        <path key={i} d="M0 -38v-10" transform={`rotate(${i * 36})`} />
      ))}
    </g>
  </>
)

/** Matahari dan awan di ujung atas halaman, untuk layar yang tengahnya terisi. */
export const HighSky = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 400 150" preserveAspectRatio="xMidYMin meet" className={className} aria-hidden="true">
    <g transform="translate(338 74)"><Sun /></g>
    <Cloud x={24} y={84} scale={0.9} />
  </svg>
)

/** Pemandangan bukit untuk kepala halaman. Bagian tengahnya tetap terlihat di layar sempit. */
export function Scenery({ className, kids = true, sky = true }: { className?: string; kids?: boolean; sky?: boolean }) {
  // Tanpa anak, bagian tengahnya dipakai foto profil dan ujung kanannya dipakai tombol.
  const [sun, cloud] = kids ? [880, 452] : [470, 830]
  return (
    <svg viewBox="0 0 1200 240" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden="true">
      {sky && (
        <>
          <g transform={`translate(${sun} 62)`}><Sun /></g>
          <Cloud x={cloud} y={92} scale={0.8} />
          <Cloud x={1010} y={72} scale={1.2} />
        </>
      )}
      <path d="M0 190C160 130 330 140 500 178S860 214 1200 138V240H0z" fill="var(--grass)" />
      {kids && (
        <>
          <KidFigure hair="pigtail" x={600} y={142} scale={0.86} tilt={-10} />
          <KidFigure hair="curl" x={660} y={134} scale={0.92} />
          <KidFigure hair="spike" x={720} y={138} scale={0.86} tilt={10} />
        </>
      )}
      <path d="M0 214C240 176 420 202 640 190S1010 170 1200 206V240H0z" fill="var(--grass-deep)" />
      <Flower x={476} y={190} color="#fff" />
      <Flower x={516} y={198} color="var(--pink)" />
      <Flower x={778} y={184} color="#fff" />
      <Flower x={250} y={186} color="var(--pink)" />
      <Flower x={980} y={176} color="#fff" />
    </svg>
  )
}

/** Tiga anak saja, untuk keadaan kosong. */
export const KidTrio = ({ className }: { className?: string }) => (
  <svg viewBox="0 -8 220 138" className={className} aria-hidden="true">
    <ellipse cx={110} cy={118} rx={96} ry={11} fill="var(--line)" />
    <KidFigure hair="pigtail" x={52} y={46} tilt={-10} />
    <KidFigure hair="curl" x={110} y={36} />
    <KidFigure hair="spike" x={168} y={46} tilt={10} />
  </svg>
)

/** Satu anak yang bertanya, dengan gelembung bicara di sampingnya. */
export const Asker = ({ hair, className }: { hair: Hair; className?: string }) => (
  <svg viewBox="-42 -50 84 128" className={className} aria-hidden="true">
    <g className="animate-bob">
      <KidFigure hair={hair} x={0} y={0} />
    </g>
  </svg>
)

/** Tiga anak melompat bergantian. */
export const HoppingKids = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 220 150" className={className} aria-hidden="true">
    {(['pigtail', 'curl', 'spike'] as const).map((hair, i) => (
      <g key={hair} className="animate-hop" style={{ animationDelay: `${i * 180}ms` }}>
        <KidFigure hair={hair} x={52 + i * 58} y={i === 1 ? 58 : 68} tilt={(i - 1) * 10} />
      </g>
    ))}
  </svg>
)

const PAPER = ['var(--sun)', 'var(--pink)', 'var(--cyan)', 'var(--orange-deep)', 'var(--blue-deep)', '#fff']
/** Letaknya dihitung dari urutan, jadi selalu tersebar rata. */
export const Confetti = () => (
  <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
    {Array.from({ length: 28 }, (_, i) => (
      <span
        key={i}
        className="absolute top-0 animate-confetti rounded-sm"
        style={{
          left: `${(i * 37) % 100}%`,
          width: 8 + (i % 3) * 3,
          height: 14 - (i % 4) * 2,
          background: PAPER[i % PAPER.length],
          animationDelay: `${(i * 293) % 3600}ms`,
          animationDuration: `${3000 + ((i * 431) % 1600)}ms`,
          ['--spin' as string]: `${(i % 2 ? 1 : -1) * (320 + ((i * 71) % 400))}deg`,
        }}
      />
    ))}
  </div>
)
