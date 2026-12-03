import { CollapsibleSection } from '../../components/CollapsibleSection'
import { getPlayerPwaEnvironment } from '../../lib/playerPwaEnvironment'

export function PlayerPwaInstallGuide() {
  const environment = getPlayerPwaEnvironment()

  if (!environment.isIos || environment.isStandalone) return null

  return (
    <CollapsibleSection className="player-pwa-guide" labelledBy="player-pwa-guide-title" label="Hướng dẫn cài trang người chơi"
        heading={<><p className="eyebrow">iPhone — cài trang người chơi</p>
      <h2 id="player-pwa-guide-title">Giữ trang người chơi và nhận thông báo</h2></>}>

      <ol>
        <li>Mở trang người chơi bằng QR của người tổ chức.</li>
        <li>
          Nhấn nút Chia sẻ trong {environment.isChromeIos ? 'Chrome' : 'Safari'}.
        </li>
        <li>Chọn Thêm vào màn hình chính.</li>
        <li>Mở ứng dụng “Người chơi” vừa được thêm.</li>
        <li>Nhấn Bật thông báo tới lượt.</li>
        <li>Chọn Cho phép.</li>
      </ol>
      <p>
        Nếu iPhone không khôi phục được dữ liệu của ứng dụng web sau khi cài, mở lại
        QR của người tổ chức một lần để xác minh lại người chơi.
      </p>
    </CollapsibleSection>
  )
}
