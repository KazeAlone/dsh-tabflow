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
  const text = status.feedback
  const summary = text?.warning || text?.detail ? '这次没有合适的建议' : text?.title
  return <div ref={ref} popover="manual" className="tf-flash" role="status" aria-atomic="true">
    <Mark />
    {status.loading ? <>正在补全…<kbd>Esc</kbd> 取消</> : summary}
  </div>
}

function Chevron({ back = false }: { back?: boolean }) {
  return <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none"
    stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d={back ? 'M10 3 5 8l5 5' : 'm6 3 5 5-5 5'} />
  </svg>
}

function mode({ next, inline, context }: Settings) {
  if (next && context) return inline ? '回复后预测下一句，输入时续写草稿。' : '回复结束后，在空白输入框里预测下一句。'
  if (inline) return '输入时，在光标后显示续写建议。'
  if (!context) return '仅限草稿。请在高级设置中开启续写或允许使用对话。'
  return '手动模式。在空白输入框按 Alt + / 预测下一句。'
}

function sharing({ context, inline }: Settings) {
  if (!context && !inline) return '当前不会发送任何内容。'
  const content = [inline && '未发送的草稿', context && '最近 ' + context + ' 条消息'].filter(Boolean).join('和')
  return '补全时会将' + content + '发给所选模型，可能产生费用。'
}

function Advanced({ options, change, directory }: Pick<Props, 'options' | 'change' | 'directory'>) {
  const { inline, next, showKey, context, model, delay, opacity } = options
  const route = model ?? directory.current
  const known = directory.groups.some(g => g.id === model?.provider && g.models.some(m => m.id === model.model))
  return <>
    <div className="tf-group">
      <div className="tf-row">回复后预测下一句<Switch label="回复后预测下一句" disabled={!context}
        on={!!context && next} toggle={() => change({ next: !next })} /></div>
      <div className="tf-row">输入时续写<Switch label="输入时续写" on={inline} toggle={() => change({ inline: !inline })} /></div>
      {inline && <div className="tf-row">停顿时间（ms）
        <div className="tf-segments" role="group" aria-label="停顿时间（毫秒）">
          {[200, 350, 600, 900].map(ms => <button type="button" key={ms} aria-pressed={delay === ms}
            onClick={() => change({ delay: ms })}>{ms}</button>)}
        </div>
      </div>}
      <label className="tf-row">参考上下文
        <select value={context} onChange={e => change({ context: Number(e.target.value) })}>
          <option value="0">仅当前草稿</option>
          <option value="2">最近 2 条消息</option>
          <option value="4">最近 4 条消息</option>
        </select>
      </label>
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
      <div className="tf-note">{sharing(options)}</div>
      {!context && <div className="tf-note">预测下一句需要对话上下文。</div>}
    </div>
    <div className="tf-group">
      <label className="tf-row">灰字深浅
        <input type="range" min="0.3" max="0.75" step="0.01" value={opacity} onChange={e => change({ opacity: Number(e.target.value) })} />
      </label>
      <div className="tf-row">显示 Tab 提示<Switch label="显示 Tab 提示" on={showKey} toggle={() => change({ showKey: !showKey })} /></div>
      <div className="tf-sample" aria-label="补全预览">
        <span style={{ opacity }}>把超时分支的测试也补上。</span>{showKey && <kbd>Tab</kbd>}
      </div>
    </div>
  </>
}

type Page = 'home' | 'advanced' | 'checks'

