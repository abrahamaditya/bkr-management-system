import type { ReactNode } from 'react'
import { picture } from './Puppet'

/** Diunduh sejak awal, karena halaman ini justru muncul saat tidak ada internet. */
const PICTURES = (['quiff-sad', 'quiff-sad-look'] as const).map((name) => Object.assign(new Image(), { fetchPriority: 'low', src: picture(name) }))

/**
 * Untuk semua yang gagal: panggung boneka. Satu boneka dengan benang yang kusut menyebut apa yang terjadi di gelembung flanel,
 * dan tepi panggungnya memuat sebab dan tombolnya.
 */
export const Trouble = ({ title, body, heading: Heading = 'h1', children }: { title: string; body: ReactNode; heading?: 'h1' | 'h2'; children?: ReactNode }) => (
  <div className="trouble">
    <div className="felt-bubble">
      <Heading className="felt-text">{title}</Heading>
    </div>
    <span className="puppet puppet-trouble">
      <span className="move-sad">
        {PICTURES.map(({ src }) => <img key={src} src={src} alt="" draggable={false} />)}
      </span>
    </span>
    <div className="trouble-stage">
      <div>{body}</div>
      {children}
    </div>
  </div>
)
