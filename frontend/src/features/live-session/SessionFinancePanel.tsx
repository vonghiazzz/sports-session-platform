import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CollapsibleSection } from '../../components/CollapsibleSection'
import type {
  SaveSessionFinanceRequest,
  SessionFinanceResponse,
  ShuttleCatalogPresetResponse,
} from '../../api/contracts'
import { HttpError } from '../../api/http'
import {
  closeSessionFinance,
  getSessionFinance,
  saveSessionFinance,
} from '../../api/sessionFinanceApi'
import {
  createShuttleCatalogPreset,
  listShuttleCatalogPresets,
  updateShuttleCatalogPreset,
} from '../../api/shuttleCatalogApi'
import type { ParticipantView } from './liveSessionModel'
import { buildSessionFinanceCsv } from './sessionFinanceExport'

type ShuttlePricingMode = 'TUBE' | 'PIECE'

interface ShuttleDraft {
  readonly key: string
  readonly name: string
  readonly mode: ShuttlePricingMode
  readonly quantity: number
  readonly unitPrice: number
  readonly usedPieces: number
  readonly piecesPerTube: number
  readonly inventoryTracked: boolean
  readonly openingPieces: number
  readonly closingPieces: number
}

interface PaymentDraft {
  readonly sessionParticipantId: string
  readonly participantCode: number
  readonly displayName: string
  readonly amountOwed: number
  readonly amountPaid: number
}

function nonNegativeNumber(value: string): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0
}

function integer(value: string): number {
  return Math.floor(nonNegativeNumber(value))
}

function money(value: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value)
}

function effectiveUsedPieces(item: ShuttleDraft): number {
  if (!item.inventoryTracked) return item.usedPieces
  return Math.max(0, item.openingPieces - item.closingPieces)
}

function shuttleItemCost(item: ShuttleDraft): number {
  if (item.mode === 'PIECE') {
    if (item.piecesPerTube <= 0) return 0
    return Math.round(
      effectiveUsedPieces(item) * item.unitPrice / item.piecesPerTube,
    )
  }
  return item.quantity * item.unitPrice
}

function paymentStatus(item: PaymentDraft): string {
  if (item.amountOwed === 0) return 'Không phải thu'
  if (item.amountPaid === 0) return 'Chưa thu'
  if (item.amountPaid < item.amountOwed) return 'Thu một phần'
  return 'Đã thu đủ'
}

type FinanceDraft = Omit<SaveSessionFinanceRequest, 'shuttleItems' | 'participantPayments'> & {
  readonly shuttles: readonly ShuttleDraft[]
  readonly payments: readonly PaymentDraft[]
}

function fromServer(finance: SessionFinanceResponse, roster: readonly ParticipantView[]): FinanceDraft {
  const rows = new Map<string, PaymentDraft>()
  // A saved receipt is never omitted just because the current roster is incomplete.
  for (const row of finance.participantPayments ?? []) {
    rows.set(row.sessionParticipantId, {
      sessionParticipantId: row.sessionParticipantId, participantCode: row.participantCode,
      displayName: row.displayName, amountOwed: row.amountOwed, amountPaid: row.amountPaid,
    })
  }
  for (const person of roster) {
    const saved = rows.get(person.sessionParticipantId)
    rows.set(person.sessionParticipantId, {
      sessionParticipantId: person.sessionParticipantId, participantCode: person.participantCode,
      displayName: person.displayName, amountOwed: saved?.amountOwed ?? 0, amountPaid: saved?.amountPaid ?? 0,
    })
  }
  return {
    maleCount: finance.maleCount, maleFeePerPerson: finance.maleFeePerPerson,
    femaleCount: finance.femaleCount, femaleFeePerPerson: finance.femaleFeePerPerson,
    courtCount: finance.courtCount, courtHours: finance.courtHours, courtHourlyRate: finance.courtHourlyRate,
    shuttles: finance.shuttleItems.map(item => ({
      key: item.id, name: item.name,
      mode: typeof item.usedPieces === 'number' && typeof item.piecesPerTube === 'number' ? 'PIECE' : 'TUBE',
      quantity: item.quantity, unitPrice: item.unitPrice,
      usedPieces: item.usedPieces ?? 0, piecesPerTube: item.piecesPerTube ?? 12,
      inventoryTracked: typeof item.openingPieces === 'number' && typeof item.closingPieces === 'number',
      openingPieces: item.openingPieces ?? 0, closingPieces: item.closingPieces ?? 0,
    })),
    payments: [...rows.values()].sort((a, b) => a.participantCode - b.participantCode || a.sessionParticipantId.localeCompare(b.sessionParticipantId)),
  }
}

function paymentValues(rows: readonly PaymentDraft[]) {
  return rows.map(({ sessionParticipantId, amountOwed, amountPaid }) => ({ sessionParticipantId, amountOwed, amountPaid }))
    .sort((a, b) => a.sessionParticipantId.localeCompare(b.sessionParticipantId))
}

function shuttleValues(rows: readonly ShuttleDraft[]) {
  return rows.map(({ key: _key, ...value }) => value)
}

function same(a: unknown, b: unknown) { return JSON.stringify(a) === JSON.stringify(b) }

function draftSignature(draft: FinanceDraft) {
  return JSON.stringify({ ...draft, shuttles: shuttleValues(draft.shuttles), payments: paymentValues(draft.payments) })
}

function serverSignature(finance: SessionFinanceResponse) {
  return JSON.stringify([
    finance.updatedAt, finance.closed ?? false, finance.inventoryTrackingSupported === true,
    Array.isArray(finance.participantPayments), draftSignature(fromServer(finance, [])),
  ])
}

function rosterSignature(roster: readonly ParticipantView[]) {
  return JSON.stringify(roster.map(p => [p.sessionParticipantId, p.participantCode, p.displayName])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0]))))
}

function inputStamp(finance: SessionFinanceResponse, roster: readonly ParticipantView[]) {
  return JSON.stringify([serverSignature(finance), rosterSignature(roster)])
}

