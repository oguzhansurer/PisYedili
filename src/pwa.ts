let active = false
let registration: ServiceWorkerRegistration | undefined
export function setMatchActive(value: boolean) { active = value }
export function registerPwa() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const register = async () => {
    try {
      registration = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
      document.addEventListener('visibilitychange', () => {
        if (!active && document.visibilityState === 'visible') void registration?.update().catch(() => undefined)
      })
    } catch { /* The online game remains available without installation. */ }
  }
  void register()
}
