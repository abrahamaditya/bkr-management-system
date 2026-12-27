import type { ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { Gate } from './auth/Gate'
import { useSession } from './auth/session'
import { AppShell } from './components/AppShell'
import { ToastProvider } from './components/data'
import { AttendanceProvider } from './data/attendance'
import { DataProvider } from './data/provider'
import { PushLink } from './data/push'
import { branch } from './config/current'
import { AccountDetail, Accounts } from './screens/Accounts'
import { Attend } from './screens/Attend'
import { AttendPicker } from './screens/AttendPicker'
import { CardBatchScreen } from './screens/CardBatch'
import { CardPayments } from './screens/CardPayments'
import { Cards } from './screens/Cards'
import { ClosePeriod } from './screens/ClosePeriod'
import { EditKid, NewKid } from './screens/KidForm'
import { FollowUp } from './screens/FollowUp'
import { Flock, HelperFlockScreen } from './screens/Flock'
import { FlockForm } from './screens/FlockForm'
import { EditHelper, NewHelper } from './screens/HelperForm'
import { HelperProfile, Helpers } from './screens/Helpers'
import { KidProfile } from './screens/KidProfile'
import { Kids } from './screens/Kids'
import { MergeKid } from './screens/MergeKid'
import { Menu } from './screens/Menu'
import { MyRoster } from './screens/MyRoster'
import { Ranking } from './screens/Ranking'
import { Report } from './screens/Report'
import { ReportPosts } from './screens/ReportPosts'
import { RosterScreen } from './screens/Roster'
import { RosterFormat } from './screens/RosterFormat'
import { EditService, NewService } from './screens/ServiceForm'
import { ServiceReportScreen } from './screens/ServiceReport'
import { Services } from './screens/Services'
import { Settings } from './screens/Settings'
import { ShepherdHistory } from './screens/ShepherdHistory'
import { Today } from './screens/Today'

/** AK-7: hanya menyembunyikan layarnya. Yang benar-benar menolak perubahan adalah database. */
const SuperadminOnly = ({ to, children }: { to: string; children: ReactNode }) =>
  useSession().role === 'superadmin' ? children : <Navigate to={to} replace />

const Screens = () => (
  <DataProvider client={useSession().client}>
    <AttendanceProvider>
      <ToastProvider>
        <PushLink />
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<Today />} />
            <Route path="absen" element={<AttendPicker />} />
            <Route path="absen/:serviceId" element={<Attend />} />
            <Route path="anak" element={<Kids />} />
            <Route path="anak/baru" element={<NewKid />} />
            <Route path="anak/:kidId" element={<KidProfile />} />
            <Route path="anak/:kidId/ubah" element={<EditKid />} />
            <Route path="anak/:kidId/gabung" element={<MergeKid />} />
            <Route path="kegiatan" element={<Services />} />
            <Route path="kegiatan/baru" element={<NewService />} />
            <Route path="kegiatan/:serviceId/ubah" element={<EditService />} />
            {branch.features.serviceReport && <Route path="kegiatan/:serviceId/laporan" element={<ServiceReportScreen />} />}
            {branch.features.serviceReport && <Route path="koordinator" element={<SuperadminOnly to="/"><ReportPosts /></SuperadminOnly>} />}
            <Route path="laporan" element={<Report />} />
            {branch.features.followUp && <Route path="follow-up" element={<FollowUp />} />}
            {branch.features.cards && <Route path="kartu" element={<Cards />} />}
            {branch.features.cards && <Route path="kartu/uang" element={<CardPayments />} />}
            {branch.features.cards && <Route path="kartu/:batchId" element={<CardBatchScreen />} />}
            <Route path="pembina" element={<Helpers />} />
            <Route path="pembina/baru" element={<SuperadminOnly to="/pembina"><NewHelper /></SuperadminOnly>} />
            <Route path="pembina/:helperId" element={<HelperProfile />} />
            <Route path="pembina/:helperId/ubah" element={<SuperadminOnly to="/pembina"><EditHelper /></SuperadminOnly>} />
            {branch.features.serviceSchedule && <Route path="jadwal" element={<RosterScreen />} />}
            {branch.features.serviceSchedule && <Route path="jadwal/format" element={<SuperadminOnly to="/jadwal"><RosterFormat /></SuperadminOnly>} />}
            {branch.features.serviceSchedule && <Route path="jadwal-saya" element={<MyRoster />} />}
            {branch.features.shepherding && <Route path="penggembalaan" element={<Flock />} />}
            {branch.features.shepherding && <Route path="penggembalaan/riwayat" element={<SuperadminOnly to="/penggembalaan"><ShepherdHistory /></SuperadminOnly>} />}
            {branch.features.shepherding && <Route path="penggembalaan/:helperId" element={<SuperadminOnly to="/penggembalaan"><HelperFlockScreen /></SuperadminOnly>} />}
            {branch.features.shepherding && <Route path="penggembalaan/:helperId/atur" element={<SuperadminOnly to="/penggembalaan"><FlockForm /></SuperadminOnly>} />}
            <Route path="akun" element={<SuperadminOnly to="/"><Accounts /></SuperadminOnly>} />
            <Route path="akun/:accountId" element={<SuperadminOnly to="/"><AccountDetail /></SuperadminOnly>} />
            <Route path="menu" element={<Menu />} />
            <Route path="pengaturan" element={<Settings />} />
            <Route path="tutup-periode" element={<ClosePeriod />} />
            {branch.features.points && <Route path="peringkat" element={<Ranking />} />}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </ToastProvider>
    </AttendanceProvider>
  </DataProvider>
)

export const App = () => (
  <Gate>
    <Screens />
  </Gate>
)
