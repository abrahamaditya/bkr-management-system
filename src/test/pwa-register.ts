// Pengganti modul virtual vite-plugin-pwa saat tes.
export const useRegisterSW = () => ({
  needRefresh: [false, () => {}] as const,
  updateServiceWorker: async () => {},
})
