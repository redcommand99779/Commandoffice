// Der Rechenkern von Matrix. Formeln werden deutsch geschrieben: =SUMME(A1:A5; 2,5)
// Die englischen Funktionsnamen gehen auch.

export type CellError = { error: string }
export type Value = number | string | boolean | null | CellError

export const isError = (v: unknown): v is CellError => !!v && typeof v === 'object' && 'error' in v

class Fail extends Error {
  code: string
  constructor(code: string) {
    super(code)
    this.code = code
  }
}

export type Format = 'standard' | 'number' | 'currency' | 'percent' | 'date' | 'text'

// ---- Zellbezüge

export function colName(col: number): string {
  let name = ''
  for (let n = col; n >= 0; n = Math.floor(n / 26) - 1) name = String.fromCharCode(65 + (n % 26)) + name
  return name
}

export const colIndex = (name: string) => [...name.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1

export const cellName = (col: number, row: number) => `${colName(col)}${row + 1}`

/** row ist -1, wenn der Bezug eine ganze Spalte meint (A:A) */
export type Ref = { col: number; row: number; absCol: boolean; absRow: boolean }

export type Token =
  | { type: 'num'; value: number; start: number; end: number }
  | { type: 'str'; value: string; start: number; end: number }
  | { type: 'name'; value: string; start: number; end: number }
  | { type: 'op'; value: string; start: number; end: number }
  | { type: 'ref'; sheet: string | null; a: Ref; b: Ref | null; start: number; end: number }

const CELL = String.raw`\$?[A-Za-z]{1,3}\$?\d+`
const COLUMN = String.raw`\$?[A-Za-z]{1,3}`
const SHEET = String.raw`(?:'(?:[^']|'')+'|[A-Za-zÄÖÜäöüß_][A-Za-z0-9ÄÖÜäöüß_.]*)!`
const END = String.raw`(?![A-Za-z0-9ÄÖÜäöüß_(])`

const patterns = [
  ['space', /\s+/y],
  ['str', /"(?:[^"]|"")*"/y],
  ['ref', new RegExp(`(?:${SHEET})?(?:${CELL}(?::${CELL})?|${COLUMN}:${COLUMN})${END}`, 'y')],
  ['num', /(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:[eE][+-]?\d+)?/y],
  ['name', /[A-Za-zÄÖÜäöüß_][A-Za-z0-9ÄÖÜäöüß_.]*/y],
  ['op', /<=|>=|<>|[=<>+\-*/^&%();,:]/y]
] as const

function parseRef(text: string): Ref {
  const [, absCol, col, absRow, row] = text.match(/^(\$?)([A-Za-z]+)(\$?)(\d*)$/)!
  return { col: colIndex(col), row: row ? Number(row) - 1 : -1, absCol: !!absCol, absRow: !!absRow }
}

export function tokenize(source: string): Token[] {
  const tokens: Token[] = []
  let at = 0
  scan: while (at < source.length) {
    for (const [type, pattern] of patterns) {
      pattern.lastIndex = at
      const match = pattern.exec(source)
      if (!match) continue
      const text = match[0]
      const start = at
      const end = (at += text.length)
      if (type === 'str') tokens.push({ type, value: text.slice(1, -1).replace(/""/g, '"'), start, end })
      else if (type === 'num') tokens.push({ type, value: Number(text.replace(',', '.')), start, end })
      else if (type === 'name' || type === 'op') tokens.push({ type, value: text, start, end })
      else if (type === 'ref') {
        const bang = text.lastIndexOf('!')
        const sheet = bang < 0 ? null : text.slice(0, bang).replace(/^'|'$/g, '').replace(/''/g, "'")
        const [a, b] = text.slice(bang + 1).split(':')
        tokens.push({ type, sheet, a: parseRef(a), b: b ? parseRef(b) : null, start, end })
      }
      continue scan
    }
    throw new Fail('#NAME?')
  }
  return tokens
}

