import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach } from 'vitest'

// CSS tidak dimuat di jsdom, jadi memeriksa elemen tersembunyi hanya memperlambat tes.
configure({ defaultHidden: true, asyncUtilTimeout: 4000 })
afterEach(cleanup)
