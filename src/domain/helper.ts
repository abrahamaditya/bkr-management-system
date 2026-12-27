/** Pilihan awal, diambil dari lembar jadwal MDL. Superadmin bisa menulis yang lain. */
export const DUTIES = ['Doa', 'Perlengkapan', 'Soundman', 'Media', 'Usher', 'WL', 'Singer', 'Pemusik', 'Firman', 'Asisten', 'Laporan']
export const TEAMS = ['Pasukan 1', 'Pasukan 2', 'Pasukan 3', 'Pasukan 4', 'Pasukan 5', 'English Service']

/** Pilihan awal ditambah semua yang sudah dipakai, tanpa dobel. */
export const optionsWith = (base: string[], used: string[]) => [
  ...base,
  ...[...new Set(used)].filter((item) => !base.includes(item)).sort((a, b) => a.localeCompare(b, 'id', { numeric: true })),
]

/** PB-5: yang berulang tahun di bulan hari ini, urut tanggal. */
export const birthdaysThisMonth = <T extends { birthDate: string | null; active: boolean }>(helpers: T[], today: string) =>
  helpers
    .filter((helper) => helper.active && helper.birthDate?.slice(5, 7) === today.slice(5, 7))
    .sort((a, b) => a.birthDate!.slice(8).localeCompare(b.birthDate!.slice(8)))
