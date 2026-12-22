"""Optional browser checks. Run npm run build, then python test/ghost.py with Playwright and Chromium."""

from pathlib import Path
from shutil import which

from playwright.sync_api import sync_playwright


# A small fixture for the DSH composer DOM contract. No account or model is used.
fixture = """<!doctype html><html lang="zh-CN"><style>
  #card { position:relative; margin:200px auto 0; width:440px; font:15px/25px sans-serif }
  #anchor { position:absolute; width:100%; height:0 }
  #port { max-height:80px; overflow-y:auto }
  #editor { padding:5px 10px; white-space:pre-wrap; overflow-wrap:anywhere }
  p { margin:0 }
  #hint { position:absolute; top:5px; left:10px }
</style>
<div data-composer-card id="card">
  <div data-composer-overlay id="anchor"></div>
  <div data-input-scroll id="port">
    <div style="position:relative">
      <div data-composer-input id="editor" contenteditable><p><br></p></div>
      <div data-composer-placeholder id="hint">请输入</div>
    </div>
  </div>
</div></html>"""

module = Path(__file__).resolve().parents[1] / "lib/client/ghost.js"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which("chromium"))
    page = browser.new_page(reduced_motion="reduce", device_scale_factor=1.25)
    page.set_content(fixture)
    page.evaluate("""async source => {
      const url = URL.createObjectURL(new Blob([source], {type: 'text/javascript'}))
      const {createGhost} = await import(url)
      URL.revokeObjectURL(url)
      window.ghost = createGhost(editor)
      window.layer = () => document.querySelector('[data-tabflow-ghost]')
      window.size = () => [port.scrollWidth, port.scrollHeight, port.scrollTop]
      window.aligned = () => {
        const range = new Range()
        range.selectNodeContents(editor.lastElementChild)
        const caret = [...range.getClientRects()].at(-1)
        range.selectNodeContents(layer().firstChild)
        const preview = range.getBoundingClientRect()
        return Math.abs(caret.right - preview.x) < 1 && Math.abs(caret.y - preview.y) <= 1
      }
    }""", module.read_text(encoding="utf-8"))

    assert page.evaluate("ghost.show('继续检查输入框')")
    assert page.evaluate("aligned() && hint.style.visibility === 'hidden'")
    assert page.evaluate("layer().inert && layer().getAnimations().length === 0")
    assert page.evaluate("layer().lastChild.offsetWidth > 0")
    page.evaluate("card.style.setProperty('--dsw-alias-label-primary', '#efefef')")
    assert page.evaluate("getComputedStyle(layer().firstChild).color === 'rgb(239, 239, 239)'")
    page.evaluate("card.style.width = layer().firstChild.offsetWidth + 26 + 'px'")
    page.wait_for_function("layer()?.dataset.tabflowGhost === 'inline' && !layer().lastChild.offsetWidth")
    assert page.evaluate("ghost.hide(), !layer() && !hint.style.visibility")

    page.evaluate("""() => {
      hint.remove()
      card.style.width = ''
      editor.innerHTML = '<p>先读一遍</p>'.repeat(8) + '<p><span>请检查 API 🚀</span></p>'
      editor.focus()
      getSelection().collapse(editor.lastChild.firstChild.firstChild, '请检查 API 🚀'.length)
      port.scrollTop = port.scrollHeight
    }""")
    before = page.evaluate("[size(), editor.innerHTML, getSelection().anchorOffset]")
    assert page.evaluate("ghost.show(' 的 <b>边界条件</b>', {opacity: .48, showKey: false})")
    assert page.evaluate("aligned() && !layer().querySelector('b') && !layer().lastChild.offsetWidth")
    assert page.evaluate("layer().firstChild.style.opacity === '0.48'")
    assert page.evaluate("[size(), editor.innerHTML, getSelection().anchorOffset]") == before

    # Check synchronously, before the browser has dispatched the scroll event.
    assert page.evaluate("port.scrollTop = 0, !ghost.visible")
    page.wait_for_function("!layer()")
    page.evaluate("port.scrollTop = port.scrollHeight")
    page.wait_for_function("ghost.visible && aligned()")

    # CSS zoom and monitor scaling are independent. The last line is flush
    # with the bottom of the scrollport in the docked DSH composer.
    for zoom in [0.8, 1.25, 1.5, 1]:
        page.evaluate("""zoom => {
          ghost.hide()
          document.documentElement.style.zoom = zoom
          editor.style.padding = '4px 8px 0 14px'
          card.style.font = '18px/28px Arial, sans-serif'
          port.scrollTop = port.scrollHeight
        }""", zoom)
        before = page.evaluate("size()")
        assert page.evaluate("ghost.show(' 的边界条件') && ghost.visible && aligned()")
        assert page.evaluate("size()") == before

    page.evaluate("card.style.width = '180px'")
    page.wait_for_function("layer()?.dataset.tabflowGhost === 'overflow'")
    assert page.evaluate("anchor.contains(layer()) && layer().scrollWidth <= layer().clientWidth")
    assert page.evaluate("!ghost.show('太长'.repeat(200)) && !ghost.visible")
    page.evaluate("card.style.transform = 'translateX(100vw)'")
    assert page.evaluate("!ghost.show('建议') && !ghost.visible")
    page.evaluate("card.style.transform = ''; card.style.visibility = 'hidden'")
    assert page.evaluate("!ghost.show('建议') && !ghost.visible")
    page.evaluate("card.style.visibility = ''; card.style.width = '440px'")
    page.evaluate("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
    assert page.evaluate("!layer() && !ghost.visible")
    page.evaluate("ghost.destroy()")
    page.set_viewport_size({"width": 900, "height": 600})
    assert page.evaluate("!layer()")
    browser.close()
