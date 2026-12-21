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
  | { kind: 'name'; name: string }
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
      if (name === 'WAHR' || name === 'TRUE' || name === 'FALSCH' || name === 'FALSE') {
        if (isOp('(')) (at++, expect(')'))
        return { kind: 'value', value: name === 'WAHR' || name === 'TRUE' }
      }
      // Ein Name ohne Klammer ist ein benannter Bereich oder Wert
      if (!isOp('(')) return { kind: 'name', name: token.value }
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
  const wild =
    typeof wanted === 'string' && /[*?]/.test(wanted) && (op === '=' || op === '<>')
      ? new RegExp('^' + wanted.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/~?\*/g, (m) => (m === '~*' ? '\\*' : '.*')).replace(/~?\?/g, (m) => (m === '~?' ? '\\?' : '.')) + '$', 'i')
      : null
  return (v) => {
    if (isError(v)) return false
    if (wild) return (typeof v === 'string' && wild.test(v)) === (op === '=')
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

/** Welche Einträge erfüllen alle Paare aus Bereich und Kriterium? */
function mask(a: Argument[], from: number): boolean[] {
  if (a.length <= from || (a.length - from) % 2) fail('#WERT!')
  const pairs: [Value[], (v: Value) => boolean][] = []
  for (let i = from; i < a.length; i += 2) pairs.push([flat(a[i]), matches(one(a[i + 1]))])
  if (pairs.some(([list]) => list.length !== pairs[0][0].length)) fail('#WERT!')
  return pairs[0][0].map((_, i) => pairs.every(([list, test]) => test(list[i])))
}
const chosen = (values: Argument, ok: boolean[]) => flat(values).flatMap((v, i) => (ok[i] && typeof v === 'number' ? [v] : []))
const sorted = (list: number[]) => [...list].sort((x, y) => x - y)
const mean = (list: number[]) => (list.length ? sum(list) / list.length : fail('#DIV/0!'))
const variance = (list: number[], sample: boolean) => {
  if (list.length < (sample ? 2 : 1)) fail('#DIV/0!')
  const m = mean(list)
  return sum(list.map((x) => (x - m) ** 2)) / (list.length - (sample ? 1 : 0))
}
const percentile = (list: number[], p: number) => {
  const s = sorted(list)
  if (!s.length || p < 0 || p > 1) fail('#ZAHL!')
  const pos = p * (s.length - 1)
  const low = Math.floor(pos)
  return s[low] + (s[Math.min(low + 1, s.length - 1)] - s[low]) * (pos - low)
}
const gcd = (x: number, y: number): number => (y === 0 ? x : gcd(y, x % y))
const fact = (x: number) => {
  if (x < 0 || x > 170) fail('#ZAHL!')
  let result = 1
  for (let i = 2; i <= Math.floor(x); i++) result *= i
  return result
}
const finite = (x: number) => (Number.isFinite(x) ? x : fail('#ZAHL!'))

function pairsOf(x: Argument, y: Argument): [number, number][] {
  const xs = flat(x)
  const ys = flat(y)
  if (xs.length !== ys.length) fail('#NV')
  return xs.flatMap((v, i) => (typeof v === 'number' && typeof ys[i] === 'number' ? [[v, ys[i] as number] as [number, number]] : []))
}
/** Ausgleichsgerade durch die Punkte (x, y) */
function line(y: Argument, x: Argument) {
  const points = pairsOf(x, y)
  if (points.length < 2) fail('#DIV/0!')
  const mx = mean(points.map((p) => p[0]))
  const my = mean(points.map((p) => p[1]))
  const sxx = sum(points.map((p) => (p[0] - mx) ** 2))
  const syy = sum(points.map((p) => (p[1] - my) ** 2))
  const sxy = sum(points.map((p) => (p[0] - mx) * (p[1] - my)))
  if (!sxx) fail('#DIV/0!')
  return { slope: sxy / sxx, intercept: my - (sxy / sxx) * mx, sxx, syy, sxy }
}

// Datum
const weekday = (serial: number) => serialDate(serial).getUTCDay()
const addMonths = (serial: number, months: number) => {
  const d = serialDate(serial)
  const first = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1))
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
  return dateSerial(first.getUTCFullYear(), first.getUTCMonth() + 1, Math.min(d.getUTCDate(), last))
}
const monthEnd = (serial: number, months: number) => {
  const d = serialDate(serial)
  return dateSerial(d.getUTCFullYear(), d.getUTCMonth() + 2 + months, 0)
}
const holidays = (arg: Argument | undefined) => new Set(arg === undefined ? [] : numbers([arg]).map(Math.floor))
const isoWeek = (serial: number) => {
  const d = serialDate(serial)
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) + 3)
  const thursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4))
  return 1 + Math.round(((d.getTime() - thursday.getTime()) / DAY - 3 + ((thursday.getUTCDay() + 6) % 7)) / 7)
}
const secondsOf = (serial: number) => Math.round((serial - Math.floor(serial)) * 86400)

