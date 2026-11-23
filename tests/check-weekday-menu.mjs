// 截止星期选择器 UI 实测：加任务 → 打开截止菜单 → 截图 → 点 chip 验证 17:30 → 清理
import { spawn, execSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const EXE = join(process.cwd(), 'src-tauri/target/release/todo.exe')
const PORT = 9231
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

class CDP {
  constructor(url) {
    this.ws = new WebSocket(url); this.id = 0; this.pending = new Map()
    this.ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data)
      if (m.id && this.pending.has(m.id)) { const { resolve, reject } = this.pending.get(m.id); this.pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result) }
    })
  }
  async ready() { if (this.ws.readyState === 1) return; await new Promise((r, j) => { this.ws.addEventListener('open', r, { once: true }); this.ws.addEventListener('error', j, { once: true }) }) }
  send(method, params = {}) { const id = ++this.id; return new Promise((resolve, reject) => { this.pending.set(id, { resolve, reject }); this.ws.send(JSON.stringify({ id, method, params })) }) }
  close() { this.ws.close() }
}
async function evalIn(p, expr) {
  await p.ready()
  const r = await p.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text))
  return r.result?.value
}

try { execSync('taskkill /IM todo.exe /F', { stdio: 'ignore' }) } catch {}
await sleep(800)
const proc = spawn(EXE, [], { env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}` }, stdio: 'ignore' })
let page = null
try {
  for (let i = 0; i < 50 && !page; i++) {
    await sleep(300)
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
      for (const t of list.filter((t) => t.type === 'page')) {
        try {
          const c = new CDP(t.webSocketDebuggerUrl); await c.ready()
          const has = await c.send('Runtime.evaluate', { expression: 'typeof window.__pintodo', returnByValue: true })
          if (has.result?.value === 'object') { page = c; break }
          c.close()
        } catch {}
      }
    } catch {}
  }
  if (!page) throw new Error('CDP 连接失败')
  await evalIn(page, 'window.__pintodo.booted?.()')
  await sleep(800)

  // 加一条带截止的测试任务
  await evalIn(page, `(() => {
    const inp = document.querySelector('.new-input')
    inp.value = '星期选择器测试 明天17:30'
    inp.dispatchEvent(new Event('input', { bubbles: true }))
    inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    return true
  })()`)
  await sleep(600)

  // 打开该任务的截止快捷菜单（点 .due chip）
  const opened = await evalIn(page, `(() => {
    const rows = [...document.querySelectorAll('.row')]
    const row = rows.find(r => r.textContent.includes('星期选择器测试'))
    if (!row) return 'no-row'
    const due = row.querySelector('.due')
    if (!due) return 'no-due-chip'
    due.click()
    return 'ok'
  })()`)
  console.log('打开截止菜单:', opened)
  await sleep(400)

  const chips = await evalIn(page, `[...document.querySelectorAll('.ctx-weekday')].map(b => b.textContent)`)
  console.log('星期 chips:', JSON.stringify(chips))
  const hint = await evalIn(page, `document.querySelector('.ctx-weekdays-hint')?.textContent`)
  console.log('默认时间提示:', hint)

  const shot = await page.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(__dirname, 'weekday-menu.png'), Buffer.from(shot.data, 'base64'))
  console.log('截图: tests/weekday-menu.png')

  // 点第一个 chip（应为今天或下周一），验证 due 变为 17:30
  await evalIn(page, `document.querySelector('.ctx-weekday')?.click()`)
  await sleep(500)
  const dueText = await evalIn(page, `(() => {
    const rows = [...document.querySelectorAll('.row')]
    const row = rows.find(r => r.textContent.includes('星期选择器测试'))
    return row?.querySelector('.due')?.textContent
  })()`)
  console.log('点击后 due 标签:', dueText, /17:30/.test(dueText || '') ? '✓ 17:30' : '✗')

  // 清理：右键任务 → 删除
  await evalIn(page, `(() => {
    const rows = [...document.querySelectorAll('.row')]
    const row = rows.find(r => r.textContent.includes('星期选择器测试'))
    row?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 200, clientY: 200 }))
    return true
  })()`)
  await sleep(300)
  const del = await evalIn(page, `(() => {
    const b = [...document.querySelectorAll('.ctx-item')].find(x => x.textContent.trim() === '删除')
    if (!b) return 'no-delete-item'
    b.click()
    return 'confirm-opened'
  })()`)
  console.log('清理测试任务:', del)
  if (del === 'confirm-opened') {
    await sleep(300)
    await evalIn(page, `document.querySelector('.confirm-del')?.click()`)
    await sleep(300)
    console.log('已确认删除（进回收站）')
  }
} finally {
  page?.close()
  proc.kill()
  await sleep(300)
  try { execSync('taskkill /IM todo.exe /F', { stdio: 'ignore' }) } catch {}
}
