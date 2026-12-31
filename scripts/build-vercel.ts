import { build } from 'vite'
import { isBranchId } from '../src/config/branch.ts'

// Kedua cabang memakai vercel.json yang sama, jadi cabangnya dibaca dari isian project di Vercel.
const { CABANG = '', VITE_SUPABASE_KEY } = process.env
if (!isBranchId(CABANG)) throw new Error('Isi CABANG dengan mdl atau arcadia di Vercel: Settings, Environment Variables.')
// Tanpa kunci ini build tetap jadi, tetapi tidak ada yang bisa masuk.
if (!VITE_SUPABASE_KEY) throw new Error('Isi VITE_SUPABASE_KEY di Vercel: Settings, Environment Variables.')

await build({ mode: CABANG, build: { outDir: 'dist/vercel' } })
