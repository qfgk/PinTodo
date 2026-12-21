// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'solid-js/web'
import { invoke } from '@tauri-apps/api/core'
import { closeMenus } from './menus'
import { MainApp, setCurrentList, setSelId, setView } from './ui'
import * as S from './state'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(async () => {}) }))
vi.mock('./winstate', () => ({}))

const get = <T extends HTMLElement = HTMLElement>(selector: string) => {
  const el = document.querySelector<T>(selector)
  if (!el) throw new Error(`找不到 ${selector}`)
  return el
}
const fill = (selector: string, value: string) => {
  const el = get<HTMLInputElement>(selector)
  el.value = value
  el.dispatchEvent(new Event('input', { bubbles: true }))
}
const openCalendar = () => {
  const entry = Array.from(document.querySelectorAll<HTMLButtonElement>('.ctx-item'))
    .find((el) => el.textContent?.includes('选择截止日期'))
  expect(entry).toBeDefined()
  entry!.click()
}
const day = (date: string) => get(`.cal-day[aria-label="${date}"]`)
const activeDialog = '.task-overlay:not([hidden]) [role=dialog]'
const dialogButton = (selector: string) => {
  const overlays = Array.from(document.querySelectorAll<HTMLElement>('.task-overlay:not([hidden])'))
  for (const overlay of overlays.reverse()) {
    const button = overlay.querySelector<HTMLButtonElement>(selector)
    if (button) return button
  }
  throw new Error(`找不到按钮 ${selector}`)
}
const save = () => dialogButton('.tag-done-btn').click()
const cancel = () => get(`${activeDialog} .confirm-cancel`).click()

let dispose: () => void
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2027, 11, 31, 9))
  // jsdom 不计算布局，没有实现滚动 API。
  HTMLElement.prototype.scrollIntoView = vi.fn()
  S.setAll([], { lists: ['默认', '工作'] })
  setCurrentList('默认')
  setSelId(null)
  setView('list')
  dispose = render(() => <MainApp />, document.body.appendChild(document.createElement('div')))
})
afterEach(() => {
  for (const button of Array.from(document.querySelectorAll<HTMLButtonElement>('.task-overlay .confirm-cancel')).reverse()) button.click()
  closeMenus()
  dispose()
  document.body.replaceChildren()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe('事项创建与改期', () => {
  it('标题必填，取消日历保留草稿，取消新建不写入任务', () => {
    fill('.new-input', '快加草稿')
    get('.new-task-btn').click()
    fill('.task-title', '   ')
    expect(get<HTMLButtonElement>('.task-dialog .tag-done-btn').disabled).toBe(true)
    fill('.task-title', '整理资料')
    get('.task-due').click()
    day('2027/12/26').click()
    dialogButton('.date-picker-popover .new-date-actions .confirm-cancel').click()
    expect(get<HTMLInputElement>('.task-title').value).toBe('整理资料')
    expect(get('.task-due').textContent).toContain('选择日期')
    cancel()
    expect(S.tasks()).toHaveLength(0)
    expect(invoke).not.toHaveBeenCalled()
    expect(get<HTMLInputElement>('.new-input').value).toBe('快加草稿')
  })

  it('可选跨年周末和时间，创建时一次保存全部字段并切换到目标清单', async () => {
    get('.new-task-btn').click()
    fill('.task-title', '  项目周报  ')
    fill('.task-pair select', '工作')
    fill('.task-pair label:nth-child(2) select', '1')
    fill('input[placeholder*="标签"]', '工作，#项目 工作')
    fill('.task-fields textarea', '第一行\n第二行')
    get('.task-due').click()
    expect(get<HTMLInputElement>('input[type=time]').value).toBe('17:30')
    get('[title="下个月"]').click()
    expect(document.querySelectorAll('.cal-pad')).toHaveLength(5)
    day('2028/01/01').click()
    fill('.new-date-actions input[type=time]', '09:05')
    dialogButton('.date-picker-popover .tag-done-btn').click()
    expect(get('.task-due').textContent).toContain('2028/01/01 09:05')
    expect(S.tasks()).toHaveLength(0)
    expect(get<HTMLSelectElement>('.schedule select').disabled).toBe(false)
    fill('.schedule select', 'weekly')
    expect(dialogButton('.tag-done-btn').textContent).toBe('创建')
    save()
    expect(S.tasks()).toHaveLength(1)
    expect(S.tasks()[0]).toMatchObject({
      t: '项目周报', list: '工作', d: false, pri: 1, tags: ['#工作', '#项目'],
      notes: '第一行\n第二行', due: new Date(2028, 0, 1, 9, 5).getTime(), recur: 'weekly',
    })
    expect(get('.list-name').textContent).toBe('工作')
    expect(get('.row.sel').textContent).toContain('项目周报')
    expect(vi.mocked(invoke).mock.calls.filter(([cmd]) => cmd === 'save_tasks')).toHaveLength(1)
  })

  it('右键为无截止事项选日历，日期标签可再次改期、取消、清除；保留工作日快捷项', () => {
    get('.new-task-btn').click()
    fill('.task-title', '核对清单')
    save()
    expect(S.tasks()[0].due).toBeNull()
    get('.row').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }))
    expect(document.querySelectorAll('.ctx-weekday')).toHaveLength(5)
    openCalendar()
    get('[title="下个月"]').click()
    get('[title="下个月"]').click()
    day('2028/02/29').click()
    fill('input[type=time]', '00:12')
    expect(S.tasks()[0].due).toBeNull()
    save()
    const due = new Date(2028, 1, 29, 0, 12).getTime()
    expect(S.tasks()[0].due).toBe(due)
    get('.row .due').click()
    openCalendar()
    expect(day('2028/02/29').classList.contains('sel')).toBe(true)
    expect(get<HTMLInputElement>('input[type=time]').value).toBe('00:12')
    get('.cal-today').click()
    cancel()
    expect(S.tasks()[0].due).toBe(due)
    get('.row .due').click()
    openCalendar()
    get('.task-dialog-acts .clear-done').click()
    expect(S.tasks()[0].due).toBeNull()
  })

  it('回车快加、工作日 17:30 和历史完成数仍然有效', () => {
    fill('.new-input', '快加测试 #工作')
    get('.new-input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    get('.row').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }))
    get('.ctx-weekday').click()
    expect(S.tasks()[0].due).toBe(new Date(2027, 11, 31, 17, 30).getTime())
    get('.row .check').click()
    setView('history')
    expect(get('.cal-sum').textContent).toBe('完成 1')
    expect(get('.cal-day.sel .cal-cnt').textContent).toBe('1')
  })
})
