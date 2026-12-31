import { branch } from '../config/current'

/** Peran terakhir. Ada selama petugas masih masuk. */
export const ROLE_KEY = `bkr-${branch.id}-peran`
/** Daftar yang disimpan di HP supaya aplikasi tetap terbuka saat sinyal putus. Alamat dan nomor HP tidak ikut. */
export const CACHE_KEY = `bkr-${branch.id}-data-2`
/** Bentuk jadwalnya sudah berbeda, jadi salinan lama dihapus tanpa dibaca. */
export const OLD_CACHE_KEY = `bkr-${branch.id}-data-1`
/** Absen yang belum terkirim. Tidak ikut dihapus saat keluar. */
export const OUTBOX_KEY = `bkr-${branch.id}-antrean-1`
/** Isian laporan ibadah yang belum tersimpan di database. */
export const DRAFTS_KEY = `bkr-${branch.id}-isian-laporan-1`

let forgotten = false
/** Dipakai sebelum aplikasi dimuat ulang. Setelah ini tidak ada yang menulisnya lagi sampai halamannya tertutup. */
export function forgetSaved() {
  forgotten = true
  localStorage.removeItem(CACHE_KEY)
}
export const canSave = () => !forgotten && localStorage.getItem(ROLE_KEY) !== null
