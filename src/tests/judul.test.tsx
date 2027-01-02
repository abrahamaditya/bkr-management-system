import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { branch } from '../config/current'
import { ACCOUNT_FIELDS, absentFields, flockFields, kidFields, paymentFields, presentFields, rosterFields, serviceFields, shepherdChangeFields, waitingFields } from '../domain/lists'
import { startServer, type TestServer } from '../test/app'
import { text } from '../text/id'

/** Kata tugas tetap huruf kecil di tengah judul. */
const SMALL = new Set(['di', 'ke', 'dari', 'dan', 'atau', 'yang', 'untuk', 'per', 'dengan', 'pada', 'sampai', 'tanpa', 'dalam'])
const wrongWords = (title: string) =>
  title
    .split(/[\s\u00a0-]+/)
    .filter((word, i) => /^\p{Ll}/u.test(word) && (i === 0 || !SMALL.has(word)))
const isTitle = (title: string) => wrongWords(title).length === 0

it('pemeriksa judul mengenali huruf besar di awal kata', () => {
  for (const title of ['Akun dan Peran', 'Rata-Rata Hadir per Kegiatan', '6 Kegiatan Hari Ini', 'Hadir di Bawah 50%']) expect(isTitle(title), title).toBe(true)
  for (const title of ['Daftar anak', 'dan Peran', 'Rata-rata Hadir', '3 anak']) expect(isTitle(title), title).toBe(false)
})

/** Nama isian yang terlihat: label, judul pilihan, dan saklar. Pilihan dan keterangan di bawahnya bukan nama isian. */
const fieldNames = () => [
  ...[...document.querySelectorAll('main label[for], main legend, main [role=group][aria-label] > p:first-child')].map((item) => item.textContent!),
  ...[...document.querySelectorAll('main [role=switch]')].map((item) => item.closest('label')!.querySelector('span span')!.textContent!),
  ...[...document.querySelectorAll('main [role=combobox]')].map((item) => item.getAttribute('aria-label')!),
]

describe('Judul dan nama isian di layar', () => {
  let server: TestServer
  beforeEach(async () => {
    server = await startServer()
  })
  const { points, shepherding, followUp, cards, serviceSchedule, serviceReport } = branch.features
  const paths = [
    '/', '/menu', '/absen', '/anak', '/anak/baru', '/anak/KZTR-4821', '/anak/KZTR-4821/ubah', '/anak/KZTR-4821/gabung', '/kegiatan', '/kegiatan/baru', '/rekap', '/rekap?bagian=semua', '/rekap?bagian=ibadah', '/pembina', '/pembina/baru', '/pembina/PEMBINA/ubah', '/akun/AKUN', '/akun', '/pengaturan',
    ...(points ? ['/peringkat', '/tutup-periode'] : []),
    ...(shepherding ? ['/penggembalaan', '/penggembalaan?lihat=semua', '/penggembalaan/riwayat'] : []),
    ...(followUp ? ['/rekap?bagian=pembina', '/rekap?bagian=laporan', '/rekap?bagian=kartu&daftar=kartu'] : []),
    ...(cards ? ['/kartu', '/kartu?tampil=belum', '/kartu?tampil=batch', '/kartu/uang'] : []),
    ...(serviceSchedule ? ['/jadwal', '/jadwal-saya', '/jadwal/format'] : []),
    ...(serviceReport ? ['/pembina?pasukan=Pasukan+1', '/kegiatan/LAPORAN/laporan'] : []),
  ]
  it.each(paths)('%s', async (path) => {
    const [ids] = await server.query<{ helper: string; account: string }>("select (select id from public.helpers where name = 'Cornelia Praba') as helper, (select user_id from public.profiles where status = 'menunggu' limit 1) as account")
    await server.openAs('superadmin', path.replace('PEMBINA', ids!.helper).replace('AKUN', ids!.account).replace('LAPORAN', branch.id === 'mdl' ? await server.serviceId('Ibadah Reguler I') : ''))
    await screen.findAllByRole('heading', { level: 1 })
    await waitFor(() => expect(screen.queryAllByText(text.loading)).toEqual([]))
    const main = screen.getByRole('main')
    const titles = [...within(main).getAllByRole('heading'), ...screen.getAllByRole('link').filter((link) => link.closest('nav'))].map((item) => item.textContent!)
    expect(titles.filter((title) => !isTitle(title))).toEqual([])
    expect(fieldNames().filter((name) => !isTitle(name))).toEqual([])
  })
})

