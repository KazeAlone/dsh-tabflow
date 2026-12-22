import { useId, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { Predict, Status } from './engine.js'
import { Diagnostics } from './diagnostics.js'
import type { Settings, Model } from './settings.js'
import type { Directory } from './view.js'
import { style } from './style.js'

declare const __TABFLOW_VERSION__: string

interface Props {
  options: Settings
  change(patch: Partial<Settings>): void
  status: Status
  directory: Directory
  button: RefObject<HTMLButtonElement | null>
  open: boolean
  setOpen(value: boolean): void
  load(): void
  predict: Predict
  canTestDisplay: boolean
  testDisplay(): void
}

function Switch({ label, on, toggle, disabled }: {
  label: string; on: boolean; toggle(): void; disabled?: boolean
}) {
  return <button type="button" className="tf-switch" role="switch" aria-label={label} disabled={disabled}
    aria-checked={on} onClick={toggle} />
}

function Mark() {
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 7h7.5a6 6 0 0 1 6 6v4m-4-4 4 4 4-4M4 12h4m-4 5h2" />
    <path d="M18.5 2v6M15.5 5h6" />
  </svg>
}

const idOf = (route: Model) => JSON.stringify([route.provider, route.model])

// A manual shortcut deserves a visible answer even when the mouse is idle.
// The non-interactive popover stays outside the editable area and never takes focus.
function ShortcutNotice({ button, status }: Pick<Props, 'button' | 'status'>) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const tip = ref.current!
    const anchor = button.current!
    const card = anchor.closest('[data-composer-card]') ?? anchor
    function position() {
      const bounds = card.getBoundingClientRect()
      const center = anchor.getBoundingClientRect()
      const { width, height } = tip.getBoundingClientRect()
      const zoom = tip.currentCSSZoom || 1
      const x = Math.max(8, Math.min(innerWidth - width - 8, center.left + (center.width - width) / 2))
      const y = bounds.top > height + 16 ? bounds.top - height - 8 : Math.min(innerHeight - height - 8, bounds.bottom + 8)
      tip.style.left = x / zoom + 'px'
      tip.style.top = Math.max(8, y) / zoom + 'px'
    }
    tip.showPopover()
    position()
    const observer = new ResizeObserver(position)
    observer.observe(card)
    observer.observe(tip)
    window.addEventListener('resize', position)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', position)
      tip.hidePopover()
    }
  }, [button])
  return <div ref={ref} popover="manual" className="tf-flash" role="status" aria-atomic="true"
    data-warning={!!status.feedback?.warning}>
    <Mark />
    {status.loading ? <>正在补全…<kbd>Esc</kbd> 取消</> : status.feedback?.title}
  </div>
}

