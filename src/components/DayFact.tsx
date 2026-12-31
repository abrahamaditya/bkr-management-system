import type { ReactNode } from 'react'

/** Satu hal yang berlaku sehari penuh, seperti dress code. Dipakai di dalam dl. */
export const DayFact = ({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) => (
  <div className="flex items-center gap-3">
    <span aria-hidden="true" className="inline-flex size-10 shrink-0 items-center justify-center text-muted">{icon}</span>
    <div className="min-w-0 leading-snug">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="font-bold whitespace-pre-line">{children}</dd>
    </div>
  </div>
)

/** Yang sama dalam satu baris, untuk halaman yang isinya sudah banyak. Tingginya sama dengan tombol di sebelahnya. */
export const DayLine = ({ icon, label, className = '', children }: { icon: ReactNode; label: string; className?: string; children: ReactNode }) => (
  <div className={`flex min-w-0 gap-2 py-2 pl-1 leading-7 ${className}`}>
    <span aria-hidden="true" className="inline-flex size-7 shrink-0 items-center justify-center text-muted">{icon}</span>
    <dt className="shrink-0 text-muted">{label}</dt>
    <dd className="min-w-0 flex-1 font-bold">{children}</dd>
  </div>
)
