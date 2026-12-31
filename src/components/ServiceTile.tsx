import { useId } from 'react'
import { POPS, TINTS } from '../config/menu'
import { Puppet } from './Puppet'
import { serviceLook } from './serviceLook'
import { choiceLook } from './ui'

/** Pilihan ibadah dengan bonekanya, sama seperti di Kegiatan. colored: berwarna seperti kartu di bawahnya, untuk Jadwal Pelayanan. Di Rekap putih, karena di bawahnya ada kotak angka yang berwarna-warni. small: di HP hanya namanya, supaya isinya cepat terlihat. row: di HP satu baris penuh berisi jam, nama, dan keterangannya, tanpa boneka. Yang tidak punya jam cukup setengah baris. note: keterangan di bawah namanya. */
export function ServiceTile({ name, time, note, active, small = false, row = false, colored = false, className = '', onClick }: { name: string; time?: string; note?: string | false; active: boolean; small?: boolean; row?: boolean; colored?: boolean; className?: string; onClick: () => void }) {
  const look = serviceLook(name)
  const id = useId()
  const line = row && Boolean(time)
  const shape = row
    ? `min-h-12 py-1.5 ${line ? 'gap-3 px-4 max-[379px]:gap-2 max-[379px]:px-3 max-sm:col-span-2 max-sm:text-left' : 'flex-col justify-center px-2'} sm:flex-col sm:justify-start sm:gap-0 sm:px-2 sm:pt-2.5 sm:pb-2`
    : small
      ? 'min-h-13 flex-col justify-center px-2 py-1.5 max-[379px]:px-0.5 sm:justify-start sm:pt-2.5 sm:pb-2'
      : 'flex-col px-2 pt-2.5 pb-2'
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={name}
      aria-describedby={time || note ? `${id}-time ${id}-note` : undefined}
      onClick={onClick}
      className={`flex min-w-0 items-center rounded-[1.4rem] text-center leading-tight ${colored ? 'border-3 transition-colors' : choiceLook(active)} ${shape} ${className}`}
      style={colored ? { background: active ? POPS[look.tint] : TINTS[look.tint][0], borderColor: active ? TINTS[look.tint][1] : 'transparent' } : undefined}
    >
      {time && <span id={`${id}-time`} className={`font-display text-lg leading-tight font-bold tabular-nums ${line ? 'max-sm:w-12 max-sm:shrink-0 max-[379px]:w-11' : ''}`}>{time}</span>}
      <span className={`text-[0.95rem] leading-tight font-bold text-balance ${small || row ? 'sm:mb-1.5' : 'mb-1.5'} ${line ? 'max-sm:flex-1 min-[380px]:max-sm:text-base' : colored ? '' : 'max-[379px]:text-sm'}`}>{name}</span>
      {note && <span id={`${id}-note`} className="shrink-0 text-sm leading-tight text-muted sm:-mt-1 sm:mb-1.5">{note}</span>}
      <span className={small || row ? 'contents max-sm:hidden' : 'contents'}><Puppet {...look} mood={active ? 'happy' : 'open'} place="choice" /></span>
    </button>
  )
}