// Three-way merge: adopt independent authoritative changes; never silently
// overwrite a locally edited field with a concurrent server change (or vice versa).
function mergeDraft(base: FinanceDraft, local: FinanceDraft, remote: FinanceDraft) {
  const conflicts: string[] = []
  function choose<T>(before: T, mine: T, theirs: T, label: string, equal: (a: T, b: T) => boolean = same): T {
    if (equal(mine, before)) return theirs
    if (equal(theirs, before) || equal(mine, theirs)) return mine
    conflicts.push(label)
    return mine
  }
  const baseRows = new Map(base.payments.map(p => [p.sessionParticipantId, p]))
  const localRows = new Map(local.payments.map(p => [p.sessionParticipantId, p]))
  const remoteRows = new Map(remote.payments.map(p => [p.sessionParticipantId, p]))
  const payments: PaymentDraft[] = []
  for (const id of new Set([...baseRows.keys(), ...localRows.keys(), ...remoteRows.keys()])) {
    const before = baseRows.get(id), mine = localRows.get(id), theirs = remoteRows.get(id)
    if (!theirs) {
      if (mine && (!before || before.amountPaid > 0 || before.amountOwed > 0 ||
        mine.amountOwed !== before.amountOwed || mine.amountPaid !== before.amountPaid)) {
        conflicts.push('Người chơi không còn trong dữ liệu: ' + mine.displayName)
        payments.push(mine)
      }
      continue
    }
    if (!mine) { payments.push(theirs); continue }
    // Missing baseline is a new row, not permission to erase an existing receipt.
    if (!before) {
      if (mine.amountOwed !== theirs.amountOwed || mine.amountPaid !== theirs.amountPaid) conflicts.push('Người chơi mới: ' + theirs.displayName)
      payments.push(mine)
      continue
    }
    // An external decrease of a recorded receipt requires explicit review.
    // A matching intentional local correction can converge after a lost response.
    const receiptReduced = theirs.amountPaid < before.amountPaid && mine.amountPaid !== theirs.amountPaid
    if (receiptReduced) conflicts.push('Khoản đã thu trên máy chủ giảm: ' + theirs.displayName)
    payments.push({
      ...theirs,
      amountOwed: choose(before.amountOwed, mine.amountOwed, theirs.amountOwed, 'Mức phí: ' + theirs.displayName),
      amountPaid: receiptReduced ? mine.amountPaid : choose(before.amountPaid, mine.amountPaid, theirs.amountPaid, 'Đã thu: ' + theirs.displayName),
    })
  }
  const draft: FinanceDraft = {
    maleCount: choose(base.maleCount, local.maleCount, remote.maleCount, 'Số người nam'),
    maleFeePerPerson: choose(base.maleFeePerPerson, local.maleFeePerPerson, remote.maleFeePerPerson, 'Giá nam'),
    femaleCount: choose(base.femaleCount, local.femaleCount, remote.femaleCount, 'Số người nữ'),
    femaleFeePerPerson: choose(base.femaleFeePerPerson, local.femaleFeePerPerson, remote.femaleFeePerPerson, 'Giá nữ'),
    courtCount: choose(base.courtCount, local.courtCount, remote.courtCount, 'Số sân'),
    courtHours: choose(base.courtHours, local.courtHours, remote.courtHours, 'Giờ sân'),
    courtHourlyRate: choose(base.courtHourlyRate, local.courtHourlyRate, remote.courtHourlyRate, 'Giá sân'),
    shuttles: choose(base.shuttles, local.shuttles, remote.shuttles, 'Tiền cầu',
      (a, b) => same(shuttleValues(a), shuttleValues(b))),
    payments: payments.sort((a, b) => a.participantCode - b.participantCode || a.sessionParticipantId.localeCompare(b.sessionParticipantId)),
  }
  return { draft, conflicts }
}

function requestFor(draft: FinanceDraft, finance: SessionFinanceResponse): SaveSessionFinanceRequest {
  return {
    maleCount: draft.maleCount, maleFeePerPerson: draft.maleFeePerPerson,
    femaleCount: draft.femaleCount, femaleFeePerPerson: draft.femaleFeePerPerson,
    courtCount: draft.courtCount, courtHours: draft.courtHours, courtHourlyRate: draft.courtHourlyRate,
    shuttleItems: draft.shuttles.filter(item => item.name.trim().length > 0).map(item => ({
      name: item.name.trim(), quantity: item.mode === 'TUBE' ? item.quantity : 0, unitPrice: item.unitPrice,
      usedPieces: item.mode === 'PIECE' ? effectiveUsedPieces(item) : null,
      piecesPerTube: item.mode === 'PIECE' ? item.piecesPerTube : null,
      ...(finance.inventoryTrackingSupported === true ? {
        openingPieces: item.mode === 'PIECE' && item.inventoryTracked ? item.openingPieces : null,
        closingPieces: item.mode === 'PIECE' && item.inventoryTracked ? item.closingPieces : null,
      } : {}),
    })),
    ...(Array.isArray(finance.participantPayments) ? { participantPayments: paymentValues(draft.payments) } : {}),
  }
}

function persistedMatches(finance: SessionFinanceResponse, request: SaveSessionFinanceRequest) {
  return same(requestFor(fromServer(finance, []), finance), request)
}

const PAYMENT_PAGE_SIZE = 10

type FeeGroup = 'male' | 'female' | 'free'

function FinanceSection({ title, eyebrow, children }: {
  readonly title: string
  readonly eyebrow?: string
  readonly children: ReactNode
}) {
  return (
    <CollapsibleSection className="finance-section" label={title}
      heading={<h3>{eyebrow && <span className="eyebrow finance-section-eyebrow">{eyebrow}</span>}<span>{title}</span></h3>}>
      <div className="finance-disclosure-body">{children}</div>
    </CollapsibleSection>
  )
}