const writeRef = (ref: Ref) => `${ref.absCol ? '$' : ''}${colName(ref.col)}${ref.row < 0 ? '' : `${ref.absRow ? '$' : ''}${ref.row + 1}`}`

export const writeSheet = (name: string) => (/^[A-Za-zÄÖÜäöüß_][A-Za-z0-9ÄÖÜäöüß_.]*$/.test(name) ? name : `'${name.replace(/'/g, "''")}'`)

export type RefToken = Extract<Token, { type: 'ref' }>

/** Schreibt die Bezüge einer Formel um. null heißt: Die Zelle gibt es nicht mehr. */
export function mapRefs(raw: string, change: (ref: RefToken) => { sheet: string | null; a: Ref; b: Ref | null } | null): string {
  if (!raw.startsWith('=')) return raw
  let tokens: Token[]
  try {
    tokens = tokenize(raw.slice(1))
  } catch {
    return raw
  }
  const body = raw.slice(1)
  let result = ''
  let done = 0
  for (const token of tokens) {
    if (token.type !== 'ref') continue
    const next = change(token)
    const text = next ? `${next.sheet === null ? '' : `${writeSheet(next.sheet)}!`}${writeRef(next.a)}${next.b ? `:${writeRef(next.b)}` : ''}` : '#BEZUG!'
    result += body.slice(done, token.start) + text
    done = token.end
  }
  return '=' + result + body.slice(done)
}

/** Beim Kopieren und Ausfüllen wandern die Bezüge ohne $ mit */
export function shiftFormula(raw: string, cols: number, rows: number): string {
  const move = (ref: Ref): Ref | null => {
    const col = ref.absCol ? ref.col : ref.col + cols
    const row = ref.row < 0 || ref.absRow ? ref.row : ref.row + rows
    return col < 0 || (ref.row >= 0 && row < 0) ? null : { ...ref, col, row }
  }
  return mapRefs(raw, (token) => {
    const a = move(token.a)
    const b = token.b && move(token.b)
    return a && (!token.b || b) ? { sheet: token.sheet, a, b: b || null } : null
  })
}

// ---- Eingaben ohne Formel

const DAY = 86400000
const EPOCH = Date.UTC(1899, 11, 30)

export const dateSerial = (year: number, month: number, day: number) => (Date.UTC(year, month - 1, day) - EPOCH) / DAY
export const serialDate = (serial: number) => new Date(EPOCH + Math.floor(serial) * DAY)

function germanNumber(text: string): number | null {
  if (/^[+-]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(text)) return Number(text.replace(/\./g, '').replace(',', '.'))
  if (/^[+-]?(\d+([.,]\d*)?|[.,]\d+)([eE][+-]?\d+)?$/.test(text)) return Number(text.replace(',', '.'))
  return null
}

/** Was jemand in eine Zelle getippt hat: Zahl, Prozent, Betrag, Datum, Wahrheitswert oder Text */
export function readInput(raw: string): { value: Value; format?: Format } {
  if (raw === '') return { value: null }
  if (raw.startsWith("'")) return { value: raw.slice(1) }
  const text = raw.trim()
  const upper = text.toUpperCase()
  if (upper === 'WAHR' || upper === 'TRUE') return { value: true }
  if (upper === 'FALSCH' || upper === 'FALSE') return { value: false }
  const number = germanNumber(text)
  if (number !== null) return { value: number }
  const percent = text.endsWith('%') ? germanNumber(text.slice(0, -1).trim()) : null
  if (percent !== null) return { value: percent / 100, format: 'percent' }
  const money = text.endsWith('€') ? germanNumber(text.slice(0, -1).trim()) : null
  if (money !== null) return { value: money, format: 'currency' }
  const date = text.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})$/)
  if (date) {
    const [, d, m, y] = date.map(Number)
    const year = y < 100 ? 2000 + y : y
    const serial = dateSerial(year, m, d)
    if (serialDate(serial).getUTCDate() === d && m >= 1 && m <= 12) return { value: serial, format: 'date' }
  }
  return { value: raw }
}

// ---- Anzeige

const formatters = new Map<string, Intl.NumberFormat>()

