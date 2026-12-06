import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import CommandPalette from '../src/components/CommandPalette.jsx'

function setup(props = {}) {
  const onClose = vi.fn()
  const onAction = vi.fn()
  render(<CommandPalette open onClose={onClose} onAction={onAction} {...props} />)
  return {
    onClose,
    onAction,
    dialog: screen.getByRole('dialog'),
    input: screen.getByLabelText('Filter commands'),
  }
}

describe('CommandPalette (⌘K)', () => {
  it('показывает все команды и закрывается по Esc', () => {
    const { onClose, dialog } = setup()
    expect(screen.getAllByRole('option')).toHaveLength(4)
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('фильтрует список по подстроке', () => {
    const { input } = setup()
    fireEvent.change(input, { target: { value: 'pur' } })
    const opts = screen.getAllByRole('option')
    expect(opts).toHaveLength(1)
    expect(opts[0].textContent).toContain('Purge Cache')
  })

  it('Enter выполняет команду под курсором и закрывает палитру', () => {
    const { onAction, onClose, dialog } = setup()
    fireEvent.keyDown(dialog, { key: 'Enter' })
    expect(onAction).toHaveBeenCalledWith({ id: 'restart', label: 'Restart Worker' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('стрелка вниз переносит курсор, Enter выполняет выбранную', () => {
    const { onAction, dialog } = setup()
    fireEvent.keyDown(dialog, { key: 'ArrowDown' })
    const selected = screen.getAllByRole('option').filter((o) => o.getAttribute('aria-selected') === 'true')
    expect(selected).toHaveLength(1)
    expect(selected[0].textContent).toContain('Purge Cache')
    fireEvent.keyDown(dialog, { key: 'Enter' })
    expect(onAction).toHaveBeenCalledWith({ id: 'purge', label: 'Purge Cache' })
  })

  it('Enter при пустой выдаче ничего не выполняет', () => {
    const { onAction, input, dialog } = setup()
    fireEvent.change(input, { target: { value: 'zzz-no-such' } })
    expect(screen.getByText('no commands')).toBeTruthy()
    fireEvent.keyDown(dialog, { key: 'Enter' })
    expect(onAction).not.toHaveBeenCalled()
  })
})