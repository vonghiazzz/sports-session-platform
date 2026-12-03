import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CollapsibleSection } from '../../components/CollapsibleSection'
import type {
  SaveSessionFinanceRequest,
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
  const [initialized, setInitialized] = useState(false)
  const [showPresetCatalog, setShowPresetCatalog] = useState(false)
  const [presetName, setPresetName] = useState('')
  const [presetTubePrice, setPresetTubePrice] = useState(0)
  const [presetPiecesPerTube, setPresetPiecesPerTube] = useState(12)

  useEffect(() => {
    const finance = financeQuery.data
    if (finance === undefined || initialized) return

    setMaleCount(finance.maleCount)
    setMaleFee(finance.maleFeePerPerson)
    setFemaleCount(finance.femaleCount)
    setFemaleFee(finance.femaleFeePerPerson)
    setCourtCount(finance.courtCount)
    setCourtHours(finance.courtHours)
    setCourtHourlyRate(finance.courtHourlyRate)
    setShuttles(
      finance.shuttleItems.map((item) => ({
        key: item.id,
        name: item.name,
        mode:
          typeof item.usedPieces === 'number' &&
          typeof item.piecesPerTube === 'number'
            ? 'PIECE'
            : 'TUBE',
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        usedPieces: item.usedPieces ?? 0,
        piecesPerTube: item.piecesPerTube ?? 12,
        inventoryTracked:
          typeof item.openingPieces === 'number' &&
          typeof item.closingPieces === 'number',
        openingPieces: item.openingPieces ?? 0,
        closingPieces: item.closingPieces ?? 0,
      })),
    )

    const savedPayments = new Map(
      (finance.participantPayments ?? []).map((payment) => [
        payment.sessionParticipantId,
        payment,
      ]),
    )
    setPayments(
      [...participants]
        .sort((left, right) => left.participantCode - right.participantCode)
        .map((participant) => {
          const saved = savedPayments.get(participant.sessionParticipantId)
          return {
            sessionParticipantId: participant.sessionParticipantId,
            participantCode: participant.participantCode,
            displayName: participant.displayName,
            amountOwed: saved?.amountOwed ?? 0,
            amountPaid: saved?.amountPaid ?? 0,
          }
        }),
    )
    setInitialized(true)
  }, [financeQuery.data, initialized, participants])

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

  const buildRequest = (
    paymentDrafts: readonly PaymentDraft[] = payments,
  ): SaveSessionFinanceRequest => ({
    maleCount,
    maleFeePerPerson: maleFee,
    femaleCount,
    femaleFeePerPerson: femaleFee,
    courtCount,
    courtHours,
    courtHourlyRate,
    shuttleItems: shuttles
      .filter((item) => item.name.trim().length > 0)
      .map((item) => ({
        name: item.name.trim(),
        quantity: item.mode === 'TUBE' ? item.quantity : 0,
        unitPrice: item.unitPrice,
        usedPieces:
          item.mode === 'PIECE' ? effectiveUsedPieces(item) : null,
        piecesPerTube: item.mode === 'PIECE' ? item.piecesPerTube : null,
        ...(inventorySupported
          ? {
              openingPieces:
                item.mode === 'PIECE' && item.inventoryTracked
                  ? item.openingPieces
                  : null,
              closingPieces:
                item.mode === 'PIECE' && item.inventoryTracked
                  ? item.closingPieces
                  : null,
            }
          : {}),
      })),
    ...(settlementSupported
      ? {
          participantPayments: paymentDrafts.map((item) => ({
            sessionParticipantId: item.sessionParticipantId,
            amountOwed: item.amountOwed,
            amountPaid: item.amountPaid,
          })),
        }
      : {}),
  })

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

  const mutation = useMutation({
    mutationFn: (request: SaveSessionFinanceRequest) =>
      saveSessionFinance(sessionId, request),
    onSuccess: (finance) => {
      queryClient.setQueryData(queryKey, finance)
    },
  })

  const collectFullPaymentMutation = useMutation({
    mutationFn: (sessionParticipantId: string) => {
      const nextPayments = payments.map((payment) =>
        payment.sessionParticipantId === sessionParticipantId
          ? { ...payment, amountPaid: payment.amountOwed }
          : payment,
      )
      return saveSessionFinance(sessionId, buildRequest(nextPayments))
    },
    onSuccess: (finance) => {
      const savedPayments = new Map(
        (finance.participantPayments ?? []).map((payment) => [
          payment.sessionParticipantId,
          payment,
        ]),
      )
      setPayments((current) =>
        current.map((payment) => {
          const saved = savedPayments.get(payment.sessionParticipantId)
          return saved === undefined
            ? payment
            : {
                ...payment,
                amountOwed: saved.amountOwed,
                amountPaid: saved.amountPaid,
              }
        }),
      )
      queryClient.setQueryData(queryKey, finance)
    },
  })

  const closeMutation = useMutation({
    mutationFn: async (request: SaveSessionFinanceRequest) => {
      await saveSessionFinance(sessionId, request)
      return closeSessionFinance(sessionId)
    },
    onSuccess: (finance) => {
      queryClient.setQueryData(queryKey, finance)
    },
  })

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

  const closed = financeQuery.data?.closed ?? false
  const busy =
    mutation.isPending ||
    collectFullPaymentMutation.isPending ||
    closeMutation.isPending
  const actionError =
    collectFullPaymentMutation.error ??
    mutation.error ??
    closeMutation.error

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
            onClick={onClose}
          >
            Đóng
          </button>
        </header>

        <div className="session-finance-body">
        {financeQuery.isPending ? (
          <p>Đang tải dữ liệu tài chính…</p>
        ) : financeQuery.isError ? (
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
                            collectFullPaymentMutation.isPending ||
                            paymentInvalid
                          }
                          onClick={() =>
                            collectFullPaymentMutation.mutate(
                              payment.sessionParticipantId,
                            )
                          }
                        >
                          {payment.amountOwed === 0
                            ? (feeGroups[payment.sessionParticipantId] === undefined && (maleFee > 0 || femaleFee > 0) ? 'Chưa chọn mức phí' : 'Không cần thu')
                            : payment.amountPaid === payment.amountOwed
                              ? '✓ Đã thu đủ'
                              : collectFullPaymentMutation.isPending &&
                                  collectFullPaymentMutation.variables ===
                                    payment.sessionParticipantId
                                ? 'Đang lưu…'
                                : 'Thu đủ'}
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
            <section className="finance-summary" aria-label="Tổng kết tài chính">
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
            </section>
            </FinanceSection>

            <FinanceSection title="Phân tích chi phí cầu">
            <section
              className="finance-analytics"
              aria-label="Phân tích chi phí cầu"
            >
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
            </section>
            </FinanceSection>

            <div className="finance-actions">
              <p>
                {closeMutation.isSuccess
                  ? 'Đã chốt sổ tài chính.'
                  : mutation.isSuccess
                    ? 'Đã lưu tài chính buổi chơi.'
                    : 'Số tiền được lưu theo từng phiên chơi.'}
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
                    closed ||
                    busy ||
                    inventoryInvalid ||
                    paymentInvalid ||
                    feesNeedReview ||
                    paymentTotals.outstandingAmount !== 0
                  }
                  onClick={() => closeMutation.mutate(buildRequest())}
                >
                  {closeMutation.isPending ? 'Đang chốt…' : 'Chốt sổ'}
                </button>
              )}
              <button
                className="primary-action-button"
                type="button"
                disabled={closed || busy || inventoryInvalid || paymentInvalid}
                onClick={() => mutation.mutate(buildRequest())}
              >
                {mutation.isPending ? 'Đang lưu…' : 'Lưu tài chính'}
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

            {actionError && (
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
