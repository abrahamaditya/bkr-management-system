import { Link } from 'react-router'
import { useData } from '../data/provider'
import { ageOn } from '../domain/age'
import { whatsappNumber } from '../domain/report'
import { formatMediumDate } from '../domain/time'
import { ageText, text } from '../text/id'
import { Highlight } from './Highlight'
import { Avatar } from './ui'
import { WhatsAppIcon } from './WhatsAppIcon'

/** Tahun hanya ditulis kalau bukan tahun ini. */
export const lastDate = (date: string, today: string) => formatMediumDate(date).replace(` ${today.slice(0, 4)}`, '')

interface Contact {
  id: string
  name: string
  birthDate: string | null
  parentName: string | null
  mobile: string | null
}

/** FU-4: satu anak dengan tombol WhatsApp ke nomor HP di datanya. Fakta pertama adalah yang paling dicari di daftar itu. */
export function KidContact({ kid, facts }: { kid: Contact; facts: (string | false | null)[] }) {
  const { today } = useData()
  const number = whatsappNumber(kid.mobile)
  const [main, ...rest] = facts.filter(Boolean)
  return (
    <li className="relative grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2.5 py-4.5 text-[0.95rem] leading-snug text-muted lg:grid-cols-[3rem_minmax(0,1fr)_minmax(0,1fr)_9rem] [contain-intrinsic-size:auto_9rem] [content-visibility:auto]">
      <Avatar id={kid.id} name={kid.name} />
      <div>
        {/* Seluruh baris membuka profil anak, kecuali tombol di atasnya. */}
        <Link to={`/anak/${kid.id}`} className="line-clamp-2 row-title text-ink">
          <span className="absolute inset-0" />
          <Highlight>{kid.name}</Highlight>
        </Link>
        <p className="mt-1">
          {ageText(ageOn(kid.birthDate, today))}
          {kid.parentName && `, ${text.followUp.parent(kid.parentName)}`}
        </p>
      </div>
      <div className="col-span-2 col-start-2 row-start-2 space-y-1 lg:col-span-1 lg:col-start-3 lg:row-start-1">
        {main && <p className="font-bold text-ink">{main}</p>}
        {rest.map((fact) => <p key={String(fact)}>{fact}</p>)}
        {!number && (
          <Link to={`/anak/${kid.id}/ubah`} className="relative -my-1.5 inline-block min-h-11 content-center font-bold text-primary">
            {kid.mobile ? text.followUp.wrongMobile : text.followUp.addMobile}
          </Link>
        )}
      </div>
      {number && <Chat number={number} name={kid.name} className="relative col-start-3 lg:col-start-4 lg:justify-self-end" />}
    </li>
  )
}

/** Membuka WhatsApp tanpa pesan. Di laptop tulisannya ikut tampil. */
export const Chat = ({ number, name, className = '' }: { number: string; name: string; className?: string }) => (
  <a
    href={`https://wa.me/${number}`}
    target="_blank"
    rel="noopener noreferrer"
    aria-label={text.followUp.chatFor(name)}
    className={`inline-flex size-11 shrink-0 items-center justify-center gap-2 rounded-full bg-success-soft font-bold text-success sm:w-auto sm:px-4 ${className}`}
  >
    <WhatsAppIcon size={24} />
    <span className="max-sm:hidden">{text.followUp.chat}</span>
  </a>
)
