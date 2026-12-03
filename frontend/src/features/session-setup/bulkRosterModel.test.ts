import { describe, expect, it } from 'vitest'
import { bulkRowError, duplicateBulkDecision, parseBulkRoster } from './bulkRosterModel'

describe('bulk roster parser', () => {
  it('parses numbered, multiline, blank rows and common skill shorthand without losing multiword names', () => {
    const rows = parseBulkRoster('1 Test Một Y\r\n2. Test Hai TBY\n3) em c Test Y+\n4 Test Bốn Y-\n5 Test Năm Y++\n6 Test Sáu TB\n\n7 c Test Bảy\n8 Test Tám Mới chơi\n9 Sỹ TBK', [])
    expect(rows.map(row => [row.name, row.skill, row.unknownSkill])).toEqual([
      ['Test Một', 'WEAK', ''], ['Test Hai', 'LOWER_INTERMEDIATE', ''],
      ['em c Test', 'WEAK_PLUS', ''], ['Test Bốn', 'WEAK_MINUS', ''],
      ['Test Năm', '', 'Y++'], ['Test Sáu', 'INTERMEDIATE', ''],
      ['c Test Bảy', '', ''], ['Test Tám', 'NEWBIE', ''],
      ['Sỹ', 'UPPER_INTERMEDIATE', ''],
    ])
    expect(bulkRowError(rows[4])).not.toBeNull()
    expect(bulkRowError(rows[6])).not.toBeNull()
  })
  it('does not collapse distinct Vietnamese names that differ by accents', () => {
    const rows = parseBulkRoster('Hưng TBY\nHùng Y', [])
    expect(rows.map(row => [row.name, row.decision])).toEqual([
      ['Hưng', 'new'], ['Hùng', 'new'],
    ])
    expect(duplicateBulkDecision(rows)).toBe(false)
  })

  it('keeps repeated normalized names unresolved and prevents repeated new decisions', () => {
    const rows = parseBulkRoster('1 Test Á Y\n2 test á TB', [])
    expect(rows.map(row => row.decision)).toEqual(['', ''])
    expect(duplicateBulkDecision(rows.map(row => ({ ...row, decision: 'new' })))).toBe(true)
  })
})
