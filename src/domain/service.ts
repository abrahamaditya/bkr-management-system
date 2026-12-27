import type { BranchId } from '../config/branch'

/** KG-2 dan KG-3. Jam null berarti petugas mengisinya sendiri. */
export const SERVICE_PRESETS: Record<BranchId, { name: string; time: string | null }[]> = {
  arcadia: [
    { name: 'Ibadah Anak Pagi', time: null },
    { name: 'Ibadah Anak Sore', time: null },
    { name: 'Menara Doa', time: null },
  ],
  mdl: [
    { name: 'Ibadah Reguler I', time: '07:30' },
    { name: 'Ibadah Reguler II', time: '09:30' },
    { name: 'English Service II', time: '09:30' },
    { name: 'Ibadah Reguler III', time: '11:30' },
    { name: 'English Service III', time: '11:30' },
    { name: 'Ibadah Reguler IV', time: '13:30' },
    { name: 'Ibadah Reguler V', time: '16:30' },
    { name: 'Ibadah Reguler VI', time: '18:30' },
    { name: 'Menara Doa', time: null },
  ],
}
