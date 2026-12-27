import type { ReactNode } from 'react'
import { Notice, Opening } from '../components/Notice'
import { Button } from '../components/ui'
import { branch } from '../config/current'
import { nameCase } from '../domain/name'
import { text } from '../text/id'
import { Arrival } from './Arrival'
import { Login } from './Login'
import { Onboarding } from './Onboarding'
import { useSession } from './session'
import { Waiting } from './Waiting'

/** Tidak ada layar aplikasi yang terbuka sebelum akunnya aktif di database cabang ini. */
export function Gate({ children }: { children: ReactNode }) {
  const { access, retry, signOut } = useSession()
  switch (access.status) {
    case 'ready':
      return children
    case 'signedOut':
      return <Login problem={access.problem} />
    case 'new':
      return <Onboarding initial={{ fullName: nameCase(access.googleName), nickname: '', birthDate: '', address: '' }} email={access.email} fromGoogle={access.googleName !== ''} />
    case 'waiting':
      return <Waiting profile={access.profile} />
    case 'welcome':
      return <Arrival name={access.name} role={access.role} />
    case 'checking':
      return <Opening />
    case 'closed':
      return (
        <Notice title={text.login.closedTitle} body={text.login.closedBody}>
          <Button onClick={() => void signOut()}>{text.account.signOut}</Button>
        </Notice>
      )
    case 'unreachable':
      return (
        <Notice title={text.login.unreachableTitle} body={text.login.unreachableBody}>
          <Button onClick={retry}>{text.login.retry}</Button>
        </Notice>
      )
    case 'wrongBranch':
      return <Notice title={text.login.wrongBranchTitle} body={text.login.wrongBranchBody(branch.name)} />
  }
}
