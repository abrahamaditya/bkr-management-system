import { Copy, Share2 } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useToast } from '../components/data'
import { SharePictures } from '../components/SharePictures'
import { Button, Chip, Sheet, Tabs } from '../components/ui'
import type { Roster, RosterBlock, RosterDay } from '../data/api'
import type { Board } from '../domain/roster'
import { formatMediumDate } from '../domain/time'
import { sharesText, shareText } from '../lib/share'
import { rosterPicture, rosterTable, rosterText } from '../report/roster'
import { text } from '../text/id'

const copy = text.roster.sharing
interface Picture {
  file: File
  url: string
}

export function ShareSheet({
  roster,
  board,
  month,
  blocks,
  block,
  day,
  onClose,
}: {
  roster: Roster
  board: Board
  month: string
  blocks: RosterBlock[]
  block: RosterBlock
  day: RosterDay
  onClose: () => void
}) {
  const [words, setWords] = useState(false)
  return (
    <Sheet title={copy.title} cross onClose={onClose}>
      <div className="mt-3">
        <Tabs
          label={copy.form}
          items={[
            { title: copy.picture, active: !words, onClick: () => setWords(false) },
            { title: copy.words, active: words, onClick: () => setWords(true) },
          ]}
        />
      </div>
      {words ? (
        <Words value={rosterText(roster, board, day)} about={copy.wordsAbout(formatMediumDate(day.day))} onClose={onClose} />
      ) : (
        <Pictures roster={roster} board={board} month={month} blocks={blocks} block={block} onClose={onClose} />
      )}
    </Sheet>
  )
}

/** Tingginya sama untuk gambar dan teks, supaya dialognya tidak melompat saat berpindah. */
const Preview = ({ choice, about, children }: { choice?: ReactNode; about: string; children: ReactNode }) => (
  <div className="mt-4 flex h-[min(24rem,52dvh)] flex-col">
    {choice}
    <p className="font-bold">{about}</p>
    <div className="mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-[1.25rem] bg-tile p-3">{children}</div>
  </div>
)

function Pictures({ roster, board, month, blocks, block, onClose }: { roster: Roster; board: Board; month: string; blocks: RosterBlock[]; block: RosterBlock; onClose: () => void }) {
  const [all, setAll] = useState(false)
  // Gambarnya disiapkan dulu, karena menu bagikan di HP hanya terbuka kalau dipanggil tepat setelah tombol ditekan.
  const [pictures, setPictures] = useState<Record<string, Picture>>({})
  const [failed, setFailed] = useState(false)
  const tables = useMemo(() => new Map(blocks.map((item) => [item.id, rosterTable(roster, board, item, month)])), [blocks.map((item) => item.id).join(), roster, board, month])
  useEffect(() => {
    let closed = false
    const urls: string[] = []
    async function prepare() {
      for (const item of [block, ...blocks.filter((other) => other.id !== block.id)]) {
        const table = tables.get(item.id)!
        const picture = await rosterPicture(table)
        if (closed) return
        const url = URL.createObjectURL(picture)
        urls.push(url)
        setPictures((now) => ({ ...now, [item.id]: { file: new File([picture], text.roster.file.name(item.name, table.month), { type: 'image/png' }), url } }))
      }
    }
    prepare().catch(() => !closed && setFailed(true))
    return () => {
      closed = true
      urls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [tables])
  const chosen = all ? blocks : [block]
  const ready = chosen.every((item) => pictures[item.id])
  return (
    <>
      <Preview
        about={tables.get(block.id)!.month}
        choice={
          blocks.length > 1 && (
            <div role="group" aria-label={copy.which} className="mb-4 grid grid-cols-2 gap-2">
              <Chip wrap active={!all} onClick={() => setAll(false)}>{block.name}</Chip>
              <Chip wrap active={all} onClick={() => setAll(true)}>{copy.all}</Chip>
            </div>
          )
        }
      >
        {failed ? (
          <p role="alert" className="font-bold text-danger">{copy.pictureFailed}</p>
        ) : (
          <ul className={all ? 'grid grid-cols-2 gap-3' : ''}>
            {chosen.map((item) => (
              <li key={item.id}>
                {pictures[item.id] ? (
                  <img src={pictures[item.id]!.url} alt={copy.alt(item.name)} className="w-full rounded-lg border border-line" />
                ) : (
                  <div className="aspect-3/2 rounded-lg bg-track" />
                )}
                {all && <p className="mt-1 text-center text-sm leading-tight font-bold">{item.name}</p>}
              </li>
            ))}
          </ul>
        )}
      </Preview>
      <SharePictures files={ready ? chosen.map((item) => pictures[item.id]!.file) : []} preparing={!ready && !failed} onDone={onClose} />
    </>
  )
}

function Words({ value, about, onClose }: { value: string; about: string; onClose: () => void }) {
  const toast = useToast()
  const menu = sharesText(value)
  const Icon = menu ? Share2 : Copy
  const send = async () => {
    const outcome = await shareText(value)
    if (outcome === 'copied') toast(copy.copied)
    if (outcome === 'failed') toast(copy.copyFailed)
    onClose()
  }
  return (
    <>
      <Preview about={about}>
        {/* Tanda bintang menjadi huruf tebal di WhatsApp, jadi di sini juga. */}
        <p className="text-[0.95rem] leading-snug whitespace-pre-line">
          {value.split(/^\*(.+)\*$/m).map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))}
        </p>
      </Preview>
      <Button className="mt-5 w-full" onClick={() => void send()}>
        <Icon size={20} strokeWidth={2.8} aria-hidden="true" />
        {menu ? copy.shareWords : copy.copyWords}
      </Button>
    </>
  )
}
