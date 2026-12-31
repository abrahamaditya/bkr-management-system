// Rekap kartu anak: yang sudah dicetak, yang belum diambil, isi setiap batch, dan uang cetak ulangnya (KR-13). Hanya di MDL.
import type { CardOverview, CardPayment, KidSummary } from '../data/api'
import { cardStatus, type CARD_FILTERS } from '../domain/kid'
import { byBatch, rupiah, totalsOf } from '../domain/payments'
import { formatMediumDate, jakartaDate } from '../domain/time'
import { text } from '../text/id'
import { bars, mark, stat, type Part, type Section } from './content'

const t = text.report
const c = text.cards

function batchesSection({ batches }: CardOverview): Section {
  const status = (batch: CardOverview['batches'][number]) => (!batch.printedAt ? c.printing : batch.undelivered > 0 ? t.undelivered(batch.undelivered) : t.allDelivered)
  return {
    ...bars('kartu-batch', 'cyan', t.batches, c.payments.batch, t.columns.cards, batches.map((batch) => mark(c.batch(batch.number), batch.kids, { note: status(batch), to: `/kartu/${batch.id}` }))),
    sheet: {
      columns: [c.payments.batch, t.columns.printed, t.columns.cards, text.kids.cards['belum-diambil']],
      rows: batches.map((batch) => [batch.number, batch.printedAt ? formatMediumDate(jakartaDate(new Date(batch.printedAt))) : c.printing, batch.kids, batch.printedAt ? batch.undelivered : null]),
    },
  }
}

function moneySection(payments: CardPayment[]): Section | null {
  // Pembayaran yang laporannya dibatalkan tidak dihitung.
  const groups = byBatch(payments).map(({ batch, payments: own }) => ({ name: batch ? c.batch(batch.number) : c.payments.noBatch, ...totalsOf(own) })).filter((group) => group.total > 0)
  if (groups.length === 0) return null
  return {
    ...bars('kartu-uang', 'pink', t.reprintMoney, c.payments.batch, c.payments.total, groups.map(({ name, total, cash, transfer }) =>
      mark(name, total, { shown: rupiah(total), note: c.payments.split(rupiah(cash), rupiah(transfer)), to: '/kartu/uang' }),
    )),
    sheet: { columns: [c.payments.batch, c.methods.cash, c.methods.transfer, c.payments.total], rows: groups.map(({ name, total, cash, transfer }) => [name, cash, transfer, total]) },
  }
}

export function cardsPart(kids: KidSummary[], overview: CardOverview, payments: CardPayment[], today: string): Part {
  const count = (status: (typeof CARD_FILTERS)[number]) => kids.filter((kid) => cardStatus(kid) === status).length
  const [unprinted, waiting, delivered] = [count('belum-dicetak'), count('belum-diambil'), count('sudah-diambil')]
  const money = moneySection(payments)
  return {
    title: t.subjects.kartu,
    note: t.through(formatMediumDate(today)),
    stats: [
      stat(text.followUp.labels.cards, waiting),
      stat(t.stats.printed, waiting + delivered),
      stat(t.stats.nextBatch(overview.nextNumber), overview.waiting.filter((kid) => kid.ready).length),
    ],
    sections: [
      bars('kartu-diambil', 'purple', t.delivered, text.kids.card, t.columns.kids, [
        mark(text.kids.cards['sudah-diambil'], delivered, { tone: 'green', to: '/anak?kartu=sudah-diambil' }),
        mark(text.kids.cards['belum-diambil'], waiting, { tone: 'amber', list: waiting > 0 ? 'cards' : undefined }),
      ], { whole: true }),
      bars('kartu', 'amber', t.printed, text.kids.card, t.columns.kids, [
        mark(t.cardsPrinted, waiting + delivered, { tone: 'green', to: '/anak?kartu=belum-diambil&kartu=sudah-diambil' }),
        mark(text.kids.cards['belum-dicetak'], unprinted, { tone: 'quiet', to: '/anak?kartu=belum-dicetak' }),
      ], { whole: true }),
      ...(overview.batches.length > 0 ? [batchesSection(overview)] : []),
      ...(money ? [money] : []),
    ],
  }
}
