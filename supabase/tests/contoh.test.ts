import { expect, it } from 'vitest'
import { branch } from '../../src/config/current'
import { openLocalDatabase } from '../local/database'
import { seedSampleData, seedSecondServices, seedUpcoming } from '../local/seed'

// Tes lain hanya memakai data dasarnya, sedangkan server dev juga memakai data tambahan ini.
it.skipIf(branch.id === 'arcadia')('data contoh di server dev MDL bisa dibuat', async () => {
  const db = await openLocalDatabase('mdl')
  await seedSampleData(db, 'mdl')
  await seedSecondServices(db)
  await seedUpcoming(db)
  const { rows } = await db.query<{ month: string }>('select month::text from public.roster_publications order by month')
  expect(rows.map((row) => row.month)).toEqual(['2026-12-01', '2027-01-01'])
  await db.close()
})
