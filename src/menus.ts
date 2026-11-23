// 轻量弹出菜单：条目 / 分隔线 / 单选 / 日期选择行
import { h } from './icons'

export interface MenuEntry {
  label?: string
  action?: (value?: number) => void
  sep?: boolean
  checked?: boolean
  radio?: boolean
  danger?: boolean
  icon?: string
  datetime?: number | null // 显示日期选择行
}

let openMenu: HTMLElement | null = null

/** 截止星期选项：周一~周五共 5 个，从今天的星期排起（周末从下周一排起），统一 17:30。
 *  纯函数，便于单测。offset 为距今天的天数。 */
export function weekdayDueOptions(now: Date): { w: number; offset: number; ts: number }[] {
  const dow = now.getDay() // 0 周日 … 6 周六
  const isWeekday = dow >= 1 && dow <= 5
  const startW = isWeekday ? dow : 1
  const baseOff = isWeekday ? 0 : (1 - dow + 7) % 7 // 周末：距下周一的天数
  const out: { w: number; offset: number; ts: number }[] = []
  for (let i = 0; i < 5; i++) {
    const w = ((startW - 1 + i) % 5) + 1
    const offset = isWeekday ? (w - dow + 7) % 7 : baseOff + (w - 1)
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 17, 30, 0, 0)
    out.push({ w, offset, ts: d.getTime() })
  }
  return out
}

export function closeMenus() {
  if (openMenu) {
    openMenu.remove()
    openMenu = null
    document.removeEventListener('pointerdown', onDocDown, true)
  }
}

function onDocDown(e: Event) {
  if (openMenu && !openMenu.contains(e.target as Node)) closeMenus()
}

export function popupMenu(entries: MenuEntry[], x: number, y: number) {
  closeMenus()
  const m = h('div', 'ctx-menu')
  for (const ent of entries) {
    if (ent.sep) {
      m.appendChild(h('div', 'ctx-sep'))
      continue
    }
    if (ent.datetime !== undefined) {
      // 星期选择：周一~周五，从今天的星期排起（周末则从下周一排起），统一 17:30
      const row = h('div', 'ctx-weekdays')
      const head = h('div', 'ctx-weekdays-head')
      head.appendChild(h('span', 'ctx-label', ent.label ?? '选择星期'))
      head.appendChild(h('span', 'ctx-weekdays-hint', '默认 17:30'))
      row.appendChild(head)
      const chips = h('div', 'ctx-weekday-chips')
      const now = new Date()
      const mondayOf = (t: number) => {
        const d = new Date(t)
        d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
        d.setHours(0, 0, 0, 0)
        return d.getTime()
      }
      const thisMonday = mondayOf(now.getTime())
      const names = ['周一', '周二', '周三', '周四', '周五']
      for (const opt of weekdayDueOptions(now)) {
        const d = new Date(opt.ts)
        const b = h('button', 'ctx-weekday')
        if (ent.datetime != null && mondayOf(ent.datetime) === mondayOf(opt.ts) && new Date(ent.datetime).getDay() === opt.w) {
          b.classList.add('on')
        }
        b.appendChild(h('span', 'ctx-weekday-name', names[opt.w - 1]))
        const tag = opt.offset === 0 ? '今天' : mondayOf(opt.ts) > thisMonday ? '下周' : ''
        b.appendChild(h('span', 'ctx-weekday-date', `${d.getMonth() + 1}/${d.getDate()}${tag ? ' ' + tag : ''}`))
        b.title = `${names[opt.w - 1]} ${d.getMonth() + 1}月${d.getDate()}日 17:30`
        b.addEventListener('click', () => {
          closeMenus()
          ent.action?.(opt.ts)
        })
        chips.appendChild(b)
      }
      row.appendChild(chips)
      m.appendChild(row)
      continue
    }
    const b = h('button', 'ctx-item' + (ent.danger ? ' danger' : ''))
    if (ent.checked) {
      b.appendChild(h('span', 'ctx-dot' + (ent.radio ? ' radio' : ''), '✓'))
    } else if (ent.icon) {
      // 图标是内联 SVG 字符串，必须走 innerHTML（textContent 会把 SVG 源码当文本显示出来）
      const ico = h('span', 'ctx-dot icon')
      ico.innerHTML = ent.icon
      b.appendChild(ico)
    } else {
      b.appendChild(h('span', 'ctx-dot', ''))
    }
    b.appendChild(h('span', '', ent.label ?? ''))
    b.addEventListener('click', () => {
      closeMenus()
      ent.action?.()
    })
    m.appendChild(b)
  }
  document.body.appendChild(m)
  // 定位：越界翻转
  const r = m.getBoundingClientRect()
  const vw = window.innerWidth
  const vh = window.innerHeight
  if (x + r.width > vw - 8) x = Math.max(8, vw - r.width - 8)
  if (y + r.height > vh - 8) y = Math.max(8, y - r.height - 4)
  m.style.left = x + 'px'
  m.style.top = y + 'px'
  m.classList.add('show')
  openMenu = m
  document.addEventListener('pointerdown', onDocDown, true)
}
