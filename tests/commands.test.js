import { describe, expect, it } from 'vitest'
import { COMMANDS, filterCommands } from '../src/commands.jsx'

describe('filterCommands', () => {
  it('пустой запрос возвращает весь список', () => {
    expect(filterCommands(COMMANDS, '')).toHaveLength(COMMANDS.length)
    expect(filterCommands(COMMANDS, '   ')).toHaveLength(COMMANDS.length)
  })

  it('фильтрует по подстроке без учёта регистра', () => {
    const got = filterCommands(COMMANDS, 'PURGE')
    expect(got.map((c) => c.id)).toEqual(['purge'])
    expect(filterCommands(COMMANDS, 'log').map((c) => c.id)).toEqual(['stream'])
  })

  it('нет совпадений — пустой список', () => {
    expect(filterCommands(COMMANDS, 'zzz')).toEqual([])
  })

  it('все команды имеют id и label', () => {
    for (const c of COMMANDS) {
      expect(c.id).toBeTruthy()
      expect(c.label).toBeTruthy()
    }
  })
})