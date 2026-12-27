import { MessageCircle } from 'lucide-react'
import { Link } from 'react-router'
import { useData } from '../data/provider'
import { ageOn } from '../domain/age'
import { whatsappNumber } from '../domain/report'
import { formatMediumDate } from '../domain/time'
import { ageText, text } from '../text/id'
import { Avatar, keyStyle } from './ui'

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
    <li className="card relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 p-4 [contain-intrinsic-size:auto_9rem] [content-visibility:auto]">
      <Avatar id={kid.id} name={kid.name} />
      <div>
        {/* Seluruh kartu membuka profil anak, kecuali tombol di atasnya. */}
        <Link to={`/anak/${kid.id}`} className="line-clamp-2 text-lg leading-tight font-extrabold">
          <span className="absolute inset-0" />
          {kid.name}
        </Link>
        <p className="leading-snug text-muted">
          {ageText(ageOn(kid.birthDate, today))}
          {kid.parentName && `, ${text.followUp.parent(kid.parentName)}`}
        </p>
      </div>
      {number && (
        <a
          href={`https://wa.me/${number}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={text.followUp.chatFor(kid.name)}
          className="key relative col-start-3 size-12 p-0 text-base sm:row-span-2 sm:w-auto sm:self-center sm:px-5"
          style={keyStyle('success')}
        >
          <MessageCircle size={22} strokeWidth={2.6} aria-hidden="true" />
          <span className="hidden sm:inline">{text.followUp.chat}</span>
        </a>
      )}
      <div className="col-span-2 col-start-2 mt-1.5 text-[0.95rem] leading-snug text-muted sm:col-span-1">
        {main && <p className="text-base leading-snug font-bold text-ink">{main}</p>}
        {rest.map((fact) => <p key={String(fact)} className="text-balance">{fact}</p>)}
        {!number && (
          <Link to={`/anak/${kid.id}/ubah`} className="relative -mb-2.5 inline-block min-h-11 content-center text-base font-bold text-primary underline underline-offset-4">
            {kid.mobile ? text.followUp.wrongMobile : text.followUp.addMobile}
          </Link>
        )}
      </div>
    </li>
  )
}
