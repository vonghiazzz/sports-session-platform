export type CsvValue = string | number | boolean | null

const FORMULA_LIKE_STRING = /^[\t\r\n ]*[=+\-@]/

export function csvCell(value: CsvValue): string {
  const raw =
    typeof value === 'string' && FORMULA_LIKE_STRING.test(value)
      ? "'" + value
      : value === null
        ? ''
        : String(value)

  return /[",\n\r]/.test(raw) ? '"' + raw.replaceAll('"', '""') + '"' : raw
}

export function csvRow(...values: readonly CsvValue[]): string {
  return values.map(csvCell).join(',')
}
