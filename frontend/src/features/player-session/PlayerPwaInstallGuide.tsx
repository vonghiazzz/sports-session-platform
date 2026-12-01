import { getPlayerPwaEnvironment } from '../../lib/playerPwaEnvironment'

export function PlayerPwaInstallGuide() {
  const environment = getPlayerPwaEnvironment()

  if (!environment.isIos || environment.isStandalone) return null

  return (
    <section className="player-pwa-guide" aria-labelledby="player-pwa-guide-title">
      <p className="eyebrow">iPhone — cài Player View</p>
      <h2 id="player-pwa-guide-title">Giữ Player View và nhận thông báo</h2>
      <ol>
        <li>Mở Player View.</li>
        <li>
          Nhấn nút Chia sẻ trong {environment.isChromeIos ? 'Chrome' : 'Safari'}.
        </li>
        <li>Chọn Thêm vào màn hình chính.</li>
        <li>Mở ứng dụng “Người chơi” vừa được thêm.</li>
        <li>Nhấn Bật thông báo tới lượt.</li>
        <li>Chọn Cho phép.</li>
      </ol>
      <p>
        Nếu iPhone không khôi phục dữ liệu web app, quét lại QR cá nhân một lần
        để xác minh lại Player View.
      </p>
    </section>
  )
}