function numberText(value: number, min: number, max: number, grouping: boolean) {
  const key = `${min} ${max} ${grouping}`
  let formatter = formatters.get(key)
  if (!formatter) formatters.set(key, (formatter = new Intl.NumberFormat('de-DE', { minimumFractionDigits: min, maximumFractionDigits: max, useGrouping: grouping })))
  return formatter.format(value)
}

export function display(value: Value, format: Format = 'standard', decimals?: number): string {
  if (value === null) return ''
  if (isError(value)) return value.error
  if (typeof value === 'string') return value
  if (typeof value === 'boolean') return value ? 'WAHR' : 'FALSCH'
  if (format === 'date') return value >= 0 && value < 2958466 ? serialDate(value).toLocaleDateString('de-DE', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' }) : '#ZAHL!'
  if (format === 'percent') return `${numberText(value * 100, decimals ?? 0, decimals ?? 0, false)} %`
  if (format === 'currency') return `${numberText(value, decimals ?? 2, decimals ?? 2, true)} €`
  if (format === 'number') return numberText(value, decimals ?? 2, decimals ?? 2, true)
  if (decimals !== undefined) return numberText(value, decimals, decimals, false)
  if (value !== 0 && (Math.abs(value) >= 1e11 || Math.abs(value) < 1e-9)) return value.toExponential(5).replace('.', ',')
  // Höchstens zehn sinnvolle Stellen, damit aus 0,1+0,2 nicht 0,30000000000000004 wird
  return numberText(Number(value.toPrecision(11)), 0, 10, false)
}

// ---- Formeln

type Node =
  | { kind: 'value'; value: Value }
  | { kind: 'ref'; ref: RefToken }
  | { kind: 'call'; name: string; args: Node[] }
  | { kind: 'sign'; node: Node; factor: number }
  | { kind: 'percent'; node: Node }
  | { kind: 'binary'; op: string; left: Node; right: Node }

const levels = [['=', '<>', '<', '>', '<=', '>='], ['&'], ['+', '-'], ['*', '/'], ['^']]

export function parse(source: string): Node {
  const tokens = tokenize(source)
  let at = 0
  const word = () => (tokens[at] as { value: string }).value
  const isOp = (...values: string[]) => tokens[at]?.type === 'op' && values.includes(word())
  const expect = (value: string) => {
    if (!isOp(value)) throw new Fail('#NAME?')
    at++
  }

  function binary(level: number): Node {
    if (level === levels.length) return unary()
    let node = binary(level + 1)
    while (isOp(...levels[level])) {
      const op = word()
      at++
      node = { kind: 'binary', op, left: node, right: binary(level + 1) }
    }
    return node
  }

  function unary(): Node {
    if (isOp('-', '+')) {
      const factor = word() === '-' ? -1 : 1
      at++
      return { kind: 'sign', node: unary(), factor }
    }
    let node = primary()
    while (isOp('%')) {
      at++
      node = { kind: 'percent', node }
    }
    return node
  }

  function primary(): Node {
    const token = tokens[at++]
    if (!token) throw new Fail('#NAME?')
    if (token.type === 'num' || token.type === 'str') return { kind: 'value', value: token.value }
    if (token.type === 'ref') return { kind: 'ref', ref: token }
    if (token.type === 'name') {
      const name = token.value.toUpperCase()
      if (name === 'WAHR' || name === 'TRUE') return { kind: 'value', value: true }
      if (name === 'FALSCH' || name === 'FALSE') return { kind: 'value', value: false }
      expect('(')
      const args: Node[] = []
      while (!isOp(')')) {
        args.push(isOp(';', ',') ? { kind: 'value', value: null } : binary(0))
        if (!isOp(';', ',')) break
        at++
      }
      expect(')')
      return { kind: 'call', name, args }
    }
    if (token.value === '(') {
      const node = binary(0)
      expect(')')
      return node
    }
    throw new Fail('#NAME?')
  }

  const result = binary(0)
  if (at < tokens.length) throw new Fail('#NAME?')
  return result
}

/** Ein Bereich als Zeilen von Werten */
type Area = { rows: Value[][] }
type Argument = Value | Area
const isArea = (a: Argument): a is Area => !!a && typeof a === 'object' && 'rows' in a

export type CalcSheet = { name: string; cells: Record<string, { v: string } | undefined> }

const toNumber = (v: Value): number => {
  if (isError(v)) throw new Fail(v.error)
  if (v === null) return 0
  if (typeof v === 'number') return v
  if (typeof v === 'boolean') return v ? 1 : 0
  const read = readInput(v).value
  if (typeof read === 'number') return read
  throw new Fail('#WERT!')
}
const toText = (v: Value): string => {
  if (isError(v)) throw new Fail(v.error)
  return v === null ? '' : typeof v === 'number' ? display(v) : typeof v === 'boolean' ? (v ? 'WAHR' : 'FALSCH') : v
}
const toBool = (v: Value): boolean => {
  if (typeof v === 'string') {
    const read = readInput(v).value
    if (typeof read === 'boolean') return read
    throw new Fail('#WERT!')
  }
  return toNumber(v) !== 0
}

function compare(a: Value, b: Value): number {
  if (isError(a)) throw new Fail(a.error)
  if (isError(b)) throw new Fail(b.error)
  const x = a ?? (typeof b === 'string' ? '' : 0)
  const y = b ?? (typeof a === 'string' ? '' : 0)
  if (typeof x === 'string' && typeof y === 'string') return x.localeCompare(y, 'de', { sensitivity: 'accent' })
  if (typeof x === 'string') return 1
  if (typeof y === 'string') return -1
  return Number(x) - Number(y)
}

/** Kriterium wie ">5", "<>Nein" oder ein fester Wert */
function matches(criterion: Value): (v: Value) => boolean {
  const parts = typeof criterion === 'string' ? criterion.match(/^(<=|>=|<>|=|<|>)(.*)$/) : null
  const op = parts?.[1] ?? '='
  const wanted = parts ? readInput(parts[2]).value : typeof criterion === 'string' ? readInput(criterion).value : criterion
  return (v) => {
    if (isError(v)) return false
    if (wanted === null) return op === '<>' ? v !== null && v !== '' : v === null || v === ''
    const sameKind = v !== null && typeof v === typeof wanted
    if (!sameKind) return op === '<>'
    const c = compare(v, wanted)
    return op === '=' ? c === 0 : op === '<>' ? c !== 0 : op === '<' ? c < 0 : op === '>' ? c > 0 : op === '<=' ? c <= 0 : c >= 0
  }
}

/** Zahlen aus den Argumenten: In Bereichen zählen nur Zahlen, direkt angegebene Werte werden umgerechnet */
function numbers(args: Argument[]): number[] {
  const result: number[] = []
  for (const arg of args) {
    if (!isArea(arg)) {
      if (arg !== null) result.push(toNumber(arg))
      continue
    }
    for (const row of arg.rows)
      for (const v of row) {
        if (isError(v)) throw new Fail(v.error)
        if (typeof v === 'number') result.push(v)
      }
  }
  return result
}

const flat = (arg: Argument): Value[] => (isArea(arg) ? arg.rows.flat() : [arg])
const one = (arg: Argument | undefined): Value => (arg === undefined ? null : isArea(arg) ? (arg.rows.length === 1 && arg.rows[0].length === 1 ? arg.rows[0][0] : fail('#WERT!')) : arg)
const area = (arg: Argument | undefined): Value[][] => (arg !== undefined && isArea(arg) ? arg.rows : [[one(arg)]])
function fail(code: string): never {
  throw new Fail(code)
}

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)
const round = (value: number, digits: number, how: (n: number) => number) => {
  const factor = 10 ** digits
  return (Math.sign(value) * how(Number((Math.abs(value) * factor).toPrecision(14)))) / factor
}

