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
        </div></div>""")
    page.add_script_tag(content=bundle)
    page.evaluate("""() => {
      const state = {draft:'', revision:0, blocked:false, menu:false, running:false,
        options:{enabled:true, inline:true, next:true, context:2, delay:35},
        model:{model:'test',provider:'fake'},events:()=>[]}
      window.state = state
      window.jobs = []
      window.preview = () => document.querySelector('[data-tabflow-ghost] span')?.innerText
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
        jobs.push({payload, signal, reply:text => resolve({ok:true, value:{text}})})
      }), () => {})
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
    press("ArrowRight")
    assert run("state.draft === 'new draft' && preview() === ' text'")
    press("Tab")
    assert run("state.draft === 'new draft text' && !preview()")
    run("setDraft('new draft')")  # Undo the accepted text.
    page.wait_for_timeout(150)
    assert run("jobs.length === 2")

    press("Alt+/")
    wait("jobs.length === 3")
    run("jobs[2].reply(' text')")
    wait("preview()")
    press("Escape")
    assert run("!preview() && state.draft === 'new draft'")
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
    run("setDraft('another')")
    wait("jobs.length === 5")
    run("client.destroy(); jobs[4].reply(' too late')")
    page.wait_for_timeout(150)
    assert run("!preview() && jobs[4].signal.aborted")
    browser.close()
