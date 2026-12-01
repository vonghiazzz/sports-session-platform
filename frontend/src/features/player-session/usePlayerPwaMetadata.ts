import { useEffect } from 'react'

const PLAYER_MANIFEST = '/player-manifest.webmanifest'
const PLAYER_TITLE = 'Người chơi — Phiên thể thao'

export function usePlayerPwaMetadata(): void {
  useEffect(() => {
    const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
    const previousManifest = manifest?.getAttribute('href') ?? null
    const previousTitle = document.title
    const existingAppleTitle = document.querySelector<HTMLMetaElement>(
      'meta[name="apple-mobile-web-app-title"]',
    )
    const previousAppleTitle = existingAppleTitle?.getAttribute('content') ?? null
    const appleTitle = existingAppleTitle ?? document.createElement('meta')

    if (manifest !== null) manifest.setAttribute('href', PLAYER_MANIFEST)
    if (existingAppleTitle === null) {
      appleTitle.setAttribute('name', 'apple-mobile-web-app-title')
      document.head.append(appleTitle)
    }
    appleTitle.setAttribute('content', 'Người chơi')
    document.title = PLAYER_TITLE

    return () => {
      if (manifest !== null && previousManifest !== null) {
        manifest.setAttribute('href', previousManifest)
      }
      if (existingAppleTitle === null) {
        appleTitle.remove()
      } else if (previousAppleTitle !== null) {
        appleTitle.setAttribute('content', previousAppleTitle)
      }
      document.title = previousTitle
    }
  }, [])
}