export function Panel({ button, options, status, change, directory, load, open, setOpen,
  predict, canTestDisplay, testDisplay }: Props) {
  const id = useId()
  const panel = useRef<HTMLDivElement>(null)
  const [detail, setDetail] = useState(false)
  const [checking, setChecking] = useState(false)
  const { enabled, inline, next, showKey, context, model, delay, opacity } = options
  const route = model ?? directory.current
  const known = directory.groups.some(g => g.id === model?.provider && g.models.some(m => m.id === model.model))
  const warning = status.notice && status.feedback?.warning
  const result = status.feedback?.warning && !warning ? '上次提示 · ' + status.feedback.title : status.feedback?.title
  const label = enabled ? (status.loading ? '正在补全' : result ?? '已开启') : '点击开启输入补全'
  const info = status.loading ? '正在补全…' : result ?? (status.accepted
    ? '本次已少打 ' + status.accepted + ' 个字'
    : inline || next ? '建议只写入草稿，不会自动发送' : '手动模式 · 按 Alt + / 请求补全')
  useLayoutEffect(() => {
    if (!open) return
    const box = panel.current!
    const anchor = button.current!
    function position() {
      const rect = anchor.getBoundingClientRect()
      const card = anchor.closest('[data-composer-card]')?.getBoundingClientRect() ?? rect
      const edge = card.top > 338 ? card.top : rect.top
      const above = edge > innerHeight - rect.bottom
      const room = Math.max(edge, innerHeight - rect.bottom)
      const top = Math.max(8, edge - box.offsetHeight - 12)
      box.style.maxHeight = Math.max(Math.min(innerHeight - 16, 270), room - 22) + 'px'
      box.style.left = Math.max(8, Math.min(innerWidth - box.offsetWidth - 8, rect.right - box.offsetWidth + 28)) + 'px'
      box.style.top = (above ? top : Math.min(innerHeight - box.offsetHeight - 8, rect.bottom + 10)) + 'px'
    }
    position()
    const observer = new ResizeObserver(position)
    observer.observe(box)
    window.addEventListener('resize', position)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', position)
    }
  }, [open, button])

  return <>
    <style>{style}</style>
    <button ref={button} type="button" className="tf-trigger" popoverTarget={id}
      data-state={!enabled ? 'off' : status.loading ? 'loading' : warning ? 'notice' : 'on'}
      aria-busy={!!status.loading}
      title={'TabFlow · ' + label} aria-label="TabFlow" aria-expanded={open}>
      <Mark />
    </button>
    {enabled && !open && status.notice === 'manual' && <ShortcutNotice button={button} status={status} />}
    <div popover="auto" id={id} ref={panel} className="tf-panel" role="dialog" aria-label="TabFlow 设置"
      onToggle={event => {
        const visible = event.newState === 'open'
        setOpen(visible)
        if (visible) load()
        else setChecking(false)
      }}>
      <div className="tf-row tf-title">
        <span className="tf-name"><Mark />TabFlow<small>v{__TABFLOW_VERSION__}</small></span>
        <Switch label="启用 TabFlow" on={enabled} toggle={() => change({ enabled: !enabled })} />
      </div>
      <div className="tf-info" role="status">
        <span>{enabled ? info : '开启后按 Tab 采纳灰字，发送前仍可编辑'}</span>
        {enabled && status.latency != null && <span title="上次请求耗时">{status.latency} ms</span>}
      </div>
      {enabled && status.feedback?.detail && <div className="tf-note">{status.feedback.detail}</div>}
      {enabled && <button className="tf-row tf-check-toggle" type="button" aria-expanded={checking}
        onClick={() => { setChecking(!checking); setDetail(false) }}>
        补全检测 <span aria-hidden="true">{checking ? '−' : '+'}</span>
      </button>}
      {open && checking && enabled && <Diagnostics key={route ? idOf(route) : ''} model={route}
        predict={predict} canTestDisplay={canTestDisplay}
        testDisplay={() => { testDisplay(); panel.current?.hidePopover() }} />}
      {(!enabled || detail) && <div className="tf-sample" aria-label="补全预览">
        帮我检查<span style={{ opacity }}>登录流程的异常分支</span>{showKey && <kbd>Tab</kbd>}
      </div>}
      <div className="tf-group">
        <div className="tf-row">输入时续写<Switch label="输入时续写" on={inline} toggle={() => change({ inline: !inline })} /></div>
        <div className="tf-row">回复后建议下一句<Switch label="回复后建议下一句" disabled={!context}
          on={!!context && next} toggle={() => change({ next: !next })} /></div>
        <label className="tf-row">补全模型
          <select aria-label="补全模型" title={route ? route.provider + ' / ' + route.model : undefined}
            value={model ? idOf(model) : ''}
            onChange={e => {
              const [provider, model] = JSON.parse(e.target.value || '[]')
              change({ model: provider ? { provider, model } : null })
            }}>
            <option value="">跟随当前模型</option>
            {model && !known && <option value={idOf(model)}>{model.model} · 未加载</option>}
            {directory.groups.map(group => <optgroup key={group.id} label={group.name || group.id}>
              {group.models.map(item => <option key={item.id} value={idOf({ provider: group.id, model: item.id })}>
                {item.name || item.id}
              </option>)}
            </optgroup>)}
          </select>
        </label>
        <div className="tf-row">停顿时间（ms）
          <div className="tf-segments" role="group" aria-label="停顿时间（毫秒）">
            {[200, 350, 600, 900].map(ms => <button type="button" key={ms} aria-pressed={delay === ms}
              onClick={() => change({ delay: ms })}>{ms}</button>)}
          </div>
        </div>
        <button type="button" className="tf-row tf-more" aria-expanded={detail} onClick={() => { setDetail(!detail); setChecking(false) }}>
          更多设置 <span aria-hidden="true">{detail ? '−' : '+'}</span>
        </button>
        {detail && <>
          <label className="tf-row">参考上下文
            <select value={context} onChange={e => change({ context: Number(e.target.value) })}>
              <option value="0">仅当前草稿</option>
              <option value="2">最近 2 条消息</option>
              <option value="4">最近 4 条消息</option>
            </select>
          </label>
          <label className="tf-row">灰字深浅
            <input type="range" min="0.3" max="0.75" step="0.01" value={opacity} onChange={e => change({ opacity: Number(e.target.value) })} />
          </label>
          <div className="tf-row">显示 Tab 提示<Switch label="显示 Tab 提示" on={showKey} toggle={() => change({ showKey: !showKey })} /></div>
        </>}
      </div>
      <div className="tf-row tf-keys"><span><kbd>Tab</kbd> 采纳</span><span><kbd>→</kbd> 逐词</span>
        <span><kbd>Esc</kbd> 忽略</span><span><kbd>Alt /</kbd> 触发</span></div>
      <div className="tf-note">开启后，未发送的草稿{context ? '和最近 ' + context + ' 条消息' : ''}会发给所选模型，可能产生费用。</div>
    </div>
  </>
}
