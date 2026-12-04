// Presentation only: never sort the source array or the waiting-priority model.
const vietnameseNames = new Intl.Collator('vi-VN', { usage: 'sort', sensitivity: 'accent' })

type NamedParticipant = { readonly displayName: string; readonly sessionParticipantId: string }

export function sortPlayersByName<T extends NamedParticipant>(players: readonly T[]): T[] {
  return [...players].sort((left, right) => {
    const byName = vietnameseNames.compare(left.displayName.trim().normalize('NFC'), right.displayName.trim().normalize('NFC'))
    if (byName !== 0) return byName
    return left.sessionParticipantId < right.sessionParticipantId ? -1
      : left.sessionParticipantId > right.sessionParticipantId ? 1 : 0
  })
}
