import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'

const ROWS = 40
/** Banyaknya baris yang sudah tergambar di setiap halaman, supaya tombol kembali menemukan posisi gulirnya. */
const drawn = new Map<string, number>()

/**
 * Baris daftar yang digambar bertahap. Di HP biasa, menggambar 1.400 anak sekaligus membuat layar macet beberapa detik.
 * Dipakai di dalam ul atau ol, atau di dalam div dengan edge="div".
 */
export function LongList<T>({ items, step = ROWS, edge = 'li', children }: Pick<PartProps<T>, 'items' | 'children'> & Partial<Pick<PartProps<T>, 'step' | 'edge'>>) {
  const { key } = useLocation()
  const [initial] = useState(() => drawn.get(key) ?? 0)
  const count = useRef(initial)
  // Filter mengganti alamat tanpa menutup halamannya, jadi catatannya ikut dipindahkan.
  useEffect(() => void drawn.set(key, count.current), [key])
  const grow = (to: number) => {
    count.current = Math.max(count.current, to)
    drawn.set(key, count.current)
  }
  return <Part items={items} step={step} edge={edge} from={0} initial={initial} onGrow={grow}>{children}</Part>
}

interface PartProps<T> {
  items: T[]
  /** Lebih kecil kalau satu butirnya berisi banyak baris. */
  step: number
  edge: 'li' | 'div'
  from: number
  initial: number
  onGrow: (to: number) => void
  children: (item: T) => ReactNode
}

/** Setiap bagian menyimpan sendiri apakah lanjutannya sudah tergambar, jadi menambah baris tidak menggambar ulang yang di atasnya. */
function Part<T>({ items, step, edge, from, initial, onGrow, children }: PartProps<T>) {
  const end = from + step
  const [more, setMore] = useState(end < initial || typeof IntersectionObserver === 'undefined')
  return (
    <>
      {items.slice(from, end).map(children)}
      {end < items.length &&
        (more ? (
          <Part items={items} step={step} edge={edge} from={end} initial={initial} onGrow={onGrow}>{children}</Part>
        ) : (
          <Edge
            as={edge}
            onNear={() => {
              setMore(true)
              onGrow(end + step)
            }}
          />
        ))}
    </>
  )
}

function Edge({ as: Tag, onNear }: { as: 'li' | 'div'; onNear: () => void }) {
  const edge = useRef<HTMLLIElement & HTMLDivElement>(null)
  const near = useRef(onNear)
  near.current = onNear
  useEffect(() => {
    // Lanjutannya digambar sekitar dua layar sebelum terlihat.
    const observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && near.current(), { rootMargin: '1600px 0px' })
    observer.observe(edge.current!)
    return () => observer.disconnect()
  }, [])
  return <Tag ref={edge} aria-hidden="true" className="col-span-full h-px" />
}
