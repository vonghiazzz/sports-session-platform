import { getPlayerPwaEnvironment } from '../../lib/playerPwaEnvironment'

export function PlayerPwaInstallGuide() {
  const environment = getPlayerPwaEnvironment()

  if (!environment.isIos || environment.isStandalone) return null

  return (
    <section className="player-pwa-guide" aria-labelledby="player-pwa-guide-title">
      <p className="eyebrow">iPhone — cài màn hình Người chơi</p>
      <h2 id="player-pwa-guide-title">Giữ màn hình Người chơi và nhận thông báo</h2>
      <ol>
        <li>Mở màn hình Người chơi bằng QR của người quản lý.</li>
        <li>
          Nhấn nút Chia sẻ trong {environment.isChromeIos ? 'Chrome' : 'Safari'}.
        </li>
        <li>Chọn Thêm vào màn hình chính.</li>
        <li>Mở ứng dụng “Người chơi” vừa được thêm.</li>
        <li>Nhấn Bật thông báo tới lượt.</li>
        <li>Chọn Cho phép.</li>
      </ol>
      <p>
        Nếu iPhone không khôi phục được dữ liệu của ứng dụng sau khi cài, mở lại
        QR của người quản lý một lần để xác minh lại người chơi.
      </p>
    </section>
  )
}
