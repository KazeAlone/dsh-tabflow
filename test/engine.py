"""Optional Chromium interaction tests for the completion engine, with no network calls."""

from pathlib import Path
from shutil import which
from subprocess import check_output

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
bundle = check_output([
    "node", "--input-type=module", "-e",
    """import { build } from 'esbuild'
    const out = await build({ entryPoints: ['src/client/engine.ts'], format: 'iife',
      globalName: 'engine', bundle: true, write: false })
    process.stdout.write(out.outputFiles[0].text)""",
], cwd=root, encoding="utf-8")

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which("chromium"))
    page = browser.new_page(reduced_motion="reduce")
    page.set_default_timeout(2500)
    page.set_content("""<div data-composer-card style="margin:60px;width:640px">
        <div data-composer-overlay></div>
        <div style="position:relative">
          <div id="edit" style="line-height:24px" contenteditable data-composer-input></div>
        </div></div><button id="panel">Settings</button>""")
    page.add_script_tag(content=bundle)
    page.evaluate("""() => {
      const state = {draft:'', revision:0, blocked:false, menu:false, running:false,
        options:{enabled:true, inline:true, next:true, context:2, delay:35},
        model:{model:'test',provider:'fake'},events:()=>[]}
      window.state = state
      window.jobs = []
      window.lastStatus = {}
      window.accepted = 0
      window.preview = () => document.querySelector('[data-tabflow-ghost] span')?.innerText
      window.focusEnd = () => {
        edit.focus()
        getSelection().collapse(edit.firstChild || edit, state.draft.length)
      }
      window.togglePanel = open => { state.panelOpen = open; client.update() }
      window.setDraft = value => {
        edit.textContent = state.draft = value
        getSelection().collapse(edit.firstChild || edit, value.length)
        state.revision++
        client.update()
      }
      edit.focus()
      window.client = engine.attach(edit, 'session', {
        captureInsertion() {
          return {start:state.draft.length,end:state.draft.length,draftRev:state.revision}
        },
        insertText(text, span) {
          if (span.draftRev !== state.revision) return false
          setDraft(state.draft + text)
          return true
        }
      }, () => ({ ...state }), (payload, signal) => new Promise(resolve => {
        jobs.push({payload, signal, reply:(text, reason) => resolve({ok:true, value:{text, reason}})})
      }), delta => {
        Object.assign(lastStatus, delta)
        accepted += delta.accepted ?? 0
      })
    }""")

    run, wait = page.evaluate, page.wait_for_function
    press = page.keyboard.press
    run("setDraft('old'); setDraft('current')")
    wait("jobs.length === 1")
    assert run("jobs[0].payload.draft === 'current'")
    run("setDraft('new')")
    wait("jobs.length === 2")
    assert run("jobs[0].signal.aborted")
    run("jobs[1].reply(' draft text'); jobs[0].reply(' stale')")
    wait("preview() === ' draft text'")
    # A blur, or closing settings on the same draft, should cost no extra call.
    run("panel.focus()")
    assert run("!preview()")
    run("focusEnd()")
    wait("preview() === ' draft text'")
    run("togglePanel(true); panel.focus(); focusEnd()")
    page.wait_for_timeout(100)
    assert run("!preview() && jobs.length === 2")
    run("togglePanel(false)")
    wait("preview() === ' draft text'")
    assert run("jobs.length === 2 && state.draft === 'new'")
    press("ArrowRight")
    assert run("state.draft === 'new draft' && preview() === ' text'")
    press("Tab")
    assert run("state.draft === 'new draft text' && !preview()")
    assert run("accepted") == len(" draft text")
    run("setDraft('new draft')")  # Undo the accepted text.
    page.wait_for_timeout(150)
    assert run("jobs.length === 2")

    press("Alt+/")
    wait("jobs.length === 3")
    run("jobs[2].reply(' text')")
    wait("preview()")
    press("Escape")
    assert run("!preview() && state.draft === 'new draft'")
    run("panel.focus(); togglePanel(true); togglePanel(false); focusEnd()")
    page.wait_for_timeout(150)
    assert run("!preview() && jobs.length === 3")
    run("edit.dispatchEvent(new CompositionEvent('compositionstart')); setDraft('中文组词')")
    page.wait_for_timeout(150)
    assert run("jobs.length === 3")
    run("edit.dispatchEvent(new CompositionEvent('compositionend'))")
    wait("jobs.length === 4")
    run("state.menu = true; client.update()")
    assert run("jobs[3].signal.aborted")
    run("state.menu = false; setDraft('api_key = private')")
    page.wait_for_timeout(150)
    assert run("jobs.length === 4")
    # Empty automatic responses must explain the outcome alongside latency.
    for reason, keyword in [
        ("declined", "没有给出建议"), ("echo", "重复"), ("filtered", "不适合"),
        ("empty", "正文"), ("reasoning", "思考"), ("truncated", "截断"),
    ]:
        count = run("jobs.length")
        run("reason => setDraft('automatic ' + reason)", reason)
        wait(f"jobs.length === {count + 1}")
        run("reason => jobs.at(-1).reply('', reason)", reason)
        wait("!lastStatus.loading && lastStatus.feedback?.title")
        assert run("key => lastStatus.feedback.title.includes(key)", keyword), reason
        assert run("Number.isFinite(lastStatus.latency) && lastStatus.feedback.detail && !preview()")

    # A nonempty prediction can still be undrawable in an off-screen editor.
    count = run("jobs.length")
    run("setDraft('off screen')")
    wait(f"jobs.length === {count + 1}")
    run("edit.parentElement.style.transform = 'translateX(100vw)'; jobs.at(-1).reply(' text')")
    wait("lastStatus.feedback?.warning && !lastStatus.loading")
    assert run("!preview() && lastStatus.feedback.title.includes('显示')")
    run("edit.parentElement.style.transform = ''")

    # Display diagnostics are local. They require a blank draft and do not
    # contribute to model usage or the count of accepted characters.
    count = run("jobs.length")
    run("client.testDisplay()")
    assert run("!preview() && state.draft === 'off screen' && lastStatus.feedback.title.includes('空白')")
    run("window.savedModel = state.model; state.model = null; setDraft(''); panel.focus(); client.testDisplay()")
    wait("preview() && lastStatus.feedback.title.includes('本地')")
    assert run("state.draft === '' && document.activeElement === edit && lastStatus.latency === undefined")
    press("Escape")
    assert run("!preview() && state.draft === ''")
    run("state.model = savedModel; client.update(); client.testDisplay()")
    wait("preview()")
    example = run("preview()")
    press("ArrowRight")
    assert run("state.draft && preview()")
    assert run("accepted") == len(" draft text")
    press("Tab")
    page.wait_for_timeout(150)
    assert run("state.draft") == example
    assert run("!preview() && accepted") == len(" draft text")
    assert run("jobs.length") == count

    # A parked suggestion must not survive a draft edit or a session teardown.
    run("setDraft('another')")
    wait(f"jobs.length === {count + 1}")
    run("jobs.at(-1).reply(' suggestion')")
    wait("preview() === ' suggestion'")
    run("panel.focus(); togglePanel(true); setDraft('revised'); togglePanel(false); focusEnd()")
    wait(f"jobs.length === {count + 2}")
    assert run("!preview() && jobs.at(-1).payload.draft === 'revised'")
    run("client.destroy(); jobs.at(-1).reply(' too late')")
    page.wait_for_timeout(150)
    assert run("!preview() && jobs.at(-1).signal.aborted")
    browser.close()
