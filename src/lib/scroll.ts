import { useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router'

const page = () => document.documentElement

/** Halaman baru dibuka dari atas. Tombol kembali mengembalikan daftar ke posisi gulir sebelumnya. */
export function useScrollPosition() {
  const { key, pathname } = useLocation()
  const type = useNavigationType()
  const positions = useRef(new Map<string, number>())
  const shown = useRef({ key, pathname })

  useEffect(() => {
    const remember = () => void positions.current.set(shown.current.key, page().scrollTop)
    window.addEventListener('scroll', remember, { passive: true })
    return () => window.removeEventListener('scroll', remember)
  }, [])

  useLayoutEffect(() => {
    const before = shown.current
    shown.current = { key, pathname }
    // Saringan yang hanya mengganti alamat tidak boleh menggeser daftarnya.
    if (before.key === key || (type !== 'POP' && before.pathname === pathname)) return
    page().scrollTop = type === 'POP' ? (positions.current.get(key) ?? 0) : 0
  }, [key, pathname, type])
}