/** TEXT(Wert; Format) für Zahlen, Prozent, Datum und Uhrzeit */
function formatText(value: Value, format: string): string {
  if (typeof value === 'string') return value
  const v = toNumber(value)
  if (/[hHjJtT]/.test(format.replace(/"[^"]*"/g, ''))) {
    const date = serialDate(v)
    const seconds = secondsOf(v)
    const pad = (x: number) => String(x).padStart(2, '0')
    const name = (options: Intl.DateTimeFormatOptions) => date.toLocaleDateString('de-DE', { timeZone: 'UTC', ...options })
    return format.replace(/"([^"]*)"|(h{1,2})(:m{1,2})?(:s{1,2})?|JJJJ|JJ|MMMM|MMM|MM|M|TTTT|TTT|TT|T/gi, (all, quoted, h, minute, second) => {
      if (quoted !== undefined) return quoted
      if (h) {
        const hours = Math.floor(seconds / 3600) % 24
        const parts = [h.length === 2 ? pad(hours) : String(hours)]
        if (minute) parts.push(minute.length === 3 ? pad(Math.floor(seconds / 60) % 60) : String(Math.floor(seconds / 60) % 60))
        if (second) parts.push(second.length === 3 ? pad(seconds % 60) : String(seconds % 60))
        return parts.join(':')
      }
      switch (all.toUpperCase()) {
        case 'JJJJ':
          return String(date.getUTCFullYear())
        case 'JJ':
          return pad(date.getUTCFullYear() % 100)
        case 'MMMM':
          return name({ month: 'long' })
        case 'MMM':
          return name({ month: 'short' }).replace('.', '')
        case 'MM':
          return pad(date.getUTCMonth() + 1)
        case 'M':
          return String(date.getUTCMonth() + 1)
        case 'TTTT':
          return name({ weekday: 'long' })
        case 'TTT':
          return name({ weekday: 'short' }).replace('.', '')
        case 'TT':
          return pad(date.getUTCDate())
        default:
          return String(date.getUTCDate())
      }
    })
  }
  const percent = format.includes('%')
  const body = format.replace('%', '')
  const found = body.match(/[#0.,]+/)
  if (!found) return body.replace(/"/g, '')
  const core = found[0]
  const [whole, decimals = ''] = core.split(',')
  const digits = whole.replace(/[#.]/g, '').length
  let result = numberText(percent ? v * 100 : v, (decimals.match(/0/g) ?? []).length, decimals.length, whole.includes('.'))
  if (digits > 1) {
    const [integer, rest] = result.split(',')
    const sign = integer.startsWith('-') ? '-' : ''
    result = sign + integer.replace('-', '').padStart(digits, '0') + (rest === undefined ? '' : ',' + rest)
  }
  return body.slice(0, found.index).replace(/"/g, '') + result + body.slice((found.index ?? 0) + core.length).replace(/"/g, '') + (percent ? '%' : '')
}

// Finanzmathematik: Zinssatz, Zahl der Zeiträume, Rate, Barwert, Endwert, Fälligkeit
const payment = (r: number, n: number, pv: number, fv: number, type: number) => (r === 0 ? -(pv + fv) / n : ((-fv - pv * (1 + r) ** n) * r) / ((1 + r * type) * ((1 + r) ** n - 1)))
const futureValue = (r: number, n: number, pmt: number, pv: number, type: number) => (r === 0 ? -pv - pmt * n : -pv * (1 + r) ** n - (pmt * (1 + r * type) * ((1 + r) ** n - 1)) / r)
const interestPart = (r: number, per: number, n: number, pv: number, fv: number, type: number) => {
  if (per < 1 || per > n) fail('#ZAHL!')
  const pmt = payment(r, n, pv, fv, type)
  if (type === 1) return per === 1 ? 0 : futureValue(r, per - 2, pmt, pv, 1) * r
  return futureValue(r, per - 1, pmt, pv, 0) * r
}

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
    hint: 'VERGLEICH(Suchwert; Bereich; Typ)',
    run: (a) => {
      const wanted = one(a[0])
      const list = flat(a[1])
      const type = a[2] === undefined ? 1 : n(a, 2)
      if (type === 0) {
        const index = list.findIndex(matches(wanted))
        return index < 0 ? fail('#NV') : index + 1
      }
      // 1: größter Wert kleiner oder gleich (aufsteigend sortiert), -1: kleinster Wert größer oder gleich (absteigend sortiert)
      let found = -1
      list.forEach((v, i) => {
        if (v === null || isError(v) || typeof v !== typeof wanted) return
        const c = compare(v, wanted)
        if (type > 0 ? c <= 0 : c >= 0) found = i
      })
      return found < 0 ? fail('#NV') : found + 1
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
  },
  XVERWEIS: {
    group: 'Nachschlagen',
    hint: 'XVERWEIS(Suchwert; Suchbereich; Rückgabebereich; Wenn_nicht_gefunden)',
    run: (a) => {
      const wanted = one(a[0])
      const search = flat(a[1])
      const mode = n(a, 4, 0)
      let found = -1
      if (mode === 2) found = search.findIndex(matches(wanted))
      else
        search.forEach((v, i) => {
          if (v === null || isError(v) || typeof v !== typeof wanted) return
          const c = compare(v, wanted)
          if (c === 0 && found < 0) found = i
          else if (c === 0) return
          else if (mode === -1 && c < 0 && (found < 0 || compare(v, search[found]) > 0)) found = i
          else if (mode === 1 && c > 0 && (found < 0 || compare(v, search[found]) < 0)) found = i
        })
      if (found < 0) return a[3] === undefined ? fail('#NV') : a[3]
      return flat(a[2])[found] ?? 0
    }
  },
  HVERWEIS: {
    group: 'Nachschlagen',
    hint: 'HVERWEIS(Suchwert; Tabelle; Zeile; FALSCH)',
    run: (a) => {
      const wanted = one(a[0])
      const rows = area(a[1])
      const row = n(a, 2) - 1
      if (row < 0 || row >= rows.length) fail('#BEZUG!')
      const rough = a[3] === undefined || toBool(one(a[3]))
      let found = -1
      for (let i = 0; i < rows[0].length; i++) {
        const v = rows[0][i]
        if (v === null || isError(v) || typeof v !== typeof wanted) continue
        const c = compare(v, wanted)
        if (c === 0 || (rough && c < 0)) found = i
        if (c === 0 && !rough) break
      }
      return found < 0 ? fail('#NV') : (rows[row][found] ?? 0)
    }
  },
  VERWEIS: {
    group: 'Nachschlagen',
    hint: 'VERWEIS(Suchwert; Suchvektor; Ergebnisvektor)',
    run: (a) => {
      const wanted = one(a[0])
      const search = flat(a[1])
      let found = -1
      search.forEach((v, i) => {
        if (v !== null && !isError(v) && typeof v === typeof wanted && compare(v, wanted) <= 0) found = i
      })
      return found < 0 ? fail('#NV') : (flat(a[2] ?? a[1])[found] ?? 0)
    }
  },
  WAHL: {
    group: 'Nachschlagen',
    hint: 'WAHL(Index; Wert1; Wert2; …)',
    run: (a) => (n(a, 0) >= 1 && n(a, 0) < a.length ? a[Math.floor(n(a, 0))] : fail('#WERT!'))
  },
  ZEILE: { group: 'Nachschlagen', hint: 'ZEILE(Bezug)', run: () => fail('#WERT!') },
  SPALTE: { group: 'Nachschlagen', hint: 'SPALTE(Bezug)', run: () => fail('#WERT!') },
  ZEILEN: { group: 'Nachschlagen', hint: 'ZEILEN(Bereich)', run: (a) => area(a[0]).length },
  SPALTEN: { group: 'Nachschlagen', hint: 'SPALTEN(Bereich)', run: (a) => area(a[0])[0].length },

  VORZEICHEN: { group: 'Mathematik', hint: 'VORZEICHEN(Zahl)', run: (a) => Math.sign(n(a, 0)) },
  EXP: { group: 'Mathematik', hint: 'EXP(Zahl)', run: (a) => finite(Math.exp(n(a, 0))) },
  LN: { group: 'Mathematik', hint: 'LN(Zahl)', run: (a) => (n(a, 0) <= 0 ? fail('#ZAHL!') : Math.log(n(a, 0))) },
  LOG: { group: 'Mathematik', hint: 'LOG(Zahl; Basis)', run: (a) => (n(a, 0) <= 0 || n(a, 1, 10) <= 0 || n(a, 1, 10) === 1 ? fail('#ZAHL!') : Math.log(n(a, 0)) / Math.log(n(a, 1, 10))) },
  LOG10: { group: 'Mathematik', hint: 'LOG10(Zahl)', run: (a) => (n(a, 0) <= 0 ? fail('#ZAHL!') : Math.log10(n(a, 0))) },
  SIN: { group: 'Mathematik', hint: 'SIN(Winkel im Bogenmaß)', run: (a) => Math.sin(n(a, 0)) },
  COS: { group: 'Mathematik', hint: 'COS(Winkel im Bogenmaß)', run: (a) => Math.cos(n(a, 0)) },
  TAN: { group: 'Mathematik', hint: 'TAN(Winkel im Bogenmaß)', run: (a) => Math.tan(n(a, 0)) },
  ARCSIN: { group: 'Mathematik', hint: 'ARCSIN(Zahl)', run: (a) => (Math.abs(n(a, 0)) > 1 ? fail('#ZAHL!') : Math.asin(n(a, 0))) },
  ARCCOS: { group: 'Mathematik', hint: 'ARCCOS(Zahl)', run: (a) => (Math.abs(n(a, 0)) > 1 ? fail('#ZAHL!') : Math.acos(n(a, 0))) },
  ARCTAN: { group: 'Mathematik', hint: 'ARCTAN(Zahl)', run: (a) => Math.atan(n(a, 0)) },
  GRAD: { group: 'Mathematik', hint: 'GRAD(Bogenmaß)', run: (a) => (n(a, 0) * 180) / Math.PI },
  BOGENMASS: { group: 'Mathematik', hint: 'BOGENMASS(Grad)', run: (a) => (n(a, 0) * Math.PI) / 180 },
  OBERGRENZE: { group: 'Mathematik', hint: 'OBERGRENZE(Zahl; Schritt)', run: (a) => (n(a, 1) === 0 ? 0 : Number((Math.ceil(Number((n(a, 0) / n(a, 1)).toPrecision(14))) * n(a, 1)).toPrecision(14))) },
  UNTERGRENZE: { group: 'Mathematik', hint: 'UNTERGRENZE(Zahl; Schritt)', run: (a) => (n(a, 1) === 0 ? 0 : Number((Math.floor(Number((n(a, 0) / n(a, 1)).toPrecision(14))) * n(a, 1)).toPrecision(14))) },
  VRUNDEN: { group: 'Mathematik', hint: 'VRUNDEN(Zahl; Vielfaches)', run: (a) => (n(a, 1) === 0 ? 0 : n(a, 0) * n(a, 1) < 0 ? fail('#ZAHL!') : Number((Math.round(Number((n(a, 0) / n(a, 1)).toPrecision(14))) * n(a, 1)).toPrecision(14))) },
  KÜRZEN: { group: 'Mathematik', hint: 'KÜRZEN(Zahl; Stellen)', run: (a) => round(n(a, 0), n(a, 1, 0), Math.trunc) },
  GGT: { group: 'Mathematik', hint: 'GGT(Zahl; Zahl; …)', run: (a) => numbers(a).map(Math.floor).reduce((x, y) => gcd(Math.abs(x), Math.abs(y)), 0) },
  KGV: { group: 'Mathematik', hint: 'KGV(Zahl; Zahl; …)', run: (a) => numbers(a).map(Math.floor).reduce((x, y) => (x === 0 || y === 0 ? 0 : Math.abs(x * y) / gcd(Math.abs(x), Math.abs(y))), 1) },
  FAKULTÄT: { group: 'Mathematik', hint: 'FAKULTÄT(Zahl)', run: (a) => fact(n(a, 0)) },
  KOMBINATIONEN: {
    group: 'Mathematik',
    hint: 'KOMBINATIONEN(Anzahl; Gewählte)',
    run: (a) => {
      const total = Math.floor(n(a, 0))
      const k = Math.floor(n(a, 1))
      if (k < 0 || total < k) fail('#ZAHL!')
      let result = 1
      for (let i = 1; i <= k; i++) result = (result * (total - k + i)) / i
      return Math.round(result)
    }
  },
  SUMMENPRODUKT: {
    group: 'Mathematik',
    hint: 'SUMMENPRODUKT(Bereich1; Bereich2; …)',
    run: (a) => {
      const lists = a.map((arg) => flat(arg).map((v) => (typeof v === 'number' ? v : 0)))
      if (lists.some((list) => list.length !== lists[0].length)) fail('#WERT!')
      return sum(lists[0].map((_, i) => lists.reduce((product, list) => product * list[i], 1)))
    }
  },
  SUMMEWENNS: { group: 'Mathematik', hint: 'SUMMEWENNS(Summenbereich; Bereich1; Kriterium1; …)', run: (a) => sum(chosen(a[0], mask(a, 1))) },

  ZÄHLENWENNS: { group: 'Statistik', hint: 'ZÄHLENWENNS(Bereich1; Kriterium1; …)', run: (a) => mask(a, 0).filter(Boolean).length },
  MITTELWERTWENNS: { group: 'Statistik', hint: 'MITTELWERTWENNS(Mittelwertbereich; Bereich1; Kriterium1; …)', run: (a) => mean(chosen(a[0], mask(a, 1))) },
  MAXWENNS: { group: 'Statistik', hint: 'MAXWENNS(Maxbereich; Bereich1; Kriterium1; …)', run: (a) => chosen(a[0], mask(a, 1)).reduce((x, y) => Math.max(x, y), 0) },
  MINWENNS: { group: 'Statistik', hint: 'MINWENNS(Minbereich; Bereich1; Kriterium1; …)', run: (a) => (chosen(a[0], mask(a, 1)).length ? Math.min(...chosen(a[0], mask(a, 1))) : 0) },
  MODALWERT: {
    group: 'Statistik',
    hint: 'MODALWERT(Bereich)',
    run: (a) => {
      const list = numbers(a)
      const counts = new Map<number, number>()
      for (const x of list) counts.set(x, (counts.get(x) ?? 0) + 1)
      let best = -1
      let result = 0
      for (const x of list)
        if (counts.get(x)! > best) ((best = counts.get(x)!), (result = x))
      return best < 2 ? fail('#NV') : result
    }
  },
  'STABW.S': { group: 'Statistik', hint: 'STABW.S(Bereich)', run: (a) => Math.sqrt(variance(numbers(a), true)) },
  'STABW.N': { group: 'Statistik', hint: 'STABW.N(Bereich)', run: (a) => Math.sqrt(variance(numbers(a), false)) },
  'VAR.S': { group: 'Statistik', hint: 'VAR.S(Bereich)', run: (a) => variance(numbers(a), true) },
  'VAR.P': { group: 'Statistik', hint: 'VAR.P(Bereich)', run: (a) => variance(numbers(a), false) },
  KGRÖSSTE: { group: 'Statistik', hint: 'KGRÖSSTE(Bereich; k)', run: (a) => sorted(numbers([a[0]])).reverse()[n(a, 1) - 1] ?? fail('#ZAHL!') },
  KKLEINSTE: { group: 'Statistik', hint: 'KKLEINSTE(Bereich; k)', run: (a) => sorted(numbers([a[0]]))[n(a, 1) - 1] ?? fail('#ZAHL!') },
  RANG: {
    group: 'Statistik',
    hint: 'RANG(Zahl; Bereich; Reihenfolge)',
    run: (a) => {
      const list = numbers([a[1]])
      const x = n(a, 0)
      if (!list.includes(x)) fail('#NV')
      return 1 + list.filter((v) => (n(a, 2, 0) ? v < x : v > x)).length
    }
  },
  QUARTIL: { group: 'Statistik', hint: 'QUARTIL(Bereich; Quartil)', run: (a) => (n(a, 1) < 0 || n(a, 1) > 4 ? fail('#ZAHL!') : percentile(numbers([a[0]]), Math.floor(n(a, 1)) / 4)) },
  QUANTIL: { group: 'Statistik', hint: 'QUANTIL(Bereich; Alpha)', run: (a) => percentile(numbers([a[0]]), n(a, 1)) },
  KORREL: {
    group: 'Statistik',
    hint: 'KORREL(Bereich1; Bereich2)',
    run: (a) => {
      const l = line(a[1], a[0])
      return l.syy === 0 ? fail('#DIV/0!') : l.sxy / Math.sqrt(l.sxx * l.syy)
    }
  },
  STEIGUNG: { group: 'Statistik', hint: 'STEIGUNG(Y_Werte; X_Werte)', run: (a) => line(a[0], a[1]).slope },
  ACHSENABSCHNITT: { group: 'Statistik', hint: 'ACHSENABSCHNITT(Y_Werte; X_Werte)', run: (a) => line(a[0], a[1]).intercept },
  PROGNOSE: {
    group: 'Statistik',
    hint: 'PROGNOSE(x; Y_Werte; X_Werte)',
    run: (a) => {
      const l = line(a[1], a[2])
      return l.intercept + l.slope * n(a, 0)
    }
  },

  XODER: { group: 'Logisch', hint: 'XODER(Bedingung; …)', run: (a) => a.flatMap(flat).filter((v) => v !== null).filter(toBool).length % 2 === 1 },
  WAHR: { group: 'Logisch', hint: 'WAHR()', run: () => true },
  FALSCH: { group: 'Logisch', hint: 'FALSCH()', run: () => false },

  FINDEN: {
    group: 'Text',
    hint: 'FINDEN(Suchtext; Text; Start)',
    run: (a) => {
      const start = n(a, 2, 1)
      const at = start < 1 ? -1 : t(a, 1).indexOf(t(a, 0), start - 1)
      return at < 0 ? fail('#WERT!') : at + 1
    }
  },
  SUCHEN: {
    group: 'Text',
    hint: 'SUCHEN(Suchtext; Text; Start)',
    run: (a) => {
      const start = n(a, 2, 1)
      const pattern = new RegExp(t(a, 0).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/~?\*/g, (m) => (m === '~*' ? '\\*' : '.*')).replace(/~?\?/g, (m) => (m === '~?' ? '\\?' : '.')), 'i')
      const found = start < 1 ? null : pattern.exec(t(a, 1).slice(start - 1))
      return found ? found.index + start : fail('#WERT!')
    }
  },
  ERSETZEN: { group: 'Text', hint: 'ERSETZEN(Alter_Text; Start; Anzahl; Neuer_Text)', run: (a) => t(a, 0).slice(0, Math.max(0, n(a, 1) - 1)) + t(a, 3) + t(a, 0).slice(Math.max(0, n(a, 1) - 1) + Math.max(0, n(a, 2))) },
  WECHSELN: {
    group: 'Text',
    hint: 'WECHSELN(Text; Alt; Neu; Nummer)',
    run: (a) => {
      const text = t(a, 0)
      const old = t(a, 1)
      if (old === '') return text
      if (a[3] === undefined) return text.split(old).join(t(a, 2))
      let count = 0
      return text.replace(new RegExp(old.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), (m) => (++count === n(a, 3) ? t(a, 2) : m))
    }
  },
  WIEDERHOLEN: { group: 'Text', hint: 'WIEDERHOLEN(Text; Anzahl)', run: (a) => (n(a, 1) < 0 || t(a, 0).length * n(a, 1) > 32000 ? fail('#WERT!') : t(a, 0).repeat(Math.floor(n(a, 1)))) },
  TEXT: { group: 'Text', hint: 'TEXT(Wert; Format)', run: (a) => formatText(one(a[0]), t(a, 1)) },
  WERT: {
    group: 'Text',
    hint: 'WERT(Text)',
    run: (a) => {
      const v = readInput(t(a, 0)).value
      return typeof v === 'number' ? v : fail('#WERT!')
    }
  },
  IDENTISCH: { group: 'Text', hint: 'IDENTISCH(Text1; Text2)', run: (a) => t(a, 0) === t(a, 1) },
  ZEICHEN: { group: 'Text', hint: 'ZEICHEN(Zahl)', run: (a) => (n(a, 0) < 1 || n(a, 0) > 65535 ? fail('#WERT!') : String.fromCharCode(n(a, 0))) },
  CODE: { group: 'Text', hint: 'CODE(Text)', run: (a) => (t(a, 0) === '' ? fail('#WERT!') : t(a, 0).charCodeAt(0)) },
  GROSS2: { group: 'Text', hint: 'GROSS2(Text)', run: (a) => t(a, 0).toLowerCase().replace(/(^|[^a-zäöüß])([a-zäöüß])/g, (_, before, letter) => before + letter.toUpperCase()) },
  TEXTVERKETTEN: {
    group: 'Text',
    hint: 'TEXTVERKETTEN(Trennzeichen; Leere_ignorieren; Text1; …)',
    run: (a) => {
      const skip = toBool(one(a[1]))
      return a
        .slice(2)
        .flatMap(flat)
        .filter((v) => !(skip && (v === null || v === '')))
        .map(toText)
        .join(t(a, 0))
    }
  },

  WOCHENTAG: {
    group: 'Datum',
    hint: 'WOCHENTAG(Datum; Typ)',
    run: (a) => {
      const day = weekday(n(a, 0))
      const type = n(a, 1, 1)
      return type === 1 ? day + 1 : type === 2 ? ((day + 6) % 7) + 1 : type === 3 ? (day + 6) % 7 : fail('#ZAHL!')
    }
  },
  KALENDERWOCHE: {
    group: 'Datum',
    hint: 'KALENDERWOCHE(Datum; Typ)',
    run: (a) => {
      const serial = n(a, 0)
      const type = n(a, 1, 21)
      if (type === 21) return isoWeek(serial)
      const date = serialDate(serial)
      const jan1 = Date.UTC(date.getUTCFullYear(), 0, 1)
      const offset = (new Date(jan1).getUTCDay() - (type === 2 ? 1 : 0) + 7) % 7
      return Math.floor((Math.round((date.getTime() - jan1) / DAY) + offset) / 7) + 1
    }
  },
  TAGE: { group: 'Datum', hint: 'TAGE(Enddatum; Startdatum)', run: (a) => Math.floor(n(a, 0)) - Math.floor(n(a, 1)) },
  DATEDIF: {
    group: 'Datum',
    hint: 'DATEDIF(Start; Ende; "Y" / "M" / "D")',
    run: (a) => {
      const start = Math.floor(n(a, 0))
      const end = Math.floor(n(a, 1))
      if (end < start) fail('#ZAHL!')
      const from = serialDate(start)
      const to = serialDate(end)
      let months = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth()
      if (to.getUTCDate() < from.getUTCDate()) months--
      switch (t(a, 2).toUpperCase()) {
        case 'Y':
          return Math.floor(months / 12)
        case 'M':
          return months
        case 'D':
          return end - start
        case 'YM':
          return months % 12
        case 'MD':
          return end - addMonths(start, months)
        case 'YD':
          return end - addMonths(start, Math.floor(months / 12) * 12)
        default:
          return fail('#ZAHL!')
      }
    }
  },
  EDATUM: { group: 'Datum', hint: 'EDATUM(Startdatum; Monate)', run: (a) => addMonths(n(a, 0), Math.trunc(n(a, 1))) },
  MONATSENDE: { group: 'Datum', hint: 'MONATSENDE(Startdatum; Monate)', run: (a) => monthEnd(n(a, 0), Math.trunc(n(a, 1))) },
  ARBEITSTAG: {
    group: 'Datum',
    hint: 'ARBEITSTAG(Startdatum; Tage; Freie_Tage)',
    run: (a) => {
      const free = holidays(a[2])
      const step = n(a, 1) < 0 ? -1 : 1
      let serial = Math.floor(n(a, 0))
      for (let left = Math.min(Math.abs(Math.trunc(n(a, 1))), 36500); left > 0; ) {
        serial += step
        if (weekday(serial) !== 0 && weekday(serial) !== 6 && !free.has(serial)) left--
      }
      return serial
    }
  },
  NETTOARBEITSTAGE: {
    group: 'Datum',
    hint: 'NETTOARBEITSTAGE(Startdatum; Enddatum; Freie_Tage)',
    run: (a) => {
      const free = holidays(a[2])
      const start = Math.floor(n(a, 0))
      const end = Math.floor(n(a, 1))
      if (Math.abs(end - start) > 36500) fail('#ZAHL!')
      let count = 0
      for (let day = Math.min(start, end); day <= Math.max(start, end); day++) if (weekday(day) !== 0 && weekday(day) !== 6 && !free.has(day)) count++
      return end < start ? -count : count
    }
  },
  STUNDE: { group: 'Datum', hint: 'STUNDE(Zeit)', run: (a) => Math.floor(secondsOf(n(a, 0)) / 3600) % 24 },
  MINUTE: { group: 'Datum', hint: 'MINUTE(Zeit)', run: (a) => Math.floor(secondsOf(n(a, 0)) / 60) % 60 },
  SEKUNDE: { group: 'Datum', hint: 'SEKUNDE(Zeit)', run: (a) => secondsOf(n(a, 0)) % 60 },
  ZEIT: { group: 'Datum', hint: 'ZEIT(Stunde; Minute; Sekunde)', run: (a) => (((n(a, 0) * 3600 + n(a, 1) * 60 + n(a, 2)) % 86400) + 86400) % 86400 / 86400 },
  DATWERT: {
    group: 'Datum',
    hint: 'DATWERT(Text)',
    run: (a) => {
      const read = readInput(t(a, 0))
      return read.format === 'date' && typeof read.value === 'number' ? read.value : fail('#WERT!')
    }
  },

  ISTZAHL: { group: 'Information', hint: 'ISTZAHL(Wert)', run: (a) => typeof one(a[0]) === 'number' },
  ISTTEXT: { group: 'Information', hint: 'ISTTEXT(Wert)', run: (a) => typeof one(a[0]) === 'string' },
  ISTLOG: { group: 'Information', hint: 'ISTLOG(Wert)', run: (a) => typeof one(a[0]) === 'boolean' },
  ISTLEER: { group: 'Information', hint: 'ISTLEER(Wert)', run: (a) => one(a[0]) === null },
  ISTFEHLER: { group: 'Information', hint: 'ISTFEHLER(Wert)', run: (a) => isError(one(a[0])) },
  ISTFEHL: { group: 'Information', hint: 'ISTFEHL(Wert)', run: (a) => { const v = one(a[0]); return isError(v) && v.error !== '#NV' } },
  ISTNV: { group: 'Information', hint: 'ISTNV(Wert)', run: (a) => { const v = one(a[0]); return isError(v) && v.error === '#NV' } },
  ISTGERADE: { group: 'Information', hint: 'ISTGERADE(Zahl)', run: (a) => Math.floor(Math.abs(n(a, 0))) % 2 === 0 },
  ISTUNGERADE: { group: 'Information', hint: 'ISTUNGERADE(Zahl)', run: (a) => Math.floor(Math.abs(n(a, 0))) % 2 === 1 },
  NV: { group: 'Information', hint: 'NV()', run: () => fail('#NV') },

  RMZ: { group: 'Finanzmathematik', hint: 'RMZ(Zins; Zzr; Bw; Zw; F)', run: (a) => (n(a, 1) === 0 ? fail('#ZAHL!') : payment(n(a, 0), n(a, 1), n(a, 2), n(a, 3, 0), n(a, 4, 0))) },
  BW: {
    group: 'Finanzmathematik',
    hint: 'BW(Zins; Zzr; Rmz; Zw; F)',
    run: (a) => {
      const [r, nper, pmt, fv, type] = [n(a, 0), n(a, 1), n(a, 2), n(a, 3, 0), n(a, 4, 0)]
      return r === 0 ? -fv - pmt * nper : (-fv - (pmt * (1 + r * type) * ((1 + r) ** nper - 1)) / r) / (1 + r) ** nper
    }
  },
  ZW: { group: 'Finanzmathematik', hint: 'ZW(Zins; Zzr; Rmz; Bw; F)', run: (a) => futureValue(n(a, 0), n(a, 1), n(a, 2), n(a, 3, 0), n(a, 4, 0)) },
  ZZR: {
    group: 'Finanzmathematik',
    hint: 'ZZR(Zins; Rmz; Bw; Zw; F)',
    run: (a) => {
      const [r, pmt, pv, fv, type] = [n(a, 0), n(a, 1), n(a, 2), n(a, 3, 0), n(a, 4, 0)]
      if (r === 0) return pmt === 0 ? fail('#ZAHL!') : -(pv + fv) / pmt
      const top = pmt * (1 + r * type) - fv * r
      const bottom = pmt * (1 + r * type) + pv * r
      return top / bottom <= 0 ? fail('#ZAHL!') : Math.log(top / bottom) / Math.log(1 + r)
    }
  },
  ZINSZ: { group: 'Finanzmathematik', hint: 'ZINSZ(Zins; Zr; Zzr; Bw; Zw; F)', run: (a) => interestPart(n(a, 0), n(a, 1), n(a, 2), n(a, 3), n(a, 4, 0), n(a, 5, 0)) },
  KAPZ: { group: 'Finanzmathematik', hint: 'KAPZ(Zins; Zr; Zzr; Bw; Zw; F)', run: (a) => payment(n(a, 0), n(a, 2), n(a, 3), n(a, 4, 0), n(a, 5, 0)) - interestPart(n(a, 0), n(a, 1), n(a, 2), n(a, 3), n(a, 4, 0), n(a, 5, 0)) },
  NBW: { group: 'Finanzmathematik', hint: 'NBW(Zins; Wert1; Wert2; …)', run: (a) => sum(numbers(a.slice(1)).map((v, i) => v / (1 + n(a, 0)) ** (i + 1))) },
  IKV: {
    group: 'Finanzmathematik',
    hint: 'IKV(Werte; Schätzwert)',
    run: (a) => {
      const values = numbers([a[0]])
      if (!values.some((v) => v > 0) || !values.some((v) => v < 0)) fail('#ZAHL!')
      let r = n(a, 1, 0.1)
      for (let i = 0; i < 100; i++) {
        const f = sum(values.map((v, k) => v / (1 + r) ** k))
        const d = sum(values.map((v, k) => (-k * v) / (1 + r) ** (k + 1)))
        const next = r - f / d
        if (!Number.isFinite(next) || next <= -1) fail('#ZAHL!')
        if (Math.abs(next - r) < 1e-10) return next
        r = next
      }
      return fail('#ZAHL!')
    }
  },
  LIA: { group: 'Finanzmathematik', hint: 'LIA(Anschaffungskosten; Restwert; Nutzungsdauer)', run: (a) => (n(a, 2) === 0 ? fail('#DIV/0!') : (n(a, 0) - n(a, 1)) / n(a, 2)) }
}

const english: Record<string, string> = {
  SUM: 'SUMME', PRODUCT: 'PRODUKT', ROUND: 'RUNDEN', ROUNDUP: 'AUFRUNDEN', ROUNDDOWN: 'ABRUNDEN', INT: 'GANZZAHL', SQRT: 'WURZEL', POWER: 'POTENZ', MOD: 'REST',
  RAND: 'ZUFALLSZAHL', RANDBETWEEN: 'ZUFALLSBEREICH', SUMIF: 'SUMMEWENN', AVERAGE: 'MITTELWERT', COUNT: 'ANZAHL', COUNTA: 'ANZAHL2', COUNTBLANK: 'ANZAHLLEEREZELLEN',
  COUNTIF: 'ZÄHLENWENN', AVERAGEIF: 'MITTELWERTWENN', IF: 'WENN', IFERROR: 'WENNFEHLER', AND: 'UND', OR: 'ODER', NOT: 'NICHT', CONCATENATE: 'VERKETTEN', CONCAT: 'VERKETTEN',
  LEN: 'LÄNGE', LEFT: 'LINKS', RIGHT: 'RECHTS', MID: 'TEIL', UPPER: 'GROSS', LOWER: 'KLEIN', TRIM: 'GLÄTTEN', TODAY: 'HEUTE', NOW: 'JETZT', DATE: 'DATUM', YEAR: 'JAHR',
  MONTH: 'MONAT', DAY: 'TAG', VLOOKUP: 'SVERWEIS', MATCH: 'VERGLEICH',
  SUMIFS: 'SUMMEWENNS', COUNTIFS: 'ZÄHLENWENNS', AVERAGEIFS: 'MITTELWERTWENNS', MAXIFS: 'MAXWENNS', MINIFS: 'MINWENNS', SIGN: 'VORZEICHEN', LOG10: 'LOG10', ASIN: 'ARCSIN',
  ACOS: 'ARCCOS', ATAN: 'ARCTAN', DEGREES: 'GRAD', RADIANS: 'BOGENMASS', CEILING: 'OBERGRENZE', FLOOR: 'UNTERGRENZE', MROUND: 'VRUNDEN', TRUNC: 'KÜRZEN', GCD: 'GGT', LCM: 'KGV',
  FACT: 'FAKULTÄT', COMBIN: 'KOMBINATIONEN', SUMPRODUCT: 'SUMMENPRODUKT', MODE: 'MODALWERT', 'STDEV.S': 'STABW.S', STDEV: 'STABW.S', 'STDEV.P': 'STABW.N', VAR: 'VAR.S',
  LARGE: 'KGRÖSSTE', SMALL: 'KKLEINSTE', RANK: 'RANG', QUARTILE: 'QUARTIL', PERCENTILE: 'QUANTIL', CORREL: 'KORREL', SLOPE: 'STEIGUNG', INTERCEPT: 'ACHSENABSCHNITT',
  FORECAST: 'PROGNOSE', XOR: 'XODER', TRUE: 'WAHR', FALSE: 'FALSCH', FIND: 'FINDEN', SEARCH: 'SUCHEN', REPLACE: 'ERSETZEN', SUBSTITUTE: 'WECHSELN', REPT: 'WIEDERHOLEN',
  VALUE: 'WERT', EXACT: 'IDENTISCH', CHAR: 'ZEICHEN', PROPER: 'GROSS2', TEXTJOIN: 'TEXTVERKETTEN', WEEKDAY: 'WOCHENTAG', WEEKNUM: 'KALENDERWOCHE', ISOWEEKNUM: 'KALENDERWOCHE',
  DAYS: 'TAGE', EDATE: 'EDATUM', EOMONTH: 'MONATSENDE', WORKDAY: 'ARBEITSTAG', NETWORKDAYS: 'NETTOARBEITSTAGE', HOUR: 'STUNDE', SECOND: 'SEKUNDE', TIME: 'ZEIT',
  DATEVALUE: 'DATWERT', HLOOKUP: 'HVERWEIS', XLOOKUP: 'XVERWEIS', LOOKUP: 'VERWEIS', ROW: 'ZEILE', COLUMN: 'SPALTE', ROWS: 'ZEILEN', COLUMNS: 'SPALTEN', CHOOSE: 'WAHL',
  ISNUMBER: 'ISTZAHL', ISTEXT: 'ISTTEXT', ISLOGICAL: 'ISTLOG', ISBLANK: 'ISTLEER', ISERROR: 'ISTFEHLER', ISERR: 'ISTFEHL', ISNA: 'ISTNV', ISEVEN: 'ISTGERADE', ISODD: 'ISTUNGERADE',
  NA: 'NV', PMT: 'RMZ', PV: 'BW', FV: 'ZW', NPER: 'ZZR', IPMT: 'ZINSZ', PPMT: 'KAPZ', NPV: 'NBW', IRR: 'IKV', SLN: 'LIA', IFS: 'WENNS', IFNA: 'WENNNV'
}

/** WENN und WENNFEHLER rechnen nur den Zweig aus, den sie brauchen */
export const lazy = {
  WENN: { group: 'Logisch', hint: 'WENN(Bedingung; Dann; Sonst)' },
  WENNFEHLER: { group: 'Logisch', hint: 'WENNFEHLER(Wert; Ersatz)' },
  WENNNV: { group: 'Logisch', hint: 'WENNNV(Wert; Ersatz)' },
  WENNS: { group: 'Logisch', hint: 'WENNS(Bedingung1; Wert1; Bedingung2; Wert2; …)' }
}

/** Rechnet die Zellen einer Arbeitsmappe aus. Jede Zelle nur einmal. */
export function calculator(sheets: CalcSheet[], names: { name: string; ref: string }[] = []) {
  const nameRefs = new Map(names.map((n) => [n.name.toUpperCase(), n.ref]))
  const nameTrees = new Map<string, Node>()
  const nameBusy = new Set<string>()
  const done = new Map<string, Value>()
  const busy = new Set<string>()
  const extents = new Map<number, number>()
  let here = { col: 0, row: 0 }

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
    const before = here
    here = { col, row }
    let result: Value
    try {
      result = one(evaluate(parse(raw.slice(1)), sheet))
      // Ein Bezug auf eine leere Zelle ergibt 0, wie in Excel
      if (result === null) result = 0
      if (typeof result === 'number' && !Number.isFinite(result)) result = { error: '#ZAHL!' }
    } catch (error) {
      result = { error: error instanceof Fail ? error.code : '#WERT!' }
    }
    here = before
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
      case 'name': {
        const key = node.name.toUpperCase()
        const ref = nameRefs.get(key)
        if (!ref) return fail('#NAME?')
        if (nameBusy.has(key)) return fail('#ZIRKEL!')
        let tree = nameTrees.get(key)
        if (!tree) nameTrees.set(key, (tree = parse(ref.replace(/^=/, ''))))
        nameBusy.add(key)
        try {
          return evaluate(tree, sheet)
        } finally {
          nameBusy.delete(key)
        }
      }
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
        if (name === 'WENNNV') {
          if (node.args.length < 2) fail('#WERT!')
          try {
            const first = evaluate(node.args[0], sheet)
            return isError(first) && first.error === '#NV' ? evaluate(node.args[1], sheet) : first
          } catch (error) {
            if (error instanceof Fail && error.code === '#NV') return evaluate(node.args[1], sheet)
            throw error
          }
        }
        if (name === 'WENNS') {
          if (node.args.length < 2 || node.args.length % 2) fail('#WERT!')
          for (let i = 0; i < node.args.length; i += 2) if (toBool(scalar(node.args[i]))) return evaluate(node.args[i + 1], sheet)
          return fail('#NV')
        }
        if ((name === 'ZEILE' || name === 'SPALTE') && node.args.length <= 1) {
          const first = node.args[0]
          if (first && first.kind !== 'ref') fail('#WERT!')
          const ref = first?.kind === 'ref' ? first.ref : null
          if (name === 'ZEILE') return ref ? (ref.a.row < 0 ? fail('#WERT!') : Math.min(ref.a.row, ref.b?.row ?? ref.a.row) + 1) : here.row + 1
          return ref ? Math.min(ref.a.col, ref.b?.col ?? ref.a.col) + 1 : here.col + 1
        }
        const fn = Object.hasOwn(functions, name) ? functions[name] : fail('#NAME?')
        // Die IST-Funktionen prüfen auch Fehler, die beim Ausrechnen des Arguments entstehen
        const catching = name.startsWith('IST')
        const result = fn.run(
          node.args.map((child) => {
            try {
              return evaluate(child, sheet)
            } catch (error) {
              if (catching && error instanceof Fail) return { error: error.code }
              throw error
            }
          })
        )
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
