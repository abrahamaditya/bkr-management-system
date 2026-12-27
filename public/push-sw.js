// Notifikasi untuk kakak pembina. Isinya sudah jadi waktu dikirim (supabase/functions/_shared/notice.ts).
// Di hasil build, berkas ini dimuat oleh sw.js. Di server dev, berkas ini dipasang sendiri.
self.addEventListener('push', (event) => {
  const { title, body, url, tag, silent } = event.data.json()
  event.waitUntil(
    self.registration.showNotification(title, { body, tag, silent, lang: 'id', icon: '/icon-192.png', badge: '/badge-96.png', data: { url } }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = event.notification.data?.url ?? '/'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async ([page]) => {
      if (!page) return self.clients.openWindow(url)
      // Halamannya dipindahkan oleh aplikasi sendiri, jadi tidak dimuat ulang.
      page.postMessage({ type: 'buka', url })
      return page.focus()
    }),
  )
})
