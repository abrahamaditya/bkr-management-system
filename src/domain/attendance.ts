import { jakartaDate, toInstant } from './time'

const MINUTE = 60_000
export const OPENS_BEFORE_MIN = 30
export const CLOSES_AFTER_MIN = 105

export interface ServiceTime {
  date: string
  time: string
}

export type ServiceStatus = 'upcoming' | 'live' | 'ended'

/** AB-1: absen dibuka 30 menit sebelum mulai dan ditutup 1 jam 45 menit setelahnya. */
export function attendanceWindow(service: ServiceTime) {
  const start = toInstant(service.date, service.time).getTime()
  return {
    opensAt: new Date(start - OPENS_BEFORE_MIN * MINUTE),
    closesAt: new Date(start + CLOSES_AFTER_MIN * MINUTE),
  }
}

/** AB-15: dicatat setelah absennya ditutup atau di hari lain, jadi jamnya tidak sama dengan jam anaknya datang. */
export const recordedLate = (service: ServiceTime, at: Date) =>
  jakartaDate(at) !== service.date || at.getTime() >= attendanceWindow(service).closesAt.getTime()

/** HI-2: batas status sama dengan waktu absen. */
export function serviceStatus(service: ServiceTime, now: Date): ServiceStatus {
  const { opensAt, closesAt } = attendanceWindow(service)
  if (now.getTime() <= opensAt.getTime()) return 'upcoming'
  return now.getTime() < closesAt.getTime() ? 'live' : 'ended'
}
