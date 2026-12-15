/*
 * Zero-dependency interactive CLI toolkit for dsh-agent-pack.
 *
 * Why a dedicated module:
 *  - Interactive flows (branded banner, numbered steps, defaults, confirmations, summaries)
 *    must never leak into non-TTY / --yes / --json runs, where stdout has to stay pure JSON.
 *  - Symbols are text-based ([x] / > / ✓ / !) so state never depends on color; NO_COLOR is respected.
 *  - Ctrl+C cancels cleanly with an explicit message and exit code 130 instead of a stack trace.
 */
import readline from 'node:readline'
import { PACK_VERSION } from './paths.js'

export const AUTHOR = {
  name: '鸿枫 / hongmaple',
  website: 'https://scale-os.hongmaple.top/',
  project: 'https://hongmaple0820.github.io/dsh-plugin-pack/',
  license: 'DSH Plugin Pack Community License v2.0（制品免费，含商业使用）',
}

export const SYMBOLS = {
  ok: '✓',
  warn: '!',
  error: '✗',
  step: '>',
  dot: '·',
  checked: '[x]',
  unchecked: '[ ]',
  arrow: '→',
}

export class CliCancelError extends Error {
  constructor(message = '已取消操作，未修改任何文件。') {
    super(message)
    this.name = 'CliCancelError'
    this.code = 130
  }
}

/**
 * Returns true only when stdin/stdout are both TTYs and the caller did not opt out
 * of interaction via --json, --yes or --no-interactive. Scripts, CI pipes and JSON
 * consumers therefore always receive machine-readable output.
 */
export function isInteractive({ flags = {}, stdin = process.stdin, stdout = process.stdout, env = process.env } = {}) {
  if (!stdin?.isTTY || !stdout?.isTTY) return false
  if (flags.json || flags.yes || flags['no-interactive'] || flags.y) return false
  if (env?.CI && env?.DSH_AGENT_PACK_FORCE_TTY !== '1') return false
  return true
}

