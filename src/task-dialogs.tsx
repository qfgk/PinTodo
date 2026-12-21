import { createMemo, createSignal, For, Show, onMount, onCleanup, type JSX } from 'solid-js'
import { SVG } from './icons'
import type { Task } from './types'

const pad = (n: number) => String(n).padStart(2, '0')
const timeText = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
const dateText = (d: Date) => `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`

// 与历史日历共用，周一开头。按本地日历生成零点，不把日期字符串当成 UTC。
export function MonthGrid(props: {
  year: number; month: number; selected: number | null
  counts?: Map<number, number>; onSelect(day: number): void
}) {
  const today = new Date().setHours(0, 0, 0, 0)
  const cells = createMemo(() => {
    const { year, month } = props
    const offset = (new Date(year, month, 1).getDay() + 6) % 7
    const days = new Date(year, month + 1, 0).getDate()
    return Array.from({ length: offset + days }, (_, i) =>
      i < offset ? null : new Date(year, month, i - offset + 1))
  })
  return (
    <>
      <div class="cal-wk">
        <span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span>
      </div>
      <div class="cal-grid">
        <For each={cells()}>{(day) => {
          if (!day) return <span class="cal-pad" />
          const ts = day.getTime()
          const count = () => props.counts?.get(ts) ?? 0
          return (
            <button type="button" class="cal-day" aria-label={dateText(day)} aria-pressed={ts === props.selected}
              classList={{ today: ts === today, sel: ts === props.selected, has: count() > 0 }}
              onClick={() => props.onSelect(ts)}>
              <span class="cal-num">{day.getDate()}</span>
              <Show when={count() > 0}><span class="cal-cnt">{count() > 9 ? '9+' : count()}</span></Show>
            </button>
          )
        }}</For>
      </div>
    </>
  )
}

function TaskDialog(props: {
  title: string; icon: string; submit: string; disabled?: boolean; inactive?: boolean
  children: JSX.Element; onClose(): void; onSubmit(): void; onClear?(): void
}) {
  let dialog!: HTMLElement
  const opener = document.activeElement
  onMount(() => {
    dialog.querySelector<HTMLElement>('.task-title, .cal-day.sel')?.focus({ preventScroll: true })
  })
  onCleanup(() => queueMicrotask(() => {
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
  }))
  const submit = () => {
    if (!props.disabled) props.onSubmit()
  }
  return (
    <div class="task-overlay" hidden={props.inactive}>
      <section ref={dialog} class="task-dialog" role="dialog" aria-modal="true" aria-label={props.title}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); props.onClose() }
          if (e.key === 'Enter' && !e.isComposing && e.target instanceof HTMLInputElement && e.target.type !== 'time') {
            e.preventDefault()
            submit()
          }
        }}>
        <header class="task-dialog-head">
          <span innerHTML={props.icon} />{props.title}
          <button type="button" class="ib" aria-label="关闭" title="关闭 (Esc)" onClick={props.onClose} innerHTML={SVG.close} />
        </header>
        <div class="task-fields">{props.children}</div>
        <footer class="task-dialog-acts">
          <Show when={props.onClear}>
            <button class="clear-done danger-btn" type="button" onClick={() => props.onClear?.()}>清除截止</button>
          </Show>
          <button class="confirm-cancel" type="button" onClick={props.onClose}>取消</button>
          <button class="tag-done-btn" type="button" disabled={props.disabled || props.inactive} onClick={submit}>{props.submit}</button>
        </footer>
      </section>
    </div>
  )
}

export function DueDialog(props: {
  due: number | null; onApply(due: number | null): void; onClose(): void
}) {
  const initial = new Date(props.due ?? Date.now())
  const [day, setDay] = createSignal(new Date(initial).setHours(0, 0, 0, 0))
  const [month, setMonth] = createSignal(initial)
  const [time, setTime] = createSignal(props.due == null ? '17:30' : timeText(initial))
  const step = (delta: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1))
  const jumpToday = () => {
    const now = new Date()
    setMonth(now)
    setDay(now.setHours(0, 0, 0, 0))
  }
  const apply = () => {
    const [h, m] = time().split(':').map(Number)
    props.onApply(new Date(day()).setHours(h, m, 0, 0))
  }
  return (
    <TaskDialog title="选择截止日期" icon={SVG.cal} submit="确定" disabled={!time()}
      onClose={props.onClose} onSubmit={apply} onClear={props.due == null ? undefined : () => props.onApply(null)}>
      <div class="cal-head">
        <button type="button" class="ib cal-nav" title="上个月" onClick={() => step(-1)} innerHTML={SVG.chevL} />
        <span class="cal-title" aria-live="polite">{month().getFullYear()}年 {month().getMonth() + 1}月</span>
        <button type="button" class="ib cal-nav" title="下个月" onClick={() => step(1)} innerHTML={SVG.chevR} />
        <button type="button" class="cal-today" onClick={jumpToday}>今天</button>
      </div>
      <MonthGrid year={month().getFullYear()} month={month().getMonth()} selected={day()} onSelect={setDay} />
      <label class="due-summary">
        <span>{dateText(new Date(day()))}</span>
        <input aria-label="截止时间" type="time" required value={time()} onInput={(e) => setTime(e.currentTarget.value)} />
      </label>
    </TaskDialog>
  )
}

export type NewTask = Omit<Task, 'id' | 'createdAt' | 'doneAt'>

