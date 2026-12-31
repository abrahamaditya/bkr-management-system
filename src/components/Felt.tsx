// Ikon flanel 3D, sebahan dengan bonekanya. Gambarnya dibuat oleh scripts/puppets/icons.mjs.
const PICTURES = import.meta.glob<string>('../puppets/icons/*.webp', { eager: true, query: '?url', import: 'default' })

export type FeltName =
  | 'mic' | 'pray' | 'doper' | 'wave' | 'note' | 'keyboard' | 'offering' | 'book' | 'pencil' | 'box' | 'speaker' | 'screen' | 'clipboard' | 'heart' | 'cake' | 'house'
  | 'calendar' | 'calendar-check' | 'calendar-plus' | 'clock' | 'chart' | 'kids' | 'kid-plus' | 'helper' | 'trophy' | 'care' | 'chat' | 'idcard' | 'flag' | 'key' | 'lock' | 'gear'
  | 'sun' | 'moon' | 'phone' | 'medal-1' | 'medal-2' | 'medal-3'

export const Felt = ({ name, className = 'size-14' }: { name: FeltName; className?: string }) => (
  <img src={PICTURES[`../puppets/icons/${name}.webp`]} alt="" draggable={false} className={`shrink-0 object-contain select-none ${className}`} />
)

/** Yang lebih khusus di atas: "Asisten Kelas Kecil" adalah asisten, bukan pembawa firman. */
const TASKS: [RegExp, FeltName][] = [
  [/asisten/i, 'pencil'],
  [/laporan|persembahan|pencatat/i, 'clipboard'],
  [/doper|doa persiapan/i, 'doper'],
  [/doa/i, 'pray'],
  [/\bwl\b|worship/i, 'mic'],
  [/singer|penyanyi/i, 'note'],
  [/musik|gitar|keyboard|drum/i, 'keyboard'],
  [/sound/i, 'speaker'],
  [/media|dokumentasi|foto|video/i, 'screen'],
  [/usher|tamu/i, 'wave'],
  [/perlengkapan/i, 'box'],
  [/firman|kelas|cerita/i, 'book'],
]
/** Satu ikon untuk setiap jenis tugas, sama di semua layar. Tugas yang ditulis sendiri memakai hati. */
export const taskIcon = (task: string): FeltName => TASKS.find(([pattern]) => pattern.test(task))?.[1] ?? 'heart'
