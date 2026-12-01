export interface PlayerPwaEnvironment {
  readonly isIos: boolean
  readonly isChromeIos: boolean
  readonly isStandalone: boolean
}

interface StandaloneNavigator extends Navigator {
  readonly standalone?: boolean
}

export function getPlayerPwaEnvironment(): PlayerPwaEnvironment {
  const userAgent = navigator.userAgent
  const isIos =
    /iPad|iPhone|iPod/i.test(userAgent) ||
    (/Macintosh/i.test(userAgent) && navigator.maxTouchPoints > 1)
  const isChromeIos = /CriOS/i.test(userAgent)
  const standaloneNavigator = navigator as StandaloneNavigator
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    standaloneNavigator.standalone === true

  return { isIos, isChromeIos, isStandalone }
}
