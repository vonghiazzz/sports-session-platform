import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PlayerQrScanner } from './PlayerQrScanner'

export function PlayerQrRescanButton({
  label = 'Quét lại QR',
}: {
  readonly label?: string
}) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)

  const handleScanned = useCallback(
    (path: string) => {
      setOpen(false)
      navigate(path)
    },
    [navigate],
  )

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
