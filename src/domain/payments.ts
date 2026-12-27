import type { CardPayment } from '../data/api'

export const rupiah = (amount: number) => `Rp${amount.toLocaleString('id-ID')}`

export interface PaymentTotals {
  total: number
  cash: number
  transfer: number
  /** Pembayaran dari laporan yang dibatalkan. Uangnya tidak ikut dijumlahkan. */
  cancelled: number
}
/** KR-13 */
export function totalsOf(payments: CardPayment[]): PaymentTotals {
  const totals: PaymentTotals = { total: 0, cash: 0, transfer: 0, cancelled: 0 }
  for (const { fee, paidWith, cancelled } of payments) {
    if (cancelled) totals.cancelled += 1
    else {
      totals.total += fee
      totals[paidWith] += fee
    }
  }
  return totals
}

/** Dikelompokkan menurut batch, dengan urutan yang sama seperti daftarnya. */
export function byBatch(payments: CardPayment[]): { batch: CardPayment['batch']; payments: CardPayment[] }[] {
  const batches = new Map<number | null, { batch: CardPayment['batch']; payments: CardPayment[] }>()
  for (const payment of payments) {
    const key = payment.batch?.number ?? null
    const group = batches.get(key)
    if (group) group.payments.push(payment)
    else batches.set(key, { batch: payment.batch, payments: [payment] })
  }
  return [...batches.values()]
}