export function SessionFinancePanel({
  sessionId,
  participants,
  completedMatchCount,
  onClose,
}: {
  readonly sessionId: string
  readonly participants: readonly ParticipantView[]
  readonly completedMatchCount: number
  readonly onClose: () => void
}) {
  const queryClient = useQueryClient()
  const queryKey = ['sessionFinance', sessionId] as const
  const financeQuery = useQuery({
    queryKey,
    queryFn: ({ signal }) => getSessionFinance(sessionId, signal),
    retry: false,
  })
  const [maleCount, setMaleCount] = useState(0)
  const [maleFee, setMaleFee] = useState(0)
  const [femaleCount, setFemaleCount] = useState(0)
  const [femaleFee, setFemaleFee] = useState(0)
  const [courtCount, setCourtCount] = useState(0)
  const [courtHours, setCourtHours] = useState(0)
  const [courtHourlyRate, setCourtHourlyRate] = useState(0)
  const [shuttles, setShuttles] = useState<readonly ShuttleDraft[]>([])
  const [payments, setPayments] = useState<readonly PaymentDraft[]>([])
  const [feeGroups, setFeeGroups] = useState<Readonly<Record<string, FeeGroup>>>({})
  const [feePage, setFeePage] = useState(1)
  const [paymentPage, setPaymentPage] = useState(1)
  const paymentListRef = useRef<HTMLDivElement>(null)
  const paymentPageCount = Math.max(1, Math.ceil(payments.length / PAYMENT_PAGE_SIZE))
  const currentPaymentPage = Math.min(paymentPage, paymentPageCount)
  const paymentStart = (currentPaymentPage - 1) * PAYMENT_PAGE_SIZE
  const visiblePayments = payments.slice(paymentStart, paymentStart + PAYMENT_PAGE_SIZE)
  const currentFeePage = Math.min(feePage, paymentPageCount)
  const feeStart = (currentFeePage - 1) * PAYMENT_PAGE_SIZE
  const visibleFeePlayers = payments.slice(feeStart, feeStart + PAYMENT_PAGE_SIZE)

  function assignFee(ids: readonly string[], group: FeeGroup) {
    const selected = new Set(ids)
    const amount = group === 'male' ? maleFee : group === 'female' ? femaleFee : 0
    setFeeGroups(current => ({ ...current, ...Object.fromEntries(ids.map(id => [id, group])) }))
    setPayments(current => current.map(payment => selected.has(payment.sessionParticipantId)
      ? { ...payment, amountOwed: amount } : payment))
  }

  function changeFee(group: 'male' | 'female', amount: number) {
    if (group === 'male') setMaleFee(amount)
    else setFemaleFee(amount)
    setPayments(current => current.map(payment => feeGroups[payment.sessionParticipantId] === group
      ? { ...payment, amountOwed: amount } : payment))
  }

  function changePaymentPage(page: number) {
    setPaymentPage(page)
    if (paymentListRef.current) paymentListRef.current.scrollTop = 0
  }
  const [baseline, setBaseline] = useState<FinanceDraft | null>(null)
  const [appliedStamp, setAppliedStamp] = useState('')
  const [conflicts, setConflicts] = useState<readonly string[]>([])
  const [closePrompt, setClosePrompt] = useState(false)
  const [operation, setOperation] = useState<'save' | 'collect' | 'close' | 'reconcile' | null>(null)
  const inFlight = useRef(false)
  const latestRoster = useRef(participants)
  useLayoutEffect(() => { latestRoster.current = participants }, [participants])
  const [needsReconcile, setNeedsReconcile] = useState(false)
  const lastReconciledSignature = useRef<string | null>(null)
  const [actionError, setActionError] = useState<unknown>(null)
  const [notice, setNotice] = useState('')
  const [showPresetCatalog, setShowPresetCatalog] = useState(false)
  const [presetName, setPresetName] = useState('')
  const [presetTubePrice, setPresetTubePrice] = useState(0)
  const [presetPiecesPerTube, setPresetPiecesPerTube] = useState(12)

  const draft: FinanceDraft = useMemo(() => ({
    maleCount, maleFeePerPerson: maleFee, femaleCount, femaleFeePerPerson: femaleFee,
    courtCount, courtHours, courtHourlyRate, shuttles, payments,
  }), [maleCount, maleFee, femaleCount, femaleFee, courtCount, courtHours, courtHourlyRate, shuttles, payments])
  const dirty = baseline !== null && draftSignature(draft) !== draftSignature(baseline)
  const finance = financeQuery.data
  const stamp = finance ? inputStamp(finance, participants) : ''
  const busy = operation !== null
  const closed = finance?.closed ?? false
  const stale = !finance || baseline === null || stamp !== appliedStamp
  const writeBlocked = closed || busy || stale || needsReconcile || conflicts.length > 0 || financeQuery.isError || financeQuery.isFetching

  function applyDraft(next: FinanceDraft) {
    setMaleCount(next.maleCount)
    setMaleFee(next.maleFeePerPerson)
    setFemaleCount(next.femaleCount)
    setFemaleFee(next.femaleFeePerPerson)
    setCourtCount(next.courtCount)
    setCourtHours(next.courtHours)
    setCourtHourlyRate(next.courtHourlyRate)
    setShuttles(next.shuttles)
    setPayments(next.payments)
    // Group choice is local UI state, not a persisted gender attribute.
    setFeeGroups(current => Object.fromEntries(Object.entries(current).filter(([id, group]) => {
      const row = next.payments.find(p => p.sessionParticipantId === id)
      const fee = group === 'male' ? next.maleFeePerPerson : group === 'female' ? next.femaleFeePerPerson : 0
      return row !== undefined && row.amountOwed === fee
    })))
  }

  useEffect(() => {
    if (!finance || busy || stamp === appliedStamp || conflicts.length > 0) return
    const remote = fromServer(finance, participants)
    const result = baseline === null ? { draft: remote, conflicts: [] } : mergeDraft(baseline, draft, remote)
    applyDraft(result.draft)
    setBaseline(remote)
    setAppliedStamp(stamp)
    setConflicts(result.conflicts)
  }, [finance, participants, busy, stamp, appliedStamp, baseline, draft, conflicts.length])

  useEffect(() => {
    if (!dirty && !needsReconcile && !busy && conflicts.length === 0) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, needsReconcile, busy, conflicts.length])

  const totals = useMemo(() => {
    const maleRevenue = maleCount * maleFee
    const femaleRevenue = femaleCount * femaleFee
    const participantRevenue = maleRevenue + femaleRevenue
    const courtCost = Math.round(courtCount * courtHours * courtHourlyRate)
    const shuttleCost = shuttles.reduce(
      (sum, item) => sum + shuttleItemCost(item),
      0,
    )
    const totalExpense = courtCost + shuttleCost
    return {
      maleRevenue,
      femaleRevenue,
      participantRevenue,
      courtCost,
      shuttleCost,
      totalExpense,
      netAmount: participantRevenue - totalExpense,
    }
  }, [
    courtCount,
    courtHourlyRate,
    courtHours,
    femaleCount,
    femaleFee,
    maleCount,
    maleFee,
    shuttles,
  ])

  const paymentTotals = useMemo(() => {
    const totalOwed = payments.reduce((sum, item) => sum + item.amountOwed, 0)
    const totalPaid = payments.reduce((sum, item) => sum + item.amountPaid, 0)
    return {
      totalOwed,
      totalPaid,
      outstandingAmount: totalOwed - totalPaid,
    }
  }, [payments])

  const shuttleAnalytics = useMemo(() => ({
    perCompletedMatch:
      completedMatchCount > 0
        ? Math.round(totals.shuttleCost / completedMatchCount)
        : null,
    perParticipant:
      participants.length > 0
        ? Math.round(totals.shuttleCost / participants.length)
        : null,
  }), [
    completedMatchCount,
    participants.length,
    totals.shuttleCost,
  ])

  const settlementSupported = Array.isArray(
    financeQuery.data?.participantPayments,
  )
  const paymentInvalid = settlementSupported && payments.some(payment => payment.amountPaid > payment.amountOwed)
  const unassignedFees = settlementSupported ? payments.filter(payment => payment.amountOwed === 0 && feeGroups[payment.sessionParticipantId] === undefined) : []
  const feesNeedReview = (maleFee > 0 || femaleFee > 0) && unassignedFees.length > 0
  const inventorySupported =
    financeQuery.data?.inventoryTrackingSupported === true
  const inventoryInvalid =
    inventorySupported &&
    shuttles.some(
      (item) =>
        item.mode === 'PIECE' &&
        item.inventoryTracked &&
        item.closingPieces > item.openingPieces,
    )

  const presetQuery = useQuery({
    queryKey: ['shuttleCatalogPresets'],
    queryFn: ({ signal }) => listShuttleCatalogPresets(signal),
    enabled: showPresetCatalog,
    retry: false,
  })

  const buildRequest = (paymentDrafts: readonly PaymentDraft[] = payments): SaveSessionFinanceRequest => {
    if (!finance) throw new Error('Finance not loaded')
    // Retain the original participant-code ordering in the public payload.
    const request = requestFor({ ...draft, payments: paymentDrafts }, finance)
    return Array.isArray(finance.participantPayments) ? {
      ...request, participantPayments: paymentDrafts.map(({ sessionParticipantId, amountOwed, amountPaid }) =>
        ({ sessionParticipantId, amountOwed, amountPaid })),
    } : request
  }

  const presetMutation = useMutation({
    mutationFn: createShuttleCatalogPreset,
    onSuccess: (created) => {
      queryClient.setQueryData<readonly ShuttleCatalogPresetResponse[]>(
        ['shuttleCatalogPresets'],
        (current = []) => [...current, created]
          .sort((left, right) => left.name.localeCompare(right.name, 'vi')),
      )
      setPresetName('')
      setPresetTubePrice(0)
      setPresetPiecesPerTube(12)
    },
  })

  const deactivatePresetMutation = useMutation({
    mutationFn: (preset: ShuttleCatalogPresetResponse) =>
      updateShuttleCatalogPreset(preset.id, {
        name: preset.name,
        defaultTubePrice: preset.defaultTubePrice,
        defaultPiecesPerTube: preset.defaultPiecesPerTube,
        active: false,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData<readonly ShuttleCatalogPresetResponse[]>(
        ['shuttleCatalogPresets'],
        (current = []) => current
          .map((preset) => preset.id === updated.id ? updated : preset)
          .sort((left, right) => left.name.localeCompare(right.name, 'vi')),
      )
    },
  })

  async function readAuthoritative() {
    await queryClient.cancelQueries({ queryKey, exact: true })
    return getSessionFinance(sessionId)
  }

  async function publishAuthoritative(value: SessionFinanceResponse) {
    await queryClient.cancelQueries({ queryKey, exact: true })
    queryClient.setQueryData(queryKey, value)
  }

  async function acceptCommitted(value: SessionFinanceResponse) {
    const roster = latestRoster.current
    const next = fromServer(value, roster)
    applyDraft(next)
    setBaseline(next)
    setAppliedStamp(inputStamp(value, roster))
    await publishAuthoritative(value)
  }

  async function reconcileServer() {
    if (inFlight.current) return
    inFlight.current = true
    setOperation('reconcile')
    setActionError(null)
    try {
      const value = await readAuthoritative()
      await publishAuthoritative(value)
      lastReconciledSignature.current = serverSignature(value)
      setNeedsReconcile(false)
      setNotice(value.closed ? 'Máy chủ xác nhận sổ đã chốt.' : 'Đã đọc lại tài chính từ máy chủ. Kiểm tra dữ liệu trước khi thực hiện tiếp.')
    } catch (error) {
      setActionError(error)
      setNeedsReconcile(true)
    } finally {
      inFlight.current = false
      setOperation(null)
    }
  }

  async function runFinanceAction(kind: 'save' | 'collect' | 'close', participantId?: string, closeAfterSave = false) {
    if (inFlight.current || writeBlocked || !finance || inventoryInvalid || paymentInvalid) return
    if (kind === 'close' && (!settlementSupported || feesNeedReview || paymentTotals.outstandingAmount !== 0)) return
    const selected = payments.find(p => p.sessionParticipantId === participantId)
    if (kind === 'collect' && (dirty || !selected || selected.amountOwed === 0 || selected.amountPaid === selected.amountOwed)) return
    const request = buildRequest(kind === 'collect' ? payments.map(p =>
      p.sessionParticipantId === participantId ? { ...p, amountPaid: p.amountOwed } : p) : payments)
    const expected = serverSignature(finance)
    const rosterAtStart = rosterSignature(participants)
    const rosterChanged = () => rosterSignature(latestRoster.current) !== rosterAtStart
    inFlight.current = true
    setOperation(kind)
    setActionError(null)
    setNotice('')
    let writeAttempted = false
    try {
      const fresh = await readAuthoritative()
      if (serverSignature(fresh) !== expected || fresh.closed || rosterChanged()) {
        await publishAuthoritative(fresh)
        setNotice('Dữ liệu đã thay đổi. Hãy kiểm tra lại trước khi lưu.')
        return
      }
      // Compare canonical UUID order, but keep the established request body ordering.
      const canonical = requestFor({ ...draft, payments: kind === 'collect' ? payments.map(p =>
        p.sessionParticipantId === participantId ? { ...p, amountPaid: p.amountOwed } : p) : payments }, finance)
      let saved = fresh
      // Do not replay a confirmed ledger save after reconciliation, nor write
      // the same persisted payload merely to close it. Preserve initial Save
      // semantics for a never-created empty ledger outside recovery.
      const alreadySaved = persistedMatches(fresh, canonical)
      const safeNoOp = alreadySaved && (kind === 'close' ||
        (kind === 'save' && (fresh.createdAt !== null || lastReconciledSignature.current === expected)))
      if (!safeNoOp) {
        writeAttempted = true
        saved = await saveSessionFinance(sessionId, request)
        // Do not drop a draft on an unexpected acknowledgement.
        if (!persistedMatches(saved, canonical)) {
          await publishAuthoritative(saved)
          setNeedsReconcile(true)
          setNotice('Dữ liệu trả về khác yêu cầu lưu. Hãy đối chiếu lại với máy chủ.')
          return
        }
        await acceptCommitted(saved)
      } else if (kind === 'save') {
        await acceptCommitted(fresh)
      }
      lastReconciledSignature.current = null
      if (rosterChanged()) {
        setNotice('Danh sách người chơi đã thay đổi. Kiểm tra lại trước khi chốt sổ hoặc đóng bảng.')
        return
      }
      if (kind === 'close') {
        if (saved.closed || saved.outstandingAmount !== 0) {
          await publishAuthoritative(saved)
          setNotice('Kiểm tra lại trạng thái sổ và số tiền còn thiếu.')
          return
        }
        writeAttempted = true
        const result = await closeSessionFinance(sessionId)
        if (result.closed !== true) {
          await publishAuthoritative(result)
          setNeedsReconcile(true)
          setNotice('Chưa xác nhận được trạng thái chốt sổ.')
          return
        }
        await acceptCommitted(result)
        setNotice('Đã chốt sổ tài chính.')
      } else {
        setNotice(kind === 'collect' ? 'Đã lưu khoản thu.' : 'Đã lưu tài chính buổi chơi.')
        if (closeAfterSave) onClose()
      }
      setClosePrompt(false)
    } catch (error) {
      setActionError(error)
      // Even a 5xx or a failed response decode can follow a committed write.
      // Never infer rejection, replay automatically, or permit another write until GET.
      if (writeAttempted) setNeedsReconcile(true)
      else setNotice('Chưa đọc được dữ liệu mới nhất. Không gửi yêu cầu ghi.')
    } finally {
      inFlight.current = false
      setOperation(null)
    }
  }

  function requestClose() {
    if (inFlight.current || busy || needsReconcile || (stale && baseline !== null)) return
    if (dirty || conflicts.length > 0) setClosePrompt(true)
    else onClose()
  }

  function discardConflictDraft() {
    if (inFlight.current || busy || needsReconcile || !finance) return
    if (!window.confirm('Bỏ các chỉnh sửa chưa lưu và dùng dữ liệu tài chính mới nhất từ máy chủ?')) return
    const next = fromServer(finance, participants)
    applyDraft(next)
    setBaseline(next)
    setAppliedStamp(stamp)
    setConflicts([])
    setFeeGroups({})
    setNotice('Đã tải lại dữ liệu tài chính. Kiểm tra trước khi lưu.')
    setClosePrompt(false)
  }

  const addShuttleFromPreset = (presetId: string) => {
    const preset = presetQuery.data?.find((candidate) => candidate.id === presetId)
    if (preset === undefined) return
    setShuttles((current) => [
      ...current,
      {
        key: `preset-${preset.id}-${Date.now()}-${current.length}`,
        name: preset.name,
        mode: 'PIECE',
        quantity: 0,
        unitPrice: preset.defaultTubePrice,
        usedPieces: 0,
        piecesPerTube: preset.defaultPiecesPerTube,
        inventoryTracked: false,
        openingPieces: 0,
        closingPieces: 0,
      },
    ])
  }

  const updateShuttle = (
    key: string,
    patch: Partial<Omit<ShuttleDraft, 'key'>>,
  ) => {
    setShuttles((current) =>
      current.map((item) =>
        item.key === key ? { ...item, ...patch } : item,
      ),
    )
  }

  const updatePayment = (
    sessionParticipantId: string,
    patch: Pick<PaymentDraft, 'amountPaid'>,
  ) => {
    setPayments((current) =>
      current.map((item) =>
        item.sessionParticipantId === sessionParticipantId
          ? { ...item, ...patch }
          : item,
      ),
    )
  }

  const exportSettlement = () => {
    const csv = buildSessionFinanceCsv(
      {
        sessionId,
        closed,
        completedMatchCount,
        participantCount: participants.length,
        participantRevenue: totals.participantRevenue,
        courtCost: totals.courtCost,
        shuttleCost: totals.shuttleCost,
        totalExpense: totals.totalExpense,
        netAmount: totals.netAmount,
        shuttleCostPerCompletedMatch: shuttleAnalytics.perCompletedMatch,
        shuttleCostPerParticipant: shuttleAnalytics.perParticipant,
        totalOwed: paymentTotals.totalOwed,
        totalPaid: paymentTotals.totalPaid,
        outstandingAmount: paymentTotals.outstandingAmount,
      },
      shuttles.map((item) => ({
        name: item.name,
        pricingMode: item.mode,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        usedPieces: effectiveUsedPieces(item),
        piecesPerTube: item.piecesPerTube,
        inventoryTracked: item.inventoryTracked,
        openingPieces: item.openingPieces,
        closingPieces: item.closingPieces,
        totalCost: shuttleItemCost(item),
      })),
      payments.map((item) => ({
        participantCode: item.participantCode,
        displayName: item.displayName,
        amountOwed: item.amountOwed,
        amountPaid: item.amountPaid,
        status: paymentStatus(item),
      })),
    )
    const url = URL.createObjectURL(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
    )
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'session-' + sessionId + '-finance.csv'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="session-finance-backdrop" role="presentation">
      <section
        className="session-finance-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="session-finance-title"
      >
        <header className="session-finance-header">
          <div>
            <p className="eyebrow">Tổng kết buổi chơi</p>
            <h2 id="session-finance-title">Tài chính buổi chơi</h2>
            <p>
              Tổng thu người chơi trừ tiền sân và tiền cầu để ra số còn lại
              của buổi.
            </p>
          </div>
          <button
            className="secondary-action-button"
            type="button"
            disabled={busy || needsReconcile || (stale && baseline !== null)}
            onClick={requestClose}
          >
            Đóng
          </button>
        </header>

        <div className="session-finance-body">
        {closePrompt && (
          <div role="alert" className="action-feedback">
            <p>Bạn có thay đổi tài chính chưa lưu.</p>
            <button type="button" disabled={busy} onClick={() => setClosePrompt(false)}>Tiếp tục chỉnh sửa</button>
            <button type="button" disabled={busy || needsReconcile} onClick={onClose}>Bỏ thay đổi và đóng</button>
            <button type="button" disabled={writeBlocked || inventoryInvalid || paymentInvalid}
              onClick={() => void runFinanceAction('save', undefined, true)}>Lưu rồi đóng</button>
          </div>
        )}
        {dirty && <p role="status">Có thay đổi chưa lưu. Lưu tài chính trước khi dùng Thu đủ.</p>}
        {conflicts.length > 0 && (
          <div role="alert" className="action-feedback">
            <p>Dữ liệu tài chính có xung đột. Bản nháp được giữ lại; chưa thể ghi.</p>
            <ul>{conflicts.map((conflict, index) => <li key={index}>{conflict}</li>)}</ul>
            <button type="button" disabled={busy || needsReconcile} onClick={discardConflictDraft}>Bỏ bản nháp và tải dữ liệu máy chủ</button>
          </div>
        )}
        {(needsReconcile || financeQuery.isError) && (
          <div role="alert" className="action-feedback">
            <p>Chưa xác định chắc chắn kết quả. Đọc lại dữ liệu máy chủ trước khi thử lại.</p>
            <button type="button" disabled={busy} onClick={() => void reconcileServer()}>Đối chiếu với máy chủ</button>
          </div>
        )}
        {financeQuery.isPending ? (
          <p>Đang tải dữ liệu tài chính…</p>
        ) : financeQuery.isError && financeQuery.data === undefined ? (
          <p className="action-feedback" role="alert">
            Không thể tải dữ liệu tài chính.
          </p>
        ) : (
          <>
            {closed && (
              <p className="action-feedback" role="status">
                Sổ tài chính đã chốt. Dữ liệu hiện ở chế độ chỉ đọc.
              </p>
            )}

              <FinanceSection eyebrow="Tiền người chơi" title="Nam / Nữ">
                <fieldset className="finance-fields" disabled={closed || busy}>
                <div className="finance-grid finance-player-grid">
                  <label>
                    <span>Số người nam</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={maleCount}
                      onChange={(event) => setMaleCount(integer(event.target.value))}
                    />
                  </label>
                  <label>
                    <span>Giá / nam</span>
                    <input
                      type="number"
                      min="0"
                      step="1000"
                      value={maleFee}
                      onChange={(event) => changeFee('male', integer(event.target.value))}
                    />
                  </label>
                  <div className="finance-formula">
                    Nam: <strong>{money(totals.maleRevenue)}</strong>
                  </div>

                  <label>
                    <span>Số người nữ</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={femaleCount}
                      onChange={(event) => setFemaleCount(integer(event.target.value))}
                    />
                  </label>
                  <label>
                    <span>Giá / nữ</span>
                    <input
                      type="number"
                      min="0"
                      step="1000"
                      value={femaleFee}
                      onChange={(event) => changeFee('female', integer(event.target.value))}
                    />
                  </label>
                  <div className="finance-formula">
                    Nữ: <strong>{money(totals.femaleRevenue)}</strong>
                  </div>
                </div>
                </fieldset>
                {settlementSupported && payments.length > 0 && (
                  <div className="finance-fee-assignment">
                    <h4>Áp mức phí cho người chơi</h4>
                    <p className="action-note">Chọn mức giá nam/nữ hoặc miễn phí. Không suy đoán từ tên; số tiền đã lưu được giữ nguyên cho đến khi bạn chọn mức phí mới.</p>
                    <fieldset className="finance-fields" disabled={closed || busy}>
                      <div className="finance-fee-actions">
                        <button type="button" className="secondary-action-button" disabled={!unassignedFees.length || maleFee <= 0}
                          onClick={() => assignFee(unassignedFees.map(payment => payment.sessionParticipantId), 'male')}>Áp giá nam cho người chưa có mức phí</button>
                        <button type="button" className="secondary-action-button" disabled={!unassignedFees.length || femaleFee <= 0}
                          onClick={() => assignFee(unassignedFees.map(payment => payment.sessionParticipantId), 'female')}>Áp giá nữ cho người chưa có mức phí</button>
                      </div>
                      <div className="finance-fee-list">
                        {visibleFeePlayers.map(payment => (
                          <label className="finance-fee-row" key={payment.sessionParticipantId}>
                            <span>#{payment.participantCode} {payment.displayName} · {money(payment.amountOwed)}</span>
                            <select aria-label={`Mức phí ${payment.displayName}`} value={feeGroups[payment.sessionParticipantId] ?? ''}
                              onChange={event => {
                                const group = event.target.value
                                if (group === 'male' || group === 'female' || group === 'free') assignFee([payment.sessionParticipantId], group)
                              }}>
                              <option value="" disabled>{payment.amountOwed > 0 ? 'Giữ mức đã lưu' : 'Chọn mức phí'}</option>
                              <option value="male">Giá nam · {money(maleFee)}</option>
                              <option value="female">Giá nữ · {money(femaleFee)}</option>
                              <option value="free">Miễn phí</option>
                            </select>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    {paymentPageCount > 1 && (
                      <nav className="finance-payment-pagination" aria-label="Phân trang mức phí">
                        <button type="button" className="secondary-action-button" disabled={currentFeePage === 1} onClick={() => setFeePage(currentFeePage - 1)}>Trước</button>
                        <span>Trang {currentFeePage} / {paymentPageCount}</span>
                        <button type="button" className="secondary-action-button" disabled={currentFeePage === paymentPageCount} onClick={() => setFeePage(currentFeePage + 1)}>Sau</button>
                      </nav>
                    )}
                  </div>
                )}
              </FinanceSection>

              {settlementSupported && (
                <FinanceSection eyebrow="Đối soát người chơi" title="Phải thu / đã thu">
                  {payments.length === 0 ? (
                    <p className="empty-panel">Phiên chưa có người chơi để đối soát.</p>
                  ) : (
                    <>
                    <p className="finance-payment-range" role="status">Hiển thị {paymentStart + 1}–{Math.min(paymentStart + PAYMENT_PAGE_SIZE, payments.length)} / {payments.length} người chơi</p>
                    <fieldset className="finance-fields" disabled={closed || busy}>
                    <div className="finance-payment-list" id="finance-payment-page"
                      ref={paymentListRef} role="region" aria-label="Danh sách đối soát người chơi" tabIndex={0}>
                    {visiblePayments.map((payment) => (
                      <div
                        className="finance-payment-row"
                        key={payment.sessionParticipantId}
                      >
                        <div className="finance-payment-player">
                          <strong>#{payment.participantCode} {payment.displayName}</strong>
                          <span>{payment.amountOwed === 0 && feeGroups[payment.sessionParticipantId] === undefined && (maleFee > 0 || femaleFee > 0) ? 'Chưa chọn mức phí' : paymentStatus(payment)}</span>
                          <span aria-label={`Phải thu ${payment.displayName}`}>Phải thu: <strong>{money(payment.amountOwed)}</strong></span>
                        </div>
                        <label>
                          <span>Đã thu</span>
                          <input
                            aria-label={`Đã thu ${payment.displayName}`}
                            type="number"
                            min="0"
                            step="1000"
                            value={payment.amountPaid}
                            onChange={(event) =>
                              updatePayment(payment.sessionParticipantId, {
                                amountPaid: integer(event.target.value),
                              })
                            }
                          />
                        </label>
                        <button
                          className="secondary-action-button"
                          type="button"
                          disabled={
                            payment.amountOwed === 0 ||
                            payment.amountPaid === payment.amountOwed ||
                            dirty || writeBlocked || inventoryInvalid || paymentInvalid
                          }
                          onClick={() => void runFinanceAction('collect', payment.sessionParticipantId)}
                        >
                          {payment.amountOwed === 0
                            ? (feeGroups[payment.sessionParticipantId] === undefined && (maleFee > 0 || femaleFee > 0) ? 'Chưa chọn mức phí' : 'Không cần thu')
                            : payment.amountPaid === payment.amountOwed
                              ? '✓ Đã thu đủ'
                              : operation === 'collect' ? 'Đang lưu…' : 'Thu đủ'}
                        </button>
                        <div className="finance-payment-remaining">
                          Còn <strong>{money(
                            Math.max(0, payment.amountOwed - payment.amountPaid),
                          )}</strong>
                        </div>
                      </div>
                    ))}
                    </div>
                    </fieldset>
                    {paymentPageCount > 1 && (
                      <nav className="finance-payment-pagination" aria-label="Phân trang đối soát">
                        <button type="button" className="secondary-action-button" aria-controls="finance-payment-page"
                          disabled={currentPaymentPage === 1} onClick={() => changePaymentPage(currentPaymentPage - 1)}>Trước</button>
                        <span aria-live="polite">Trang {currentPaymentPage} / {paymentPageCount}</span>
                        <button type="button" className="secondary-action-button" aria-controls="finance-payment-page"
                          disabled={currentPaymentPage === paymentPageCount} onClick={() => changePaymentPage(currentPaymentPage + 1)}>Sau</button>
                      </nav>
                    )}
                    </>
                  )}
                  <div className="finance-payment-summary" aria-label="Tổng đối soát">
                    <span>Phải thu: <strong>{money(paymentTotals.totalOwed)}</strong></span>
                    <span>Đã thu: <strong>{money(paymentTotals.totalPaid)}</strong></span>
                    <span>Còn thiếu: <strong>{money(paymentTotals.outstandingAmount)}</strong></span>
                  </div>
                </FinanceSection>
              )}

              <FinanceSection eyebrow="Chi phí sân" title="Tiền giờ của các sân">
                <fieldset className="finance-fields" disabled={closed || busy}>
                <div className="finance-grid finance-court-grid">
                  <label>
                    <span>Số sân</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={courtCount}
                      onChange={(event) => setCourtCount(integer(event.target.value))}
                    />
                  </label>
                  <label>
                    <span>Số giờ / sân</span>
                    <input
                      type="number"
                      min="0"
                      step="0.25"
                      value={courtHours}
                      onChange={(event) =>
                        setCourtHours(nonNegativeNumber(event.target.value))
                      }
                    />
                  </label>
                  <label>
                    <span>Giá / giờ / sân</span>
                    <input
                      type="number"
                      min="0"
                      step="1000"
                      value={courtHourlyRate}
                      onChange={(event) =>
                        setCourtHourlyRate(integer(event.target.value))
                      }
                    />
                  </label>
                </div>
                <p className="finance-formula">
                  {courtCount} sân × {courtHours} giờ × {money(courtHourlyRate)}
                  {' = '}
                  <strong>{money(totals.courtCost)}</strong>
                </p>
                </fieldset>
              </FinanceSection>

              <FinanceSection eyebrow="Chi phí cầu" title="Từng loại cầu sử dụng">
                <fieldset className="finance-fields" disabled={closed || busy}>
                <div className="finance-shuttle-heading">
                  <div className="finance-shuttle-heading-actions">
                    <button
                      className="secondary-action-button"
                      type="button"
                      onClick={() => setShowPresetCatalog((current) => !current)}
                    >
                      {showPresetCatalog ? 'Ẩn mẫu cầu' : 'Mẫu cầu'}
                    </button>
                    <button
                      className="secondary-action-button"
                      type="button"
                      onClick={() =>
                        setShuttles((current) => [
                        ...current,
                        {
                          key: `draft-${Date.now()}-${current.length}`,
                          name: '',
                          mode: 'PIECE',
                          quantity: 0,
                          unitPrice: 0,
                          usedPieces: 0,
                          piecesPerTube: 12,
                          inventoryTracked: false,
                          openingPieces: 0,
                          closingPieces: 0,
                        },
                      ])
                      }
                    >
                      + Thêm loại cầu
                    </button>
                  </div>
                </div>

                {showPresetCatalog && (
                  <div className="finance-shuttle-presets">
                    <label>
                      <span>Thêm từ mẫu</span>
                      <select
                        aria-label="Thêm từ mẫu cầu"
                        defaultValue=""
                        onChange={(event) => {
                          addShuttleFromPreset(event.target.value)
                          event.currentTarget.value = ''
                        }}
                      >
                        <option value="">Chọn loại cầu…</option>
                        {(presetQuery.data ?? [])
                          .filter((preset) => preset.active)
                          .map((preset) => (
                            <option key={preset.id} value={preset.id}>
                              {preset.name} · {money(preset.defaultTubePrice)} / ống ·{' '}
                              {preset.defaultPiecesPerTube} trái
                            </option>
                          ))}
                      </select>
                    </label>

                    <div className="finance-preset-create" aria-label="Tạo mẫu cầu">
                      <label>
                        <span>Tên mẫu</span>
                        <input
                          type="text"
                          maxLength={120}
                          value={presetName}
                          onChange={(event) => setPresetName(event.target.value)}
                          placeholder="Ví dụ: Yonex AS-30"
                        />
                      </label>
                      <label>
                        <span>Giá mặc định / ống</span>
                        <input
                          type="number"
                          min="0"
                          step="1000"
                          value={presetTubePrice}
                          onChange={(event) =>
                            setPresetTubePrice(integer(event.target.value))
                          }
                        />
                      </label>
                      <label>
                        <span>Trái mặc định / ống</span>
                        <input
                          type="number"
                          min="1"
                          step="1"
                          value={presetPiecesPerTube}
                          onChange={(event) =>
                            setPresetPiecesPerTube(
                              Math.max(1, integer(event.target.value)),
                            )
                          }
                        />
                      </label>
                      <button
                        className="secondary-action-button"
                        type="button"
                        disabled={
                          presetMutation.isPending ||
                          presetName.trim().length === 0
                        }
                        onClick={() =>
                          presetMutation.mutate({
                            name: presetName.trim(),
                            defaultTubePrice: presetTubePrice,
                            defaultPiecesPerTube: presetPiecesPerTube,
                            active: true,
                          })
                        }
                      >
                        {presetMutation.isPending ? 'Đang lưu mẫu…' : 'Lưu mẫu cầu'}
                      </button>
                    </div>

                    {(presetQuery.data ?? []).filter((preset) => preset.active).length > 0 && (
                      <div className="finance-preset-list" aria-label="Danh sách mẫu cầu">
                        {(presetQuery.data ?? [])
                          .filter((preset) => preset.active)
                          .map((preset) => (
                            <div key={preset.id} className="finance-preset-row">
                              <span>
                                <strong>{preset.name}</strong>
                                {' · '}
                                {money(preset.defaultTubePrice)} / ống
                                {' · '}
                                {preset.defaultPiecesPerTube} trái
                              </span>
                              <button
                                className="danger-action-button"
                                type="button"
                                disabled={deactivatePresetMutation.isPending}
                                onClick={() => {
                                  if (window.confirm(
                                    `Bạn có muốn xóa mẫu cầu “${preset.name}” không? Chi phí cầu đã ghi nhận trong các phiên trước sẽ không bị thay đổi.`,
                                  )) {
                                    deactivatePresetMutation.mutate(preset)
                                  }
                                }}
                              >
                                Xóa mẫu {preset.name}
                              </button>
                            </div>
                          ))}
                      </div>
                    )}

                    {presetQuery.isPending && <p>Đang tải mẫu cầu…</p>}
                    {presetQuery.isError && (
                      <p className="action-feedback" role="alert">
                        Không thể tải danh sách mẫu cầu.
                      </p>
                    )}
                    {presetMutation.isError && (
                      <p className="action-feedback" role="alert">
                        {presetMutation.error instanceof HttpError
                          ? presetMutation.error.message
                          : 'Không thể lưu mẫu cầu.'}
                      </p>
                    )}
                    {deactivatePresetMutation.isError && (
                      <p className="action-feedback" role="alert">
                        {deactivatePresetMutation.error instanceof HttpError
                          ? deactivatePresetMutation.error.message
                          : 'Không thể xóa mẫu cầu.'}
                      </p>
                    )}
                  </div>
                )}

                {shuttles.length === 0 ? (
                  <p className="empty-panel">Chưa nhập chi phí cầu.</p>
                ) : (
                  <div className="finance-shuttle-list">
                    {shuttles.map((item) => (
                      <div className="finance-shuttle-row" key={item.key}>
                        <label>
                          <span>Loại cầu</span>
                          <input
                            type="text"
                            maxLength={120}
                            placeholder="Ví dụ: Yonex AS-30"
                            value={item.name}
                            onChange={(event) =>
                              updateShuttle(item.key, { name: event.target.value })
                            }
                          />
                        </label>
                        <label>
                          <span>Cách tính</span>
                          <select
                            value={item.mode}
                            onChange={(event) =>
                              updateShuttle(item.key, {
                                mode: event.target.value as ShuttlePricingMode,
                              })
                            }
                          >
                            <option value="PIECE">Theo trái</option>
                            <option value="TUBE">Theo ống</option>
                          </select>
                        </label>
                        {item.mode === 'TUBE' ? (
                          <label>
                            <span>Số ống</span>
                            <input
                              type="number"
                              min="0"
                              step="1"
                              value={item.quantity}
                              onChange={(event) =>
                                updateShuttle(item.key, {
                                  quantity: integer(event.target.value),
                                })
                              }
                            />
                          </label>
                        ) : (
                          <>
                            {inventorySupported && (
                              <label className="finance-inventory-toggle">
                                <input
                                  type="checkbox"
                                  checked={item.inventoryTracked}
                                  onChange={(event) =>
                                    updateShuttle(item.key, {
                                      inventoryTracked: event.target.checked,
                                    })
                                  }
                                />
                                <span>Tính từ tồn đầu/cuối</span>
                              </label>
                            )}
                            {item.inventoryTracked ? (
                              <>
                                <label>
                                  <span>Tồn đầu (trái)</span>
                                  <input
                                    type="number"
                                    min="0"
                                    step="1"
                                    value={item.openingPieces}
                                    onChange={(event) =>
                                      updateShuttle(item.key, {
                                        openingPieces: integer(event.target.value),
                                      })
                                    }
                                  />
                                </label>
                                <label>
                                  <span>Tồn cuối (trái)</span>
                                  <input
                                    type="number"
                                    min="0"
                                    step="1"
                                    value={item.closingPieces}
                                    onChange={(event) =>
                                      updateShuttle(item.key, {
                                        closingPieces: integer(event.target.value),
                                      })
                                    }
                                  />
                                </label>
                                <div className="finance-inventory-used">
                                  Đã dùng từ tồn:{' '}
                                  <strong>{effectiveUsedPieces(item)} trái</strong>
                                </div>
                              </>
                            ) : (
                              <label>
                                <span>Đã dùng (trái)</span>
                                <input
                                  type="number"
                                  min="0"
                                  step="1"
                                  value={item.usedPieces}
                                  onChange={(event) =>
                                    updateShuttle(item.key, {
                                      usedPieces: integer(event.target.value),
                                    })
                                  }
                                />
                              </label>
                            )}
                            <label>
                              <span>Trái / ống</span>
                              <input
                                type="number"
                                min="1"
                                step="1"
                                value={item.piecesPerTube}
                                onChange={(event) =>
                                  updateShuttle(item.key, {
                                    piecesPerTube: integer(event.target.value),
                                  })
                                }
                              />
                            </label>
                          </>
                        )}
                        <label>
                          <span>Giá / ống</span>
                          <input
                            type="number"
                            min="0"
                            step="1000"
                            value={item.unitPrice}
                            onChange={(event) =>
                              updateShuttle(item.key, {
                                unitPrice: integer(event.target.value),
                              })
                            }
                          />
                        </label>
                        <div className="finance-shuttle-total">
                          {item.mode === 'PIECE' && (
                            <small>
                              {effectiveUsedPieces(item)}/{item.piecesPerTube} × {money(item.unitPrice)}
                            </small>
                          )}
                          <strong>{money(shuttleItemCost(item))}</strong>
                        </div>
                        <button
                          className="danger-action-button"
                          type="button"
                          onClick={() =>
                            setShuttles((current) =>
                              current.filter((candidate) => candidate.key !== item.key),
                            )
                          }
                        >
                          Xóa
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                </fieldset>
              </FinanceSection>

            <FinanceSection title="Tổng kết tài chính">
            <div className="finance-summary">
              <div>
                <span>Tổng thu dự kiến</span>
                <strong>{money(totals.participantRevenue)}</strong>
              </div>
              <div>
                <span>Tiền sân</span>
                <strong>-{money(totals.courtCost)}</strong>
              </div>
              <div>
                <span>Tiền cầu</span>
                <strong>-{money(totals.shuttleCost)}</strong>
              </div>
              <div className={totals.netAmount < 0 ? 'finance-loss' : 'finance-net'}>
                <span>{totals.netAmount < 0 ? 'Lỗ tạm tính' : 'Còn lại / lãi'}</span>
                <strong>{money(totals.netAmount)}</strong>
              </div>
            </div>
            </FinanceSection>

            <FinanceSection title="Phân tích chi phí cầu">
            <div className="finance-analytics">
              <div>
                <span>Trận đã hoàn tất</span>
                <strong>{completedMatchCount}</strong>
              </div>
              <div>
                <span>Chi phí cầu / trận</span>
                <strong>
                  {shuttleAnalytics.perCompletedMatch === null
                    ? 'Chưa có trận hoàn tất'
                    : money(shuttleAnalytics.perCompletedMatch)}
                </strong>
              </div>
              <div>
                <span>Người chơi trong phiên</span>
                <strong>{participants.length}</strong>
              </div>
              <div>
                <span>Chi phí cầu / người</span>
                <strong>
                  {shuttleAnalytics.perParticipant === null
                    ? 'Chưa có người chơi'
                    : money(shuttleAnalytics.perParticipant)}
                </strong>
              </div>
            </div>
            </FinanceSection>

            <div className="finance-actions">
              <p>
                {notice || 'Số tiền được lưu theo từng phiên chơi.'}
              </p>
              <button
                className="secondary-action-button"
                type="button"
                onClick={exportSettlement}
              >
                Xuất CSV đối soát
              </button>
              {settlementSupported && (
                <button
                  className="secondary-action-button"
                  type="button"
                  disabled={
                    writeBlocked ||
                    inventoryInvalid ||
                    paymentInvalid ||
                    feesNeedReview ||
                    paymentTotals.outstandingAmount !== 0
                  }
                  onClick={() => void runFinanceAction('close')}
                >
                  {operation === 'close' ? 'Đang chốt…' : 'Chốt sổ'}
                </button>
              )}
              <button
                className="primary-action-button"
                type="button"
                disabled={writeBlocked || inventoryInvalid || paymentInvalid}
                onClick={() => void runFinanceAction('save')}
              >
                {operation === 'save' ? 'Đang lưu…' : 'Lưu tài chính'}
              </button>
            </div>

            {paymentInvalid && !closed && (
              <p className="action-feedback" role="status">Có người chơi đã thu nhiều hơn mức phải thu. Kiểm tra lại tiền đã thu hoặc mức phí trước khi lưu.</p>
            )}
            {feesNeedReview && !closed && (
              <p className="action-feedback" role="status">Còn {unassignedFees.length} người chưa chọn mức phí. Chọn giá nam/nữ hoặc miễn phí ở mục Nam / Nữ trước khi chốt sổ.</p>
            )}
            {inventoryInvalid && !closed && (
              <p className="action-feedback" role="status">
                Tồn cuối không được lớn hơn tồn đầu.
              </p>
            )}

            {settlementSupported &&
              paymentTotals.outstandingAmount > 0 &&
              !closed && (
              <p className="action-feedback" role="status">
                Cần thu đủ {money(paymentTotals.outstandingAmount)} trước khi chốt sổ.
              </p>
            )}

            {actionError != null && (
              <p className="action-feedback" role="alert">
                {actionError instanceof HttpError
                  ? actionError.message
                  : 'Không thể cập nhật tài chính buổi chơi.'}
              </p>
            )}
          </>
        )}
        </div>
      </section>
    </div>
  )
}
