import { Download, Share2 } from 'lucide-react'
import { shareFiles, sharesFiles } from '../lib/share'
import { text } from '../text/id'
import { Button } from './ui'

/** Nama tombolnya mengikuti yang terjadi: di HP membuka menu bagikan, di laptop menyimpan gambarnya. */
export function SharePictures({ files, preparing = false, onDone }: { files: File[]; preparing?: boolean; onDone?: () => void }) {
  const menu = sharesFiles(files)
  const Icon = menu ? Share2 : Download
  return (
    <Button className="mt-5 w-full" disabled={files.length === 0} onClick={() => void shareFiles(files).then(onDone)}>
      {!preparing && <Icon size={20} strokeWidth={2.8} aria-hidden="true" />}
      {preparing ? text.pictures.preparing : menu ? text.pictures.share(files.length) : text.pictures.save(files.length)}
    </Button>
  )
}
