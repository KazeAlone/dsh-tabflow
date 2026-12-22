interface GhostOptions {
  opacity?: number
  showKey?: boolean
}

/** The caller offers completions only at the end of the draft. Reading the
 * last Lexical paragraph also works on an empty <p><br></p> without focus.
 * Never insert a measurement marker into the editable tree. */
function lineEnd(editor: HTMLElement) {
  const line = editor.lastElementChild ?? editor
  const range = editor.ownerDocument.createRange()
  range.selectNodeContents(line)
  const rects = range.getClientRects()
  const rect = rects[rects.length - 1]
  const style = getComputedStyle(editor)
  const height = parseFloat(style.lineHeight) || rect?.height || 0
  const rtl = getComputedStyle(line).direction === 'rtl'
  const bounds = editor.getBoundingClientRect()
  const start = bounds.left + parseFloat(style.paddingLeft)
  const end = bounds.right - parseFloat(style.paddingRight)
  const x = rtl ? rect?.left ?? end : rect?.right ?? start
  const y = rect ? rect.top + (rect.height - height) / 2 : bounds.top + parseFloat(style.paddingTop)
  return { x, y, height, rtl, room: rtl ? x - start : end - x, style }
}

/** Paint a non-interactive sibling inside DSH's scrolling composer. */
export function createGhost(editor: HTMLElement) {
  const doc = editor.ownerDocument
  const port = editor.closest<HTMLElement>('[data-input-scroll]')
  const anchor = editor.closest('[data-composer-card]')?.querySelector<HTMLElement>('[data-composer-overlay]')
  const layer = doc.createElement('span')
  layer.setAttribute('aria-hidden', 'true')
  layer.inert = true
  layer.style.cssText = `
    position:absolute; display:flex; align-items:center; gap:7px; width:max-content;
    box-sizing:border-box; pointer-events:none; user-select:none; overflow:hidden;
    color:var(--dsw-alias-label-primary, inherit)`
  const text = doc.createElement('span')
  const key = doc.createElement('kbd')
  key.textContent = 'Tab'
  key.style.cssText = `
    all:unset; flex:none; padding:2px 5px; font:500 11px/12px system-ui;
    color:var(--dsw-alias-label-tertiary, color-mix(in srgb, currentColor 60%, transparent));
    border-radius:5px; border:1px solid color-mix(in srgb, currentColor 32%, transparent);
    background:color-mix(in srgb, currentColor 6%, transparent)`
  layer.append(text, key)
  const base = layer.style.cssText
  let placeholder: HTMLElement | null = null
  let previousVisibility = ''
  let options: GhostOptions = {}
  let lastHidden = -Infinity

  function clear() {
    if (layer.isConnected) lastHidden = performance.now()
    layer.remove()
    if (placeholder) {
      placeholder.style.visibility = previousVisibility
      placeholder = null
    }
  }

  function render() {
    const host = editor.parentElement
    if (!text.textContent || !host || !editor.isConnected) return clear()
    const { x, y, height, room, style, rtl } = lineEnd(editor)
    const view = port?.getBoundingClientRect()
    if (height <= 0 || y < Math.max(0, view?.top ?? 0) - 1 ||
      y + height > Math.min(doc.documentElement.clientHeight, view?.bottom ?? Infinity) + 1) {
      return clear()
    }

    const bounds = host.getBoundingClientRect()
    const offset = rtl ? bounds.right - x : x - bounds.left
    const shared = `${base} font-family:${style.fontFamily}; font-size:${style.fontSize};
      line-height:${height}px; direction:${rtl ? 'rtl' : 'ltr'};`
    layer.style.cssText = `${shared} top:${y - bounds.top}px; ${rtl ? 'right' : 'left'}:${offset}px;
      max-width:${Math.max(0, room)}px; height:${height}px;`
    layer.dataset.tabflowGhost = 'inline'
    text.style.cssText = 'flex:none; white-space:pre'
    text.style.opacity = String(options.opacity ?? 0.47)
    key.style.display = options.showKey === false ? 'none' : 'block'
    if (layer.parentElement !== host) host.append(layer)

    // Keep the full proposal readable. Drop the keycap first, then use the
    // host overlay for wrapped text without pushing the composer or its tools.
    if (text.getBoundingClientRect().width > room || text.textContent.includes('\n')) {
      if (!anchor) return clear()
      layer.dataset.tabflowGhost = 'overflow'
      layer.style.cssText = `${shared} bottom:calc(100% + 6px); inset-inline-start:0;
        max-width:100%; padding:6px 12px; z-index:1; border-radius:var(--dsw-radius-md, 12px);
        backdrop-filter:blur(20px); background:var(--dsw-specific-menu, Canvas); color:var(--dsw-alias-label-secondary, CanvasText);
        box-shadow:0 0 0 1px var(--dsw-alias-border-l2, #8884), 0 3px 12px #0001;`
      text.style.cssText = 'min-width:0; white-space:pre-wrap; overflow-wrap:anywhere'
      anchor.append(layer)
      const popup = layer.getBoundingClientRect()
      if (popup.top < 0 || !popup.width || popup.left < 0 || popup.right > doc.documentElement.clientWidth ||
        layer.scrollWidth > layer.clientWidth) return clear()
    } else if (layer.scrollWidth > layer.clientWidth) {
      key.style.display = 'none'
    }

    const current = host.querySelector<HTMLElement>('[data-composer-placeholder]')
    if (current && current !== placeholder) {
      placeholder = current
      previousVisibility = current.style.visibility
      current.style.visibility = 'hidden'
    }
  }

  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(render) : undefined
  function hide() {
    observer?.disconnect()
    port?.removeEventListener('scroll', render)
    doc.defaultView?.removeEventListener('resize', render)
    doc.fonts?.removeEventListener('loadingdone', render)
    text.textContent = ''
    clear()
  }

  return {
    get visible() { return layer.isConnected && editor.isConnected },
    show(suffix: string, settings: GhostOptions = {}) {
      if (!suffix.trim()) {
        hide()
        return false
      }
      options = settings
      text.textContent = suffix
      const entering = !layer.isConnected && performance.now() - lastHidden > 140
      observer?.observe(editor)
      if (editor.lastElementChild) observer?.observe(editor.lastElementChild)
      port?.addEventListener('scroll', render, { passive: true })
      doc.defaultView?.addEventListener('resize', render)
      doc.fonts?.addEventListener('loadingdone', render)
      render()
      if (entering && layer.isConnected && !doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        layer.animate?.([{ opacity: 0.25 }, { opacity: 1 }], { duration: 90, easing: 'ease-out' })
      }
      return layer.isConnected
    },
    hide,
    destroy: hide,
  }
}
