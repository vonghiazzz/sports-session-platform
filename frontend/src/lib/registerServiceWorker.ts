let registrationAttempted = false

export async function registerServiceWorker(): Promise<void> {
  if (
    registrationAttempted ||
    !import.meta.env.PROD ||
    !window.isSecureContext ||
    !('serviceWorker' in navigator)
  ) {
    return
  }

  registrationAttempted = true
  try {
    await navigator.serviceWorker.register('/sw.js')
  } catch {
    console.warn('Sports service worker registration failed.')
  }
}