export function NewTaskDialog(props: {
  list: string; lists: string[]; onCreate(task: NewTask): void; onClose(): void
}) {
  const [title, setTitle] = createSignal('')
  const [due, setDue] = createSignal<number | null>(null)
  const [picking, setPicking] = createSignal(false)
  const [month, setMonth] = createSignal(new Date())
  const [time, setTime] = createSignal('17:30')
  const [pickerDraft, setPickerDraft] = createSignal<number | null>(null)
  const dueText = createMemo(() => {
    const ts = due()
    return ts == null ? '选择日期和时间' : `${dateText(new Date(ts))} ${time()}`
  })
  const openPicker = () => {
    setTime(due() == null ? '17:30' : timeText(new Date(due()!)))
    setPickerDraft(due())
    setMonth(new Date(due() ?? Date.now()))
    setPicking(true)
  }
  let list!: HTMLSelectElement, pri!: HTMLSelectElement, recur!: HTMLSelectElement
  let tags!: HTMLInputElement, notes!: HTMLTextAreaElement
  const submit = () => {
    const names = tags.value.split(/[\s#,，;；]+/).filter(Boolean).map((tag) => '#' + tag)
    const [h, m] = time().split(':').map(Number)
    const dueAt = due() == null ? null : new Date(due()!).setHours(h, m, 0, 0)
    props.onCreate({
      t: title().trim(), d: false, list: list.value, pri: Number(pri.value), due: dueAt,
      recur: dueAt == null ? null : (recur.value || null) as Task['recur'],
      tags: [...new Set(names)], notes: notes.value.trim() || null,
    })
  }
  return (
    <>
      <TaskDialog title="新建事项" icon={SVG.plus} submit="创建"
        disabled={!title().trim()} onClose={props.onClose} onSubmit={submit}>
        <label>事项标题
          <input class="task-title" required placeholder="要做什么？" onInput={(e) => setTitle(e.currentTarget.value)} />
        </label>
        <div class="task-pair">
          <label>所属清单
            <select ref={list}>
              <For each={props.lists}>{(name) => <option value={name} selected={name === props.list}>{name}</option>}</For>
            </select>
          </label>
          <label>优先级
            <select ref={pri}>
              <option value="0">无优先级</option><option value="1">高</option><option value="2">中</option><option value="3">低</option>
            </select>
          </label>
        </div>
        <div class="task-pair schedule">
          <label>截止日期
            <div class="new-due-control">
            <button type="button" class="task-due" aria-haspopup="dialog" aria-expanded={picking()} onClick={() => picking() ? setPicking(false) : openPicker()}>
              <span innerHTML={SVG.cal} />{dueText()}
            </button>
            <Show when={picking()}>
              <section class="date-picker-popover" role="dialog" aria-label="选择截止日期" onKeyDown={(e) => {
                if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setPicking(false) }
              }}>
                <div class="cal-head">
                  <button type="button" class="ib cal-nav" title="上个月" onClick={() => setMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))} innerHTML={SVG.chevL} />
                  <span class="cal-title">{month().getFullYear()}年 {month().getMonth() + 1}月</span>
                  <button type="button" class="ib cal-nav" title="下个月" onClick={() => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))} innerHTML={SVG.chevR} />
                  <button type="button" class="cal-today" onClick={() => {
    const now = new Date()
    setMonth(now)
    setPickerDraft(now.setHours(17, 30, 0, 0))
                  }}>今天</button>
                </div>
                <MonthGrid year={month().getFullYear()} month={month().getMonth()} selected={pickerDraft() == null ? null : new Date(pickerDraft()!).setHours(0, 0, 0, 0)} onSelect={(selected) => {
                  const [h, m] = time().split(':').map(Number)
                  setPickerDraft(new Date(selected).setHours(h, m, 0, 0))
                }} />
                <div class="new-date-actions">
                  <label>截止时间<input aria-label="截止时间" type="time" value={time()} onInput={(e) => {
                    const val = e.currentTarget.value
                    setTime(val)
                    const [h, m] = val.split(':').map(Number)
                    if (pickerDraft() != null && Number.isFinite(h) && Number.isFinite(m)) setPickerDraft(new Date(pickerDraft()!).setHours(h, m, 0, 0))
                  }} /></label>
                  <button type="button" class="confirm-cancel" onClick={() => { setPickerDraft(null); setTime('17:30') }}>清除</button>
                  <button type="button" class="confirm-cancel" onClick={() => { setPickerDraft(due()); setPicking(false) }}>取消</button>
                  <button type="button" class="tag-done-btn" disabled={pickerDraft() == null} onClick={() => { setDue(pickerDraft()); setPicking(false) }}>确定</button>
                </div>
              </section>
            </Show>
            </div>
          </label>
          <label>重复
            <select ref={recur} disabled={due() == null} title={due() == null ? '请先选择截止日期' : '完成后自动生成下一期'}>
              <option value="">不重复</option><option value="daily">每天</option><option value="weekly">每周</option><option value="monthly">每月</option>
            </select>
          </label>
        </div>
        <label>标签
          <input ref={tags} placeholder="多个标签用空格或逗号分隔" />
        </label>
        <label>描述
          <textarea ref={notes} rows="2" placeholder="补充说明（可选）" />
        </label>
      </TaskDialog>
    </>
  )
}
