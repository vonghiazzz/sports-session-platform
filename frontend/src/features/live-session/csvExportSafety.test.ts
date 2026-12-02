import { expect, it } from 'vitest'
import { csvCell, csvRow } from './csvExportSafety'

it('neutralizes spreadsheet formula-like strings while preserving numeric negatives', () => {
  expect(csvCell('=1+1')).toBe("'=1+1")
  expect(csvCell('+SUM')).toBe("'+SUM")
  expect(csvCell('-30000')).toBe("'-30000")
  expect(csvCell('@cmd')).toBe("'@cmd")
  expect(csvCell('  =1+1')).toBe("'  =1+1")
  expect(csvCell(-30000)).toBe('-30000')
  expect(csvCell(0)).toBe('0')
})

it('keeps ordinary CSV quoting after formula neutralization', () => {
  expect(csvRow('safe,text', '=SUM(1,2)')).toBe('"safe,text","\'=SUM(1,2)"')
  expect(csvCell('safe "quoted" value')).toBe('"safe ""quoted"" value"')
})