type Fn = (args: Argument[]) => Argument

const n = (args: Argument[], i: number, fallback?: number) => (args[i] === undefined && fallback !== undefined ? fallback : toNumber(one(args[i])))
const t = (args: Argument[], i: number) => toText(one(args[i]))

export const functions: Record<string, { group: string; hint: string; run: Fn }> = {
  SUMME: { group: 'Mathematik', hint: 'SUMME(Bereich)', run: (a) => sum(numbers(a)) },
  PRODUKT: { group: 'Mathematik', hint: 'PRODUKT(Bereich)', run: (a) => numbers(a).reduce((x, y) => x * y, 1) },
  RUNDEN: { group: 'Mathematik', hint: 'RUNDEN(Zahl; Stellen)', run: (a) => round(n(a, 0), n(a, 1, 0), Math.round) },
  AUFRUNDEN: { group: 'Mathematik', hint: 'AUFRUNDEN(Zahl; Stellen)', run: (a) => round(n(a, 0), n(a, 1, 0), Math.ceil) },
  ABRUNDEN: { group: 'Mathematik', hint: 'ABRUNDEN(Zahl; Stellen)', run: (a) => round(n(a, 0), n(a, 1, 0), Math.floor) },
  GANZZAHL: { group: 'Mathematik', hint: 'GANZZAHL(Zahl)', run: (a) => Math.floor(n(a, 0)) },
  ABS: { group: 'Mathematik', hint: 'ABS(Zahl)', run: (a) => Math.abs(n(a, 0)) },
  WURZEL: { group: 'Mathematik', hint: 'WURZEL(Zahl)', run: (a) => (n(a, 0) < 0 ? fail('#ZAHL!') : Math.sqrt(n(a, 0))) },
  POTENZ: { group: 'Mathematik', hint: 'POTENZ(Zahl; Hoch)', run: (a) => n(a, 0) ** n(a, 1) },
  REST: { group: 'Mathematik', hint: 'REST(Zahl; Teiler)', run: (a) => (n(a, 1) === 0 ? fail('#DIV/0!') : n(a, 0) - n(a, 1) * Math.floor(n(a, 0) / n(a, 1))) },
  PI: { group: 'Mathematik', hint: 'PI()', run: () => Math.PI },
  ZUFALLSZAHL: { group: 'Mathematik', hint: 'ZUFALLSZAHL()', run: () => Math.random() },
  ZUFALLSBEREICH: { group: 'Mathematik', hint: 'ZUFALLSBEREICH(Von; Bis)', run: (a) => Math.floor(Math.random() * (n(a, 1) - n(a, 0) + 1)) + n(a, 0) },
  SUMMEWENN: {
    group: 'Mathematik',
    hint: 'SUMMEWENN(Bereich; Kriterium; Summenbereich)',
    run: (a) => {
      const test = matches(one(a[1]))
      const values = flat(a[2] ?? a[0])
      return sum(flat(a[0]).map((v, i) => (test(v) && typeof values[i] === 'number' ? (values[i] as number) : 0)))
    }
  },

  MITTELWERT: { group: 'Statistik', hint: 'MITTELWERT(Bereich)', run: (a) => (numbers(a).length ? sum(numbers(a)) / numbers(a).length : fail('#DIV/0!')) },
  MEDIAN: {
    group: 'Statistik',
    hint: 'MEDIAN(Bereich)',
    run: (a) => {
      const list = numbers(a).sort((x, y) => x - y)
      if (!list.length) fail('#ZAHL!')
      const half = list.length >> 1
      return list.length % 2 ? list[half] : (list[half - 1] + list[half]) / 2
    }
  },
  MIN: { group: 'Statistik', hint: 'MIN(Bereich)', run: (a) => numbers(a).reduce((x, y) => Math.min(x, y), Infinity) },
  MAX: { group: 'Statistik', hint: 'MAX(Bereich)', run: (a) => numbers(a).reduce((x, y) => Math.max(x, y), -Infinity) },
  ANZAHL: { group: 'Statistik', hint: 'ANZAHL(Bereich)', run: (a) => a.flatMap(flat).filter((v) => typeof v === 'number').length },
  ANZAHL2: { group: 'Statistik', hint: 'ANZAHL2(Bereich)', run: (a) => a.flatMap(flat).filter((v) => v !== null).length },
  ANZAHLLEEREZELLEN: { group: 'Statistik', hint: 'ANZAHLLEEREZELLEN(Bereich)', run: (a) => a.flatMap(flat).filter((v) => v === null || v === '').length },
  ZÄHLENWENN: { group: 'Statistik', hint: 'ZÄHLENWENN(Bereich; Kriterium)', run: (a) => flat(a[0]).filter(matches(one(a[1]))).length },
  MITTELWERTWENN: {
    group: 'Statistik',
    hint: 'MITTELWERTWENN(Bereich; Kriterium; Mittelwertbereich)',
    run: (a) => {
      const test = matches(one(a[1]))
      const values = flat(a[2] ?? a[0])
      const list = flat(a[0]).flatMap((v, i) => (test(v) && typeof values[i] === 'number' ? [values[i] as number] : []))
      return list.length ? sum(list) / list.length : fail('#DIV/0!')
    }
  },

  UND: { group: 'Logisch', hint: 'UND(Bedingung; …)', run: (a) => a.flatMap(flat).filter((v) => v !== null).every(toBool) },
  ODER: { group: 'Logisch', hint: 'ODER(Bedingung; …)', run: (a) => a.flatMap(flat).filter((v) => v !== null).some(toBool) },
  NICHT: { group: 'Logisch', hint: 'NICHT(Bedingung)', run: (a) => !toBool(one(a[0])) },

  VERKETTEN: { group: 'Text', hint: 'VERKETTEN(Text; …)', run: (a) => a.flatMap(flat).map(toText).join('') },
  LÄNGE: { group: 'Text', hint: 'LÄNGE(Text)', run: (a) => t(a, 0).length },
  LINKS: { group: 'Text', hint: 'LINKS(Text; Anzahl)', run: (a) => t(a, 0).slice(0, Math.max(0, n(a, 1, 1))) },
  RECHTS: { group: 'Text', hint: 'RECHTS(Text; Anzahl)', run: (a) => (n(a, 1, 1) <= 0 ? '' : t(a, 0).slice(-n(a, 1, 1))) },
  TEIL: { group: 'Text', hint: 'TEIL(Text; Start; Anzahl)', run: (a) => t(a, 0).substr(Math.max(0, n(a, 1) - 1), Math.max(0, n(a, 2))) },
  GROSS: { group: 'Text', hint: 'GROSS(Text)', run: (a) => t(a, 0).toUpperCase() },
  KLEIN: { group: 'Text', hint: 'KLEIN(Text)', run: (a) => t(a, 0).toLowerCase() },
  GLÄTTEN: { group: 'Text', hint: 'GLÄTTEN(Text)', run: (a) => t(a, 0).trim().replace(/ +/g, ' ') },

  HEUTE: {
    group: 'Datum',
    hint: 'HEUTE()',
    run: () => {
      const now = new Date()
      return dateSerial(now.getFullYear(), now.getMonth() + 1, now.getDate())
    }
  },
  JETZT: { group: 'Datum', hint: 'JETZT()', run: () => (Date.now() - new Date().getTimezoneOffset() * 60000 - EPOCH) / DAY },
  DATUM: { group: 'Datum', hint: 'DATUM(Jahr; Monat; Tag)', run: (a) => dateSerial(n(a, 0), n(a, 1), n(a, 2)) },
  JAHR: { group: 'Datum', hint: 'JAHR(Datum)', run: (a) => serialDate(n(a, 0)).getUTCFullYear() },
  MONAT: { group: 'Datum', hint: 'MONAT(Datum)', run: (a) => serialDate(n(a, 0)).getUTCMonth() + 1 },
  TAG: { group: 'Datum', hint: 'TAG(Datum)', run: (a) => serialDate(n(a, 0)).getUTCDate() },

  SVERWEIS: {
    group: 'Nachschlagen',
    hint: 'SVERWEIS(Suchwert; Tabelle; Spalte; FALSCH)',
    run: (a) => {
      const wanted = one(a[0])
      const rows = area(a[1])
      const column = n(a, 2) - 1
      const rough = a[3] === undefined || toBool(one(a[3]))
      let found = -1
      for (let i = 0; i < rows.length; i++) {
        const v = rows[i][0]
        if (v === null || isError(v) || typeof v !== typeof wanted) continue
        const c = compare(v, wanted)
        if (c === 0 || (rough && c < 0)) found = i
        if (c === 0 && !rough) break
      }
      return found < 0 ? fail('#NV') : (rows[found][column] ?? (column < 0 || column >= rows[found].length ? fail('#BEZUG!') : 0))
    }
  },
  VERGLEICH: {
    group: 'Nachschlagen',
    hint: 'VERGLEICH(Suchwert; Bereich; 0)',
    run: (a) => {
      const test = matches(one(a[0]))
      const index = flat(a[1]).findIndex(test)
      return index < 0 ? fail('#NV') : index + 1
    }
  },
  INDEX: {
    group: 'Nachschlagen',
    hint: 'INDEX(Bereich; Zeile; Spalte)',
    run: (a) => {
      const rows = area(a[0])
      let row = n(a, 1, 1)
      let column = n(a, 2, 1)
      if (rows.length === 1 && a[2] === undefined) [row, column] = [1, row]
      const value = rows[row - 1]?.[column - 1]
      return value === undefined ? fail('#BEZUG!') : (value ?? 0)
    }
  }
}

