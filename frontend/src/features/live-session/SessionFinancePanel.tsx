import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import type { SaveSessionFinanceRequest } from '../../api/contracts'
import { HttpError } from '../../api/http'
import {
  getSessionFinance,
  saveSessionFinance,
} from '../../api/sessionFinanceApi'

type ShuttlePricingMode = 'TUBE' | 'PIECE'

interface ShuttleDraft {
  readonly key: string
  readonly name: string
  readonly mode: ShuttlePricingMode
  readonly quantity: number
  readonly unitPrice: number
  readonly usedPieces: number
  readonly piecesPerTube: number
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

function shuttleItemCost(item: ShuttleDraft): number {
  if (item.mode === 'PIECE') {
    if (item.piecesPerTube <= 0) return 0
    return Math.round(item.usedPieces * item.unitPrice / item.piecesPerTube)
  }
  return item.quantity * item.unitPrice
}

export function SessionFinancePanel({
  sessionId,
  onClose,
}: {
  readonly sessionId: string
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
  const [initialized, setInitialized] = useState(false)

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
      })),
    )
    setInitialized(true)
  }, [financeQuery.data, initialized])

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

  const mutation = useMutation({
    mutationFn: (request: SaveSessionFinanceRequest) =>
      saveSessionFinance(sessionId, request),
    onSuccess: (finance) => {
      queryClient.setQueryData(queryKey, finance)
    },
  })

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

  const save = () => {
    const request: SaveSessionFinanceRequest = {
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
          usedPieces: item.mode === 'PIECE' ? item.usedPieces : null,
          piecesPerTube: item.mode === 'PIECE' ? item.piecesPerTube : null,
        })),
    }
    mutation.mutate(request)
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

        {financeQuery.isPending ? (
          <p>Đang tải dữ liệu tài chính…</p>
        ) : financeQuery.isError ? (
          <p className="action-feedback" role="alert">
            Không thể tải dữ liệu tài chính.
          </p>
        ) : (
          <>
            <section className="finance-section">
              <div className="section-title">
                <div>
                  <p className="eyebrow">Tiền người chơi</p>
                  <h3>Nam / Nữ</h3>
                </div>
              </div>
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
                    onChange={(event) => setMaleFee(integer(event.target.value))}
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
                    onChange={(event) => setFemaleFee(integer(event.target.value))}
                  />
                </label>
                <div className="finance-formula">
                  Nữ: <strong>{money(totals.femaleRevenue)}</strong>
                </div>
              </div>
            </section>

            <section className="finance-section">
              <p className="eyebrow">Chi phí sân</p>
              <h3>Tiền giờ của các sân</h3>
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
            </section>

            <section className="finance-section">
              <div className="finance-shuttle-heading">
                <div>
                  <p className="eyebrow">Chi phí cầu</p>
                  <h3>Từng loại cầu sử dụng</h3>
                </div>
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
                      },
                    ])
                  }
                >
                  + Thêm loại cầu
                </button>
              </div>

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
                          <label>
                            <span>Trái / ống</span>
                            <input
                              type="number"
                              min="1"
                              step="1"
                              value={item.piecesPerTube}
                              onChange={(event) =>
                                updateShuttle(item.key, {
                                  piecesPerTube: Math.max(
                                    1,
                                    integer(event.target.value),
                                  ),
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
                            {item.usedPieces}/{item.piecesPerTube} × {money(item.unitPrice)}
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
            </section>

            <section className="finance-summary" aria-label="Tổng kết tài chính">
              <div>
                <span>Tổng thu</span>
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

            <div className="finance-actions">
              <p>
                {mutation.isSuccess
                  ? 'Đã lưu tài chính buổi chơi.'
                  : 'Số tiền được lưu theo từng session.'}
              </p>
              <button
                className="primary-action-button"
                type="button"
                disabled={mutation.isPending}
                onClick={save}
              >
                {mutation.isPending ? 'Đang lưu…' : 'Lưu tài chính'}
              </button>
            </div>

            {mutation.isError && (
              <p className="action-feedback" role="alert">
                {mutation.error instanceof HttpError
                  ? mutation.error.message
                  : 'Không thể lưu tài chính buổi chơi.'}
              </p>
            )}
          </>
        )}
      </section>
    </div>
  )
}
