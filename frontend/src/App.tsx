import { lazy, Suspense, useState } from 'react'
import { Link, Navigate, Route, Routes, useParams } from 'react-router-dom'
import { newDraftId } from './features/session-setup/draftWorkspace'
import { SessionDraftList } from './features/session-setup/SessionDraftList'
import './App.css'
import './features/host-controls.css'
import { SessionDiscoveryList } from './features/session-discovery/SessionDiscoveryList'

const LiveSessionPage = lazy(() =>
  import('./features/live-session/LiveSessionPage').then((module) => ({
    default: module.LiveSessionPage,
  })),
)
const HostCheckInPage = lazy(() =>
  import('./features/check-in/HostCheckInPage').then((module) => ({
    default: module.HostCheckInPage,
  })),
)
const PlayerDetailPage = lazy(() =>
  import('./features/player-management/PlayerDetailPage').then((module) => ({
    default: module.PlayerDetailPage,
  })),
)
const PlayerListPage = lazy(() =>
  import('./features/player-management/PlayerListPage').then((module) => ({
    default: module.PlayerListPage,
  })),
)
const PlayerSessionAccessPage = lazy(() =>
  import('./features/player-session/PlayerSessionAccessPage').then((module) => ({
    default: module.PlayerSessionAccessPage,
  })),
)
const PlayerPwaLaunchPage = lazy(() =>
  import('./features/player-session/PlayerPwaLaunchPage').then((module) => ({
    default: module.PlayerPwaLaunchPage,
  })),
)
const PlayerSessionPage = lazy(() =>
  import('./features/player-session/PlayerSessionPage').then((module) => ({
    default: module.PlayerSessionPage,
  })),
)
const SessionSetupPage = lazy(() =>
  import('./features/session-setup/SessionSetupPage').then((module) => ({
    default: module.SessionSetupPage,
  })),
)

export function HomePage() {
  return (
    <main className="route-message home-page">
      <header>
        <p className="eyebrow">Nền tảng Phiên thể thao</p>
        <h1>Vận hành phiên chơi</h1>
        <p>Tạo phiên mới hoặc mở lại một phiên đã có.</p>
        <div className="home-actions">
          <Link className="home-primary-link" to="/sessions/new">
            Tạo phiên mới
          </Link>
          <Link to="/players">Quản lý người chơi</Link>
        </div>
      </header>

      <SessionDraftList />
      <SessionDiscoveryList />
    </main>
  )
}

function RouteLoadingFallback() {
  return (
    <main className="route-message" aria-live="polite" aria-busy="true">
      <p className="eyebrow">Nền tảng Phiên thể thao</p>
      <p>Đang tải giao diện…</p>
    </main>
  )
}

function NotFoundPage() {
  return (
    <main className="route-message">
      <p className="eyebrow">Nền tảng Phiên thể thao</p>
      <h1>Không tìm thấy trang</h1>
      <p>Trang bạn yêu cầu không tồn tại.</p>
      <Link to="/">Về trang chủ</Link>
    </main>
  )
}

function NewDraftRoute() {
  const [id] = useState(newDraftId)
  return <Navigate replace to={'/sessions/drafts/' + id} />
}
function DraftRoute() {
  const { draftId = '' } = useParams()
  return <SessionSetupPage key={draftId} />
}

function App() {
  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/sessions/new" element={<NewDraftRoute />} />
        <Route path="/sessions/drafts/:draftId" element={<DraftRoute />} />
        <Route path="/player-session/:token" element={<PlayerSessionAccessPage />} />
        <Route path="/player-app" element={<PlayerPwaLaunchPage />} />
        <Route
          path="/sessions/:sessionId/player/:sessionParticipantId"
          element={<PlayerSessionPage />}
        />
        <Route path="/sessions/:sessionId/check-in" element={<HostCheckInPage />} />
        <Route path="/sessions/:sessionId" element={<LiveSessionPage />} />
        <Route path="/players" element={<PlayerListPage />} />
        <Route path="/players/:playerId" element={<PlayerDetailPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  )
}

export default App