const english: Record<string, string> = {
  SUM: 'SUMME', PRODUCT: 'PRODUKT', ROUND: 'RUNDEN', ROUNDUP: 'AUFRUNDEN', ROUNDDOWN: 'ABRUNDEN', INT: 'GANZZAHL', SQRT: 'WURZEL', POWER: 'POTENZ', MOD: 'REST',
  RAND: 'ZUFALLSZAHL', RANDBETWEEN: 'ZUFALLSBEREICH', SUMIF: 'SUMMEWENN', AVERAGE: 'MITTELWERT', COUNT: 'ANZAHL', COUNTA: 'ANZAHL2', COUNTBLANK: 'ANZAHLLEEREZELLEN',
  COUNTIF: 'ZÄHLENWENN', AVERAGEIF: 'MITTELWERTWENN', IF: 'WENN', IFERROR: 'WENNFEHLER', AND: 'UND', OR: 'ODER', NOT: 'NICHT', CONCATENATE: 'VERKETTEN', CONCAT: 'VERKETTEN',
  LEN: 'LÄNGE', LEFT: 'LINKS', RIGHT: 'RECHTS', MID: 'TEIL', UPPER: 'GROSS', LOWER: 'KLEIN', TRIM: 'GLÄTTEN', TODAY: 'HEUTE', NOW: 'JETZT', DATE: 'DATUM', YEAR: 'JAHR',
  MONTH: 'MONAT', DAY: 'TAG', VLOOKUP: 'SVERWEIS', MATCH: 'VERGLEICH'
}

