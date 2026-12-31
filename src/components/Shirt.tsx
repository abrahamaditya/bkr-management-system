import { useId } from 'react'
import { dressColors } from '../domain/dress'

/** Baju dengan warna dress code-nya. Tanpa nama warna, misalnya "Bebas rapi", warnanya netral. Tanpa dress code, hanya garis tepinya. */
export function Shirt({ dressCode, className = 'size-9' }: { dressCode: string | null; className?: string }) {
  const id = useId()
  const colors = dressColors(dressCode ?? '')
  const stripes = colors.length > 0 ? colors : ['var(--lilac)']
  return (
    <svg viewBox="-28 -24 56 48" aria-hidden="true" className={`shrink-0 ${className}`}>
      <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={-14} x2={14} y1={0} y2={0}>
        {stripes.flatMap((color, i) => [i, i + 1].map((edge) => <stop key={`${i}-${edge}`} offset={edge / stripes.length} stopColor={color} />))}
      </linearGradient>
      <path
        d="M-9 -18L-23 -10L-17.5 2L-12.5 -0.5V18H12.5V-0.5L17.5 2L23 -10L9 -18C5.5 -11.5 -5.5 -11.5 -9 -18Z"
        fill={dressCode ? `url(#${id})` : 'none'}
        stroke="var(--shirt-edge)"
        strokeWidth={2.4}
        strokeDasharray={dressCode ? undefined : '4 4'}
        strokeLinejoin="round"
      />
    </svg>
  )
}
