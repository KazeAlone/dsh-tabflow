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
    page.clock.install(time="2026-01-01T00:00:00Z")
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

    # Drive the debounce, slow indication, notices and request deadline with
    # the page's virtual clock. No real model or wall-clock sleeps are needed.
    page.clock.pause_at("2026-01-01T01:00:00Z")
    advance = page.clock.run_for

    def check_notice_expiry(kind):
        feedback = run("lastStatus.feedback")
        advance(2500)
        assert run("lastStatus.notice") == kind
        advance(800)
        assert run("lastStatus.notice === undefined")
        assert run("lastStatus.feedback") == feedback

    run("setDraft('automatic warning')")
    advance(150)
    run("jobs.at(-1).reply('', 'reasoning')")
    assert run("!lastStatus.notice && lastStatus.feedback.warning")
    advance(3300)
    assert run("!lastStatus.notice && lastStatus.feedback.warning")

    # Promote an automatic request without replacing it or losing its reply.
    run("setDraft('already running')")
    advance(150)
    count = run("jobs.length")
    assert run("lastStatus.loading && !lastStatus.notice")
    press("Alt+/")
    press("Alt+/")
    assert run("jobs.length") == count
    assert run("!jobs.at(-1).signal.aborted && lastStatus.notice === 'manual'")
    run("jobs.at(-1).reply(' original')")
    assert run("preview() === ' original' && !lastStatus.loading && !lastStatus.notice")
    press("Escape")

    # A numpad shortcut starts a new manual request. A second shortcut four
    # seconds later cannot reset the nine-second deadline or start a new job.
    press("Alt+NumpadDivide")
    assert run("jobs.length") == count + 1
    assert run("lastStatus.loading && !lastStatus.notice")
    advance(800)
    assert run("lastStatus.loading && lastStatus.notice === 'manual'")
    advance(3200)
    press("Alt+/")
    assert run("jobs.length") == count + 1
    assert run("!jobs.at(-1).signal.aborted")
    advance(5200)
    assert run("jobs.at(-1).signal.aborted && !lastStatus.loading && lastStatus.notice === 'manual'")
    assert run("lastStatus.feedback.title.includes('超时')")
    check_notice_expiry("manual")

    # Retrying clears the old notice. Escape cancels the new job and its
    # timers, even if a provider subsequently delivers an obsolete response.
    press("Alt+/")
    run("jobs.at(-1).reply('', 'empty')")
    assert run("lastStatus.notice === 'manual'")
    press("Alt+/")
    assert run("lastStatus.loading && !lastStatus.notice")
    advance(800)
    press("Escape")
    run("jobs.at(-1).reply(' too late')")
    advance(9500)
    assert run("jobs.at(-1).signal.aborted && !lastStatus.loading && !lastStatus.notice && !preview()")

    for action in ["Escape", "panel", "edit"]:
        press("Alt+/")
        run("jobs.at(-1).reply('', 'declined')")
        assert run("lastStatus.notice === 'manual'")
        if action == "Escape":
            press("Escape")
        elif action == "panel":
            run("togglePanel(true)")
        else:
            run("setDraft('x')")
        assert run("lastStatus.notice === undefined"), action
        if action == "panel":
            run("togglePanel(false)")

    # A skipped request can be explained and dismissed without transmitting
    # the protected draft. Escape still works when the editor is ineligible.
    count = run("jobs.length")
    run("setDraft('api_key = private')")
    advance(150)
    press("Alt+/")
    assert run("lastStatus.notice === 'manual' && !lastStatus.loading")
    press("Escape")
    assert run("!lastStatus.notice && !preview()")
    assert run("jobs.length") == count
    page.clock.resume()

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
