import { BRANCHES } from './branch'

// Diisi saat build dari mode Vite, jadi satu hasil build hanya milik satu cabang.
export const branch = BRANCHES[__BRANCH__]