/** WENN und WENNFEHLER rechnen nur den Zweig aus, den sie brauchen */
export const lazy = {
  WENN: { group: 'Logisch', hint: 'WENN(Bedingung; Dann; Sonst)' },
  WENNFEHLER: { group: 'Logisch', hint: 'WENNFEHLER(Wert; Ersatz)' }
}

/** Rechnet die Zellen einer Arbeitsmappe aus. Jede Zelle nur einmal. */
export function calculator(sheets: CalcSheet[]) {
  const done = new Map<string, Value>()
  const busy = new Set<string>()
  const extents = new Map<number, number>()

  /** Letzte benutzte Zeile eines Blatts, für Bezüge auf ganze Spalten */
  function lastRow(sheet: number) {
    let last = extents.get(sheet)
    if (last === undefined) extents.set(sheet, (last = Object.keys(sheets[sheet].cells).reduce((max, key) => Math.max(max, Number(key.replace(/^[A-Z]+/, '')) - 1), 0)))
    return last
  }

  function value(sheet: number, col: number, row: number): Value {
    const raw = sheets[sheet].cells[cellName(col, row)]?.v
    if (!raw) return null
    if (raw[0] !== '=' || raw.length === 1) return readInput(raw).value
    const key = `${sheet}:${col}:${row}`
    const known = done.get(key)
    if (known !== undefined) return known
    if (busy.has(key)) return { error: '#ZIRKEL!' }
    busy.add(key)
    let result: Value
    try {
      result = one(evaluate(parse(raw.slice(1)), sheet))
      // Ein Bezug auf eine leere Zelle ergibt 0, wie in Excel
      if (result === null) result = 0
      if (typeof result === 'number' && !Number.isFinite(result)) result = { error: '#ZAHL!' }
    } catch (error) {
      result = { error: error instanceof Fail ? error.code : '#WERT!' }
    }
    busy.delete(key)
    done.set(key, result)
    return result
  }

  function read({ sheet: name, a, b }: RefToken, current: number): Argument {
    const sheet = name === null ? current : sheets.findIndex((s) => s.name.toLowerCase() === name.toLowerCase())
    if (sheet < 0) fail('#BEZUG!')
    if (!b) return a.row < 0 ? fail('#NAME?') : value(sheet, a.col, a.row)
    const whole = a.row < 0 || b.row < 0
    const top = whole ? 0 : Math.min(a.row, b.row)
    const bottom = whole ? lastRow(sheet) : Math.max(a.row, b.row)
    const left = Math.min(a.col, b.col)
    const right = Math.max(a.col, b.col)
    if ((bottom - top + 1) * (right - left + 1) > 200000) fail('#ZAHL!')
    const rows: Value[][] = []
    for (let row = top; row <= bottom; row++) {
      const line: Value[] = []
      for (let col = left; col <= right; col++) line.push(value(sheet, col, row))
      rows.push(line)
    }
    return { rows }
  }

  function evaluate(node: Node, sheet: number): Argument {
    const scalar = (child: Node) => one(evaluate(child, sheet))
    switch (node.kind) {
      case 'value':
        return node.value
      case 'ref':
        return read(node.ref, sheet)
      case 'sign':
        return node.factor * toNumber(scalar(node.node))
      case 'percent':
        return toNumber(scalar(node.node)) / 100
      case 'call': {
        const name = english[node.name] ?? node.name
        if (name === 'WENN') {
          if (node.args.length < 2) fail('#WERT!')
          return toBool(scalar(node.args[0])) ? evaluate(node.args[1], sheet) : node.args[2] ? evaluate(node.args[2], sheet) : false
        }
        if (name === 'WENNFEHLER') {
          try {
            const first = evaluate(node.args[0], sheet)
            return isError(first) ? evaluate(node.args[1], sheet) : first
          } catch {
            return evaluate(node.args[1], sheet)
          }
        }
        const fn = Object.hasOwn(functions, name) ? functions[name] : fail('#NAME?')
        const result = fn.run(node.args.map((child) => evaluate(child, sheet)))
        return result === Infinity || result === -Infinity ? 0 : result
      }
      case 'binary': {
        const left = scalar(node.left)
        const right = scalar(node.right)
        switch (node.op) {
          case '&':
            return toText(left) + toText(right)
          case '+':
            return toNumber(left) + toNumber(right)
          case '-':
            return toNumber(left) - toNumber(right)
          case '*':
            return toNumber(left) * toNumber(right)
          case '/':
            return toNumber(right) === 0 ? fail('#DIV/0!') : toNumber(left) / toNumber(right)
          case '^':
            return toNumber(left) ** toNumber(right)
          case '=':
            return compare(left, right) === 0
          case '<>':
            return compare(left, right) !== 0
          case '<':
            return compare(left, right) < 0
          case '>':
            return compare(left, right) > 0
          case '<=':
            return compare(left, right) <= 0
          default:
            return compare(left, right) >= 0
        }
      }
    }
  }

  return value
}
