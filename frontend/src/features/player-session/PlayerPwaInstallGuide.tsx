import { getPlayerPwaEnvironment } from '../../lib/playerPwaEnvironment'

export function PlayerPwaInstallGuide() {
  const environment = getPlayerPwaEnvironment()

  if (!environment.isIos || environment.isStandalone) return null

  return (
    <section className="player-pwa-guide" aria-labelledby="player-pwa-guide-title">
      <p className="eyebrow">iPhone — cài Player View</p>
      <h2 id="player-pwa-guide-title">Giữ Player View và nhận thông báo</h2>
      <ol>
        <li>Mở Player View bằng QR của host.</li>
        <li>
          Nhấn nút Chia sẻ trong {environment.isChromeIos ? 'Chrome' : 'Safari'}.
        </li>
        <li>Chọn Thêm vào màn hình chính.</li>
        <li>Mở ứng dụng “Người chơi” vừa được thêm.</li>
        <li>Nhấn Bật thông báo tới lượt.</li>
        <li>Chọn Cho phép.</li>
      </ol>
      <p>
        Nếu iPhone không khôi phục được dữ liệu của web app sau khi cài, mở lại
        QR của host một lần để xác minh lại người chơi.
      </p>
    </section>
  )
}