export function Panel({ button, options, status, change, directory, load, open, setOpen,
  predict, canTestDisplay, testDisplay }: Props) {
  const id = useId()
  const panel = useRef<HTMLDivElement>(null)
  const [page, setPage] = useState<Page>('home')
  const { enabled, model } = options
  const route = model ?? directory.current
  const manual = enabled && status.notice === 'manual'
  const loading = manual && !!status.loading
  useLayoutEffect(() => {
    if (!open) return
    const box = panel.current!
    const anchor = button.current!
    function position() {
      const rect = anchor.getBoundingClientRect()
      const card = anchor.closest('[data-composer-card]')?.getBoundingClientRect() ?? rect
      const zoom = box.currentCSSZoom || 1
      const edge = card.top > 338 ? card.top : rect.top
      const above = edge > innerHeight - rect.bottom
      const room = Math.max(edge, innerHeight - rect.bottom)
      box.style.maxHeight = Math.max(Math.min(innerHeight - 16, 260), room - 20) / zoom + 'px'
      box.style.maxWidth = (innerWidth - 16) / zoom + 'px'
      const { width, height } = box.getBoundingClientRect()
      const top = above ? edge - height - 10 : Math.min(innerHeight - height - 8, rect.bottom + 10)
      box.style.left = Math.max(8, Math.min(innerWidth - width - 8, rect.right - width + 28)) / zoom + 'px'
      box.style.top = Math.max(8, top) / zoom + 'px'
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

  // A subpage replaces the controls. Keep keyboard focus in the settings
  // popover without restoring it to the editor and starting a request.
  useLayoutEffect(() => {
    if (!open) return
    const box = panel.current!
    box.scrollTop = 0
    if (page !== 'home') box.querySelector<HTMLButtonElement>('.tf-back')?.focus({ preventScroll: true })
  }, [open, page])

  return <>
    <style>{style}</style>
    <button ref={button} type="button" className="tf-trigger" popoverTarget={id}
      data-state={!enabled ? 'off' : loading ? 'loading' : 'on'}
      aria-busy={loading}
      title={'TabFlow · ' + (!enabled ? '开启智能补全' : loading ? '正在补全' : '已开启')}
      aria-label="TabFlow" aria-expanded={open}>
      <Mark />
    </button>
    {manual && !open && <ShortcutNotice button={button} status={status} />}
    <div popover="auto" id={id} ref={panel} className="tf-panel" role="dialog" aria-label="TabFlow 设置"
      onToggle={event => {
        const visible = event.newState === 'open'
        setOpen(visible)
        if (!visible) setPage('home')
      }}>
      {page === 'home' ? <>
        <div className="tf-row tf-title">
          <span className="tf-name"><Mark />TabFlow</span>
          <Switch label="启用 TabFlow" on={enabled} toggle={() => change({ enabled: !enabled })} />
        </div>
        <div className="tf-summary">{mode(options)}</div>
        {!enabled && <div className="tf-note">{sharing(options)}</div>}
        <div className="tf-row tf-footer">
          <div className="tf-keys"><kbd>Tab</kbd> 采纳 <kbd>Esc</kbd> 忽略</div>
          <button type="button" className="tf-more" onClick={() => { setPage('advanced'); load() }}>
            高级设置 <Chevron />
          </button>
        </div>
      </> : <>
        <div className="tf-row tf-title">
          <button type="button" className="tf-back" aria-label={page === 'advanced' ? '返回主面板' : '返回高级设置'}
            onClick={() => setPage(page === 'advanced' ? 'home' : 'advanced')}>
            <Chevron back />{page === 'advanced' ? '高级设置' : '补全检测'}
          </button>
          <small>v{__TABFLOW_VERSION__}</small>
        </div>
        {page === 'advanced' ? <>
          <Advanced {...{ options, change, directory }} />
          <button type="button" className="tf-row tf-check-toggle" onClick={() => setPage('checks')}>
            补全检测 <Chevron />
          </button>
        </> : <>
          <div className="tf-info" role="status">
            <span>{status.feedback?.title ?? (status.accepted ? '本次已少打 ' + status.accepted + ' 个字' : '暂无补全记录')}</span>
            {status.latency != null && <span title="上次请求耗时">{status.latency} ms</span>}
          </div>
          {status.feedback?.detail && <div className="tf-note">{status.feedback.detail}</div>}
          {open && enabled ? <Diagnostics key={route ? idOf(route) : ''} model={route}
            inlineSample={!options.context || (!options.next && options.inline)}
            predict={predict} canTestDisplay={canTestDisplay}
            testDisplay={() => { testDisplay(); panel.current?.hidePopover() }} />
            : <div className="tf-note">请先在主面板开启 TabFlow。</div>}
          <div className="tf-note">按 Alt + / 手动请求，按 → 逐词采纳。</div>
        </>}
      </>}
    </div>
  </>
}
