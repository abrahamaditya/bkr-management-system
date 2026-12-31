import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { Page } from '../components/Page'
import { Tabs } from '../components/ui'
import { branch } from '../config/current'
import { MENU } from '../config/menu'
import { useWide } from '../lib/wide'
import { text } from '../text/id'

const copy = text.services

/**
 * Rangka Kegiatan dan Jadwal Saya. Di HP keduanya satu halaman dengan dua tab, karena sama-sama daftar ibadah.
 * Di laptop masing-masing punya menu sendiri di samping. Arcadia tidak punya Jadwal Saya.
 */
export function ServicePage({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  const tabbed = !useWide() && branch.features.serviceSchedule
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  // Pencarian dan filter Kegiatan ikut dibawa, supaya masih terpasang setelah melihat Jadwal Saya.
  const tab = (to: string, name: string) => ({ title: name, active: pathname === to, onClick: () => void navigate({ pathname: to, search }, { replace: true }) })
  return (
    <Page title={tabbed ? copy.title : title} actions={actions}>
      {tabbed && (
        <div className="mb-5">
          <Tabs label={copy.views} items={[tab(MENU.services.to, copy.all), tab(MENU.myRoster.to, text.myRoster.title)]} />
        </div>
      )}
      {children}
    </Page>
  )
}