export function createCliUi({
  flags = {},
  version = PACK_VERSION,
  stdout = process.stdout,
  stderr = process.stderr,
  stdin = process.stdin,
  env = process.env,
} = {}) {
  const colorEnabled = Boolean(stdout?.isTTY) && !env?.NO_COLOR && env?.TERM !== 'dumb'
  const paint = (code, text) => (colorEnabled ? `\x1b[${code}m${text}\x1b[0m` : String(text))
  const bold = (s) => paint('1', s)
  const dim = (s) => paint('2', s)
  const accent = (s) => paint('36', s)
  const okColor = (s) => paint('32', s)
  const warnColor = (s) => paint('33', s)
  const errColor = (s) => paint('31', s)

  let rl = null
  let pending = null

  function ensureRl() {
    if (rl) return rl
    rl = readline.createInterface({ input: stdin, output: stdout, terminal: true })
    rl.on('SIGINT', () => {
      stdout.write('\n')
      const err = new CliCancelError()
      if (pending) {
        const p = pending
        pending = null
        p.reject(err)
      }
      close()
    })
    rl.on('close', () => {
      if (pending) {
        const p = pending
        pending = null
        p.reject(new CliCancelError('输入已结束，已取消操作。'))
      }
    })
    return rl
  }

  function close() {
    if (rl) {
      const r = rl
      rl = null
      try { r.close() } catch { /* already closed */ }
    }
  }

  function ask(promptText) {
    return new Promise((resolve, reject) => {
      const r = ensureRl()
      pending = { resolve, reject }
      r.question(promptText, (answer) => {
        if (!pending) return
        pending = null
        resolve(answer)
      })
    })
  }

  function write(line = '') {
    stdout.write(`${line}\n`)
  }

  function banner({ command } = {}) {
    const rule = '─'.repeat(64)
    write(dim(rule))
    write(`  ${bold('DSH Agent Pack')} ${accent(`v${version}`)}${command ? dim(`  ·  ${command}`) : ''}`)
    write(`  ${dim('Multi-Agent 统一插件运行时 · 一次接入 12 个宿主')}`)
    write(`  作者：${bold(AUTHOR.name)}  官网：${AUTHOR.website}`)
    write(`  项目：${AUTHOR.project}`)
    write(`  协议：${AUTHOR.license}`)
    write(dim(rule))
  }

  function stepHeader(step, total, title) {
    write('')
    write(`${accent(`[${step}/${total}]`)} ${bold(title)}`)
  }

  function info(text) { write(`  ${dim(SYMBOLS.dot)} ${text}`) }
  function ok(text) { write(`  ${okColor(SYMBOLS.ok)} ${text}`) }
  function warn(text) { write(`  ${warnColor(SYMBOLS.warn)} ${text}`) }
  function error(text) { write(`  ${errColor(SYMBOLS.error)} ${text}`) }
  function progress(text) { write(`  ${accent(SYMBOLS.step)} ${text}`) }

  function renderOptions(options, { defaultValues = [], multi = false } = {}) {
    const defaults = new Set(defaultValues)
    options.forEach((opt, idx) => {
      const isDefault = defaults.has(opt.value)
      const mark = multi ? (isDefault ? SYMBOLS.checked : SYMBOLS.unchecked) : `${idx + 1}.`
      const label = multi ? `${idx + 1}. ${opt.label}` : opt.label
      const tags = []
      if (opt.detected) tags.push('已检测')
      if (opt.installed) tags.push('已安装')
      if (opt.hint) tags.push(opt.hint)
      if (isDefault) tags.push('默认')
      const suffix = tags.length > 0 ? dim(`  (${tags.join(' · ')})`) : ''
      write(`  ${mark} ${label}${opt.desc ? dim(` — ${opt.desc}`) : ''}${suffix}`)
    })
  }

  async function select({ step, total, title, options, defaultIndex = 0, hint }) {
    if (!Array.isArray(options) || options.length === 0) throw new Error('select() requires at least one option')
    const safeDefault = Math.min(Math.max(0, defaultIndex), options.length - 1)
    if (step) stepHeader(step, total, title)
    else write(bold(title))
    if (hint) info(hint)
    renderOptions(options, { defaultValues: [options[safeDefault].value] })
    for (;;) {
      const raw = (await ask(`  ${accent('请选择')} [1-${options.length}，回车=默认 ${safeDefault + 1}]: `)).trim()
      if (!raw) return options[safeDefault].value
      if (/^\d+$/.test(raw)) {
        const n = Number(raw)
        if (n >= 1 && n <= options.length) return options[n - 1].value
      }
      warn(`无效输入 "${raw}"，请输入 1-${options.length} 的编号，或直接回车使用默认项。`)
    }
  }

  async function multiSelect({ step, total, title, options, defaults = [], hint }) {
    if (!Array.isArray(options) || options.length === 0) throw new Error('multiSelect() requires at least one option')
    const defaultValues = defaults.filter((v) => options.some((o) => o.value === v))
    const fallback = defaultValues.length > 0 ? defaultValues : [options[0].value]
    if (step) stepHeader(step, total, title)
    else write(bold(title))
    info(hint || '输入编号并用逗号分隔（如 1,3）；输入 a 选择全部；直接回车使用默认已选项。')
    renderOptions(options, { defaultValues: fallback, multi: true })
    for (;;) {
      const raw = (await ask(`  ${accent('请选择')} [回车=默认 ${fallback.length} 项]: `)).trim()
      if (!raw) return [...fallback]
      if (/^a(ll)?$/i.test(raw)) return options.map((o) => o.value)
      const parts = raw.split(/[\s,，]+/).filter(Boolean)
      const picked = []
      let invalid = false
      for (const part of parts) {
        if (!/^\d+$/.test(part)) { invalid = true; break }
        const n = Number(part)
        if (n < 1 || n > options.length) { invalid = true; break }
        const value = options[n - 1].value
        if (!picked.includes(value)) picked.push(value)
      }
      if (!invalid && picked.length > 0) return picked
      warn(`无效输入 "${raw}"，请输入 1-${options.length} 的编号（逗号分隔）或 a 全选。`)
    }
  }

  async function confirm(message, defaultYes = true) {
    const suffix = defaultYes ? '[Y/n]' : '[y/N]'
    for (;;) {
      const raw = (await ask(`  ${accent('?')} ${message} ${bold(suffix)}: `)).trim().toLowerCase()
      if (!raw) return defaultYes
      if (['y', 'yes', '是'].includes(raw)) return true
      if (['n', 'no', '否'].includes(raw)) return false
      warn('请输入 y 或 n（直接回车使用默认项）。')
    }
  }

  async function text({ step, total, title, message, defaultValue = '', validate }) {
    if (step) stepHeader(step, total, title)
    if (message) write(`  ${message}`)
    for (;;) {
      const raw = await ask(`  ${accent('输入')} ${defaultValue ? `[回车=${defaultValue}]` : ''}: `)
      const value = raw.trim() || defaultValue
      if (!value) {
        warn('输入不能为空，请重新输入。')
        continue
      }
      if (typeof validate === 'function') {
        const problem = validate(value)
        if (problem) {
          warn(problem)
          continue
        }
      }
      return value
    }
  }

  function summary(title, rows) {
    write('')
    write(`  ${bold(title)}`)
    for (const row of rows) {
      const value = row.value === undefined || row.value === null || row.value === '' ? '-' : String(row.value)
      write(`    ${dim(`${row.label}:`)} ${value}`)
    }
  }

  function result({ title = '执行结果', done = [], skipped = [], warnings = [], errors = [], next = [] }) {
    write('')
    write(dim('─'.repeat(64)))
    write(`  ${bold(title)}`)
    for (const item of done) write(`  ${okColor(SYMBOLS.ok)} ${item}`)
    for (const item of skipped) write(`  ${dim(SYMBOLS.dot)} ${item}`)
    for (const item of warnings) write(`  ${warnColor(SYMBOLS.warn)} ${item}`)
    for (const item of errors) write(`  ${errColor(SYMBOLS.error)} ${item}`)
    if (done.length + skipped.length + warnings.length + errors.length === 0) {
      write(`  ${dim('没有需要变更的内容。')}`)
    }
    if (next.length > 0) {
      write('')
      write(`  ${bold('下一步命令')}`)
      for (const cmd of next) write(`    ${accent('$')} ${cmd}`)
    }
    write(`  ${dim(`作者：${AUTHOR.name} · ${AUTHOR.website}`)}`)
    write(dim('─'.repeat(64)))
  }

  function cancelled(message = '已取消操作，未修改任何文件。') {
    stderr.write(`${warnColor(SYMBOLS.warn)} ${message}\n`)
  }

  return {
    interactive: isInteractive({ flags, stdin, stdout, env }),
    colorEnabled,
    banner,
    stepHeader,
    info,
    ok,
    warn,
    error,
    progress,
    select,
    multiSelect,
    confirm,
    text,
    summary,
    result,
    cancelled,
    close,
    write,
  }
}