it('nama isian di dialog dan pendaftaran', () => {
  const { cards, roster, serviceReport, serviceForm, onboarding, accounts, settings, filter, report } = text
  const names = [
    cards.reasonLabel, cards.paidOn, cards.paidWith, text.profile.deliveredField, text.period.type('2026-27'),
    roster.dressCode, roster.leaveTitle, roster.copyFrom, roster.copyScope, roster.picker.other, roster.specialTitle, roster.specialDate, roster.sharing.form, roster.sharing.which,
    roster.format.serviceName, roster.format.time, roster.format.team, roster.format.copyFrom, roster.format.taskName, roster.format.taskNote, roster.format.section, roster.format.duty,
    serviceReport.className, serviceReport.taskName, serviceReport.section, serviceReport.otherNames, serviceReport.adjustLabel, ...Object.values(serviceReport.posts),
    serviceReport.companions, serviceReport.hall, serviceReport.amount, serviceReport.counters, serviceReport.receiver, serviceReport.remarks, serviceReport.lesson, serviceReport.activity,
    serviceForm.name, serviceForm.otherLabel, serviceForm.date, serviceForm.time, serviceForm.merged, serviceForm.mergedTarget, accounts.role, accounts.helper, accounts.helperName, text.flock.columns.helper,
    onboarding.fullName.label, onboarding.nickname.label, onboarding.birthDate.label, onboarding.birthDate.day, onboarding.birthDate.month, onboarding.birthDate.year, onboarding.address.label,
    settings.notices.on, settings.notices.jadwal, settings.notices.besok, settings.notices.doa, settings.notices.laporan, settings.notices.quiet, settings.sound.volume, settings.sound.vibrate,
    filter.from, filter.to, filter.dates.from, filter.dates.to, filter.sort, report.timesSheet.from, report.timesSheet.to, report.month, text.scope.label('2026'), text.scope.label('2026-27'),
  ]
  expect(names.filter((name) => !isTitle(name))).toEqual([])
})

it('judul dialog dan halaman yang hanya muncul di keadaan tertentu', () => {
  const titles = [
    text.accounts.rejectTitle('Budi'), text.accounts.closeTitle('Budi'), text.unsent.title, text.unsent.leaveTitle(2), text.attend.cancelTitle('Budi'), text.attend.latest,
    text.filter.title, text.services.today, text.services.next, text.services.showNext(3), text.roster.making.title('Januari 2027'), text.roster.times.open, text.serviceReport.setClasses, ...Object.values(text.serviceReport.steps.titles), text.report.download, text.report.timesSheet.title, text.report.helperSheet.title, text.report.specialTotals, text.report.arrangeTitle, text.report.summary, text.period.closeTitle('2026-27'), text.flock.assignTitle(), text.flock.assignTitle('Budi'), text.flock.pickFor('Budi'),
    text.cards.notYet, text.cards.batches, text.cards.printFile, text.cards.afterPrint, text.cards.printedTitle(4), text.cards.cancelTitle(3), text.cards.reportTitle('Budi'), text.cards.cancelReportTitle, text.cards.pictureTitle('Budi'),
    text.helpers.addTitle, text.helpers.editTitle, text.helpers.teams, text.helpers.post, text.helpers.upcoming, text.helpers.deleteTitle('Budi'),
    text.roster.copyTitle('27 Des'), text.roster.addSpecialTitle, text.roster.removeSpecialTitle('Natal'), text.roster.sharing.title, text.roster.sharing.picture, text.roster.sharing.words,
    text.roster.format.addServiceTitle, text.roster.format.editServiceTitle, text.roster.format.addTaskTitle, text.roster.format.editTaskTitle, text.roster.format.titleFor('Natal'), text.roster.format.removeTitle('Doper'),
    text.merge.title, text.merge.similar, text.merge.keep, text.merge.remove, text.merge.effects,
    text.kidForm.editTitle, text.serviceForm.editTitle, text.serviceForm.mergeTitle('Ibadah'), text.today.endedCount(2), ...Object.values(text.today.groups), ...Object.values(text.followUp.titles),
    // Judul filter. Pilihannya bukan judul.
    ...serviceFields([]).map((field) => field.label), ...waitingFields('2026-12-27').map((field) => field.label), ...rosterFields([]).map((field) => field.label), ...ACCOUNT_FIELDS.map((field) => field.label),
    ...kidFields('2026-12-27', { groups: true, points: true, cards: true }, []).map((field) => field.label), ...absentFields('2026-12-27', true, new Map()).map((field) => field.label), ...presentFields('2026-12-27', { groups: true, scan: true, cards: true }, new Map()).map((field) => field.label),
    ...flockFields([]).map((field) => field.label), ...paymentFields([]).map((field) => field.label), ...shepherdChangeFields([]).map((field) => field.label), text.cards.payments.none, text.flock.history.none, text.filter.fields.range, text.filter.fields.birthday, text.filter.fields.helperMobile, text.filter.fields.day,
    text.settings.title, text.settings.theme.title, text.settings.sound.title, text.settings.notices.title, text.settings.notices.kinds,
    ...[text.serviceReport.setClasses, ...Object.values(text.serviceReport.steps.titles), text.serviceReport.addTaskTitle, text.serviceReport.signTitle, text.serviceReport.adjustTitle, text.serviceReport.openTitle],
    ...[text.serviceReport.download, text.serviceReport.history, text.serviceReport.alerts, text.serviceReport.filter, text.unsent.draftTitle, text.reportPosts.setLeaders],
    text.report.service.byName, text.report.service.companionsByName, text.report.service.offeringByName, text.report.service.offeringByMonth, text.report.service.status, text.report.service.details, text.report.service.changes,
    text.roster.publish.title('Januari 2027'), text.roster.publish.tellTitle, text.roster.publish.reached(2), text.roster.publish.missed(2),
  ]
  expect(titles.filter((title) => !isTitle(title))).toEqual([])
})
