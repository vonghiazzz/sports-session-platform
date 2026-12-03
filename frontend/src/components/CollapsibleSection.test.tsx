import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { CollapsibleSection } from './CollapsibleSection'

it('collapses to heading, keeps mounted input state and uses independent accessible controls', async () => {
  const user = userEvent.setup()
  render(<>
    <CollapsibleSection label="Thông tin" heading={<h2>Thông tin</h2>}>
      <label>Tên<input defaultValue="" /></label>
    </CollapsibleSection>
    <CollapsibleSection label="Người chơi" heading={<h2>Người chơi</h2>}>
      <p>Danh sách người chơi</p>
    </CollapsibleSection>
  </>)
  await user.type(screen.getByLabelText('Tên'), 'Phiên thử')
  await user.click(screen.getByRole('button', { name: 'Thu gọn Thông tin' }))
  expect(screen.getByRole('heading', { name: 'Thông tin' })).toBeVisible()
  expect(screen.getByLabelText('Tên')).not.toBeVisible()
  expect(screen.getByText('Danh sách người chơi')).toBeVisible()
  const toggle = screen.getByRole('button', { name: 'Mở rộng Thông tin' })
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await user.click(toggle)
  expect(screen.getByLabelText('Tên')).toBeVisible()
  expect(screen.getByLabelText('Tên')).toHaveValue('Phiên thử')
})
