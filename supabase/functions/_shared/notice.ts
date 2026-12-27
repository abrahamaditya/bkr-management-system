// Isi notifikasi untuk kakak pembina. Datanya disiapkan private.queue_reminders, private.queue_report_reminders, public.publish_roster, dan private.tell_report.

interface NoticeService {
  name: string
  time: string
  prayer: string
  tasks: { name: string; note: string | null }[]
}
export type Notice = {
  id: number
  key: string
  expires_at: string
  devices: { id: string; endpoint: string; p256dh: string; auth: string; silent: boolean }[]
} & (
  | { kind: 'jadwal'; data: { month: string; new: boolean; days: string[] } }
  | { kind: 'besok'; data: { day: string; services: NoticeService[]; dress_code: string | null } }
  | { kind: 'doa'; data: { day: string; service: NoticeService } }
  | { kind: 'laporan'; data: { type: 'belum' | 'tanda_tangan' | 'belum_tanda_tangan' | 'penyesuaian'; service_id: string; name: string; day: string; by: string | null; note: string | null } }
  | { kind: 'coba'; data: { endpoint: string } }
)
export interface NoticeText {
  title: string
  body: string
  /** Halaman yang dibuka waktu notifikasinya diketuk. */
  url: string
  /** Kiriman ulang dengan tanda yang sama menggantikan yang lama, jadi tidak muncul dua kali. */
  tag: string
}

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const monthName = (date: string) => MONTHS[Number(date.slice(5, 7)) - 1]!
const longDay = (date: string) => `${DAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]!}, ${Number(date.slice(8, 10))} ${monthName(date)}`
const clock = (time: string) => time.replace(':', '.')
const list = (items: string[]) => (items.length < 3 ? items.join(' dan ') : `${items.slice(0, -1).join(', ')}, dan ${items.at(-1)!}`)
const tasksOf = (service: NoticeService) => list(service.tasks.map((task) => task.name))

function words(notice: Notice): Omit<NoticeText, 'tag'> {
  switch (notice.kind) {
    case 'jadwal': {
      const { month, days } = notice.data
      const name = `Jadwal ${monthName(month)} ${month.slice(0, 4)}`
      const dates = `${list(days.map((day) => String(Number(day.slice(8, 10)))))} ${monthName(month)}`
      return {
        title: notice.data.new ? `${name} sudah terbit` : `${name} berubah`,
        body: days.length === 0 ? 'Kakak tidak jadi bertugas di bulan ini.' : notice.data.new ? `Kakak bertugas tanggal ${dates}.` : `Tugas Kakak sekarang tanggal ${dates}.`,
        url: '/jadwal-saya',
      }
    }
    case 'besok': {
      const { day, services, dress_code } = notice.data
      return {
        title: `Besok Kakak bertugas, ${longDay(day)}`,
        body: [...services.map((service) => `${clock(service.time)} ${service.name}: ${tasksOf(service)}`), dress_code && `Dress code: ${dress_code}`].filter(Boolean).join('\n'),
        url: '/jadwal-saya',
      }
    }
    case 'doa': {
      const { service } = notice.data
      return {
        title: `Doa persiapan pukul ${clock(service.prayer)}`,
        body: `Untuk ${service.name} pukul ${clock(service.time)}. Tugas Kakak: ${tasksOf(service)}.`,
        url: '/jadwal-saya',
      }
    }
    case 'laporan': {
      const { type, service_id, name, day, by, note } = notice.data
      const url = `/kegiatan/${service_id}/laporan`
      const who = by ? `Kak ${by}` : 'Kakak lain'
      switch (type) {
        case 'belum':
          return { title: `Laporan ${name} belum dilengkapi`, body: `Untuk ibadah ${longDay(day)}. Isi jumlah anak, pendamping, dan persembahannya.`, url }
        case 'tanda_tangan':
          return { title: `Laporan ${name} menunggu tanda tangan`, body: `Untuk ibadah ${longDay(day)}, dikirim ${who}.`, url }
        case 'belum_tanda_tangan':
          return { title: `Laporan ${name} belum ditandatangani`, body: `Laporan ibadah ${longDay(day)} masih menunggu tanda tangan Kakak.`, url }
        case 'penyesuaian':
          return { title: `Laporan ${name} masih perlu penyesuaian`, body: note ? `${who}: ${note}` : `${who} sedang mengubah laporan ibadah ${longDay(day)}.`, url }
      }
    }
    case 'coba':
      return { title: 'Notifikasi sudah menyala', body: 'Pengingat tugas Kakak akan muncul seperti ini.', url: '/pengaturan' }
  }
}
export const compose = (notice: Notice): NoticeText => ({ ...words(notice), tag: `${notice.kind} ${notice.key}` })
