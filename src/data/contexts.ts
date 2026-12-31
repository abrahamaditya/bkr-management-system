// Dipisah dari penyedianya. Kalau digabung, server dev membuat context baru setiap kali sebuah layar diubah dan halamannya gagal dibuka.
import { createContext } from 'react'
import type { Session } from '../auth/session'
import type { Sender } from './attendance'
import type { AppData } from './provider'

export const SessionContext = createContext<Session | null>(null)
export const DataContext = createContext<AppData | null>(null)
export const ClockContext = createContext<Date | null>(null)
export const SenderContext = createContext<Sender | null>(null)
