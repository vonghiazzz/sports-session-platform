import { useCallback, useState } from 'react'
import { PlayerQrScanner } from './PlayerQrScanner'

export function PlayerQrRescanButton({
  label = 'Quét lại QR',
}: {
  readonly label?: string
}) {
  const [open, setOpen] = useState(false)

  const handleScanned = useCallback((path: string) => {
    setOpen(false)
    window.location.assign(path)
  }, [])

  return (
    <>
      <button
        className="player-session-qr-action"
        type="button"
        onClick={() => setOpen(true)}
      >
        {label}
      </button>
      {open && (
        <PlayerQrScanner
          onClose={() => setOpen(false)}
          onScanned={handleScanned}
        />
      )}
    </>
  )
}
