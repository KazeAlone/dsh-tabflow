"""Chromium regression tests for next-message suggestions. No network or model is used."""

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
    page.clock.pause_at("2026-01-01T00:01:00Z")
    page.set_content("""<!doctype html>
      <form id="composer" data-composer-card style="margin:80px;width:640px">
        <div data-composer-overlay></div>
        <div data-input-scroll><div style="position:relative">
          <div id="edit" style="line-height:24px" contenteditable data-composer-input></div>
        </div></div>
      </form><button id="outside">Other control</button>""")
    page.add_script_tag(content=bundle)
    run, advance, press = page.evaluate, page.clock.run_for, page.keyboard.press
    run("""() => {
      let session = 0
      const transcripts = new Map()
      window.calls = []
      window.preview = () => document.querySelector('[data-tabflow-ghost] span')?.textContent
      window.focusEnd = () => {
        edit.focus()
        getSelection().collapse(edit.firstChild || edit, edit.textContent.length)
      }
      window.refocus = () => { outside.focus(); focusEnd() }
      window.submits = 0
      composer.onsubmit = event => { event.preventDefault(); submits++ }
      edit.addEventListener('keydown', e => { if (e.key === 'Enter') submits++ })
      edit.addEventListener('input', () => update({draft:edit.textContent, revision:state.revision+1}))
      window.mount = (options = {}, {
        id = 'session-' + ++session, running = false, draft = '', focused = true, history = true,
      } = {}) => {
        window.client?.destroy()
        const entries = transcripts.get(id) ?? []
        const row = (type, data) => entries.push({ type:'event', event:{type, seq:entries.length+1, data} })
        const user = text => row('user/message', {source:{kind:'user'}, content:[{type:'text', text}]})
        const answer = (text, kind) => {
          row('assistant/message', {message:{content:[{type:'text', text}]}})
          row('turn/end', {reason:{kind}})
        }
        if (!transcripts.has(id)) {
          if (history) {
            user('Previous question')
            answer('Previous answer', 'completed')
          }
          transcripts.set(id, entries)
        }
        // A restored DSH session appends an ordinary resume marker. The
        // suggestion must still belong to the same durable assistant reply.
        if (entries.length && !running) row('session/end-seed', {})
        const state = window.state = {
          draft, revision:0, blocked:false, menu:false, running, panelOpen:false,
          options:{enabled:true, inline:false, next:true, context:2, delay:200, ...options},
          model:{provider:'mock', model:'test'}, events:()=>entries,
        }
        const jobs = window.jobs = []
        const notices = window.notices = []
        const lastStatus = window.lastStatus = {}
        edit.textContent = draft
        if (focused) focusEnd()
        else outside.focus()
        const client = window.client = engine.attach(edit, id, {
          captureInsertion:()=>({start:state.draft.length, end:state.draft.length, draftRev:state.revision}),
          insertText(text, span) {
            if (span.draftRev !== state.revision) return false
            edit.textContent = state.draft + text
            focusEnd()
            update({draft:edit.textContent, revision:state.revision+1})
            return true
          },
        }, () => ({ ...state }), (payload, signal) => new Promise(resolve => {
          calls.push(id)
          jobs.push({ payload, signal,
            reply:(text, reason) => resolve({ok:true, value:{text, reason}}),
            fail:() => resolve({ok:false, error:{code:'tabflow/unavailable', message:'Offline'}}),
          })
        }), delta => {
          Object.assign(lastStatus, delta)
          if (delta.notice) notices.push(delta.notice)
        })
        window.update = changes => { Object.assign(state, changes); client.update() }
        window.configure = changes => update({options:{...state.options, ...changes}})
        window.begin = () => { user('Review the parser'); update({running:true}) }
        window.progress = () => {
          row('assistant/message', {message:{content:[{type:'text', text:'Checking'}, {type:'tool-call'}]}})
          row('tool/result', {content:'intermediate output'})
        }
        window.finish = (kind = 'completed') => {
          answer('Fixed the parser', kind)
          update({running:false})
        }
        window.turn = kind => { begin(); finish(kind) }
      }
    }""")

    def quiet(scenario):
        advance(800)
        assert run("jobs.length === 0 && !preview()"), scenario

    def next_job():
        run("mount(); turn()")
        advance(800)
        assert run("jobs.length === 1 && jobs[0].payload.draft === ''")

    def visit(session, **settings):
        run("params => mount({}, params)", {"id": session, **settings})

    # Every chat starts with identical event numbers and text. Only the chat
    # that stays focused for 500 ms should incur a request. Allow one frame
    # for the engine to read the selection before it starts the timer.
    visit("alpha")
    advance(220)
    visit("beta")
    advance(350)
    visit("gamma")
    advance(499)
    assert run("calls.length === 0 && !preview()")
    advance(20)
    assert run("calls") == ["gamma"]
    assert run("jobs[0].payload.draft === ''")
    assert run("jobs[0].payload.history") == [
        {"role": "user", "text": "Previous question"},
        {"role": "assistant", "text": "Previous answer"},
    ]
    run("jobs[0].reply('Continue gamma')")
    assert run("preview() === 'Continue gamma'")
    visit("alpha")
    advance(499)
    assert run("!preview() && jobs.length === 0")
    advance(20)
    run("jobs[0].reply('Continue alpha')")
    assert run("preview() === 'Continue alpha'")
    visit("gamma")
    advance(32)
    assert run("preview() === 'Continue gamma' && jobs.length === 0")
    run("refocus(); refocus()")
    advance(800)
    assert run("calls") == ["gamma", "alpha"]

    # Explicit refresh replaces the cached text. A newer response in the
    # same chat invalidates it and uses the shorter 250 ms live-turn delay.
    press("Alt+/")
    assert run("jobs.length === 1")
    run("jobs[0].reply('Refreshed gamma')")
    visit("alpha")
    advance(32)
    assert run("preview() === 'Continue alpha'")
    visit("gamma")
    advance(32)
    assert run("preview() === 'Refreshed gamma' && !jobs.length")
    run("turn()")
    advance(249)
    assert run("!preview() && !jobs.length")
    advance(20)
    assert run("jobs.length === 1 && jobs[0].payload.history.at(-1).text === 'Fixed the parser'")
    run("jobs[0].reply('Verify the fix')")
    visit("alpha", draft="Existing draft")
    quiet("cached preview cannot cover a draft")
    visit("gamma")
    advance(32)
    assert run("preview() === 'Verify the fix' && !jobs.length")

    visit("untouched-draft", draft="Still writing")
    quiet("nonempty on entry")
    assert run("edit.textContent === 'Still writing'")
    run("mount({inline:true}, {draft:'Saved draft'}); refocus()")
    quiet("inline enabled with saved draft")
    run("update({model:{provider:'other', model:'test'}})")
    quiet("late model selection with saved draft")
    page.keyboard.insert_text("!")
    advance(300)
    assert run("jobs.length === 1 && jobs[0].payload.draft === 'Saved draft!'")
    visit("background", focused=False)
    quiet("inactive history")
    run("focusEnd()")
    advance(520)
    assert run("jobs.length === 1")

    # Escape can cancel either the dwell timer or the model request. A late
    # result from the abandoned job must not fill the cache on the next visit.
    for delay in [200, 520]:
        session = "cancel-" + str(delay)
        visit(session)
        advance(delay)
        press("Escape")
        if delay < 500:
            quiet("cancel during dwell")
        else:
            assert run("jobs.length === 1 && jobs[0].signal.aborted")
            run("jobs[0].reply('Dismissed result')")
        visit("empty", history=False)
        visit(session)
        quiet(session)

    visit("typed-before-request")
    advance(200)
    page.keyboard.insert_text("x")
    press("Backspace")
    quiet("edited during dwell")
    visit("empty", history=False)
    visit("typed-before-request")
    quiet("revisit after edit")

    # A cached suggestion is subject to the current settings on both
    # preference changes and session entry. Never flash it while disabled.
    for disabled in [{"context": 0}, {"next": False}]:
        session = "disabled-" + next(iter(disabled))
        visit(session)
        advance(520)
        run("jobs[0].reply('Cached text')")
        assert run("preview() === 'Cached text'")
        run("patch => configure(patch)", disabled)
        assert run("!preview()")
        run("refocus()")
        advance(800)
        assert run("jobs.length === 1 && !preview()")
        visit("empty", history=False)
        run("opts => mount(opts.disabled, {id:opts.session})", {"session": session, "disabled": disabled})
        quiet(session)

    # A new context size or route must not inherit another model's prediction.
    visit("route")
    advance(520)
    run("jobs[0].reply('Two messages')")
    assert run("preview() === 'Two messages'")
    run("configure({context:4})")
    advance(32)
    assert run("!preview()")
    advance(500)
    assert run("jobs.length === 2")
    run("jobs[1].reply('Four messages')")
    assert run("preview() === 'Four messages'")
    run("update({model:{provider:'other', model:'test'}})")
    advance(32)
    assert run("!preview()")
    advance(500)
    assert run("jobs.length === 3 && jobs[2].payload.provider === 'other'")

    # Suppression survives a remount with an empty draft, even after the
    # accepted or manually entered text has been erased. A manual retry wins.
    for action in ["dismiss", "accept", "type", "no suggestion"]:
        visit(action)
        advance(520)
        assert run("jobs.length === 1"), action
        if action == "no suggestion":
            run("jobs[0].reply('', 'declined')")
        else:
            run("jobs[0].reply('Run the tests')")
            assert run("preview() === 'Run the tests'")
            if action == "dismiss":
                press("Escape")
            elif action == "accept":
                press("Tab")
                assert run("state.draft === 'Run the tests' && submits === 0")
            else:
                page.keyboard.insert_text("Run")
                assert run("state.draft === 'Run'")
            assert run("!preview()"), action
            if action in ["accept", "type"]:
                press("Control+a")
                press("Backspace")
        run("refocus()")
        advance(800)
        assert run("state.draft === '' && jobs.length === 1 && !preview()"), action
        visit("empty", history=False)
        visit(action)
        quiet(action)
        press("Alt+/")
        assert run("jobs.length === 1 && jobs[0].payload.draft === ''"), action
        run("jobs[0].reply('Try another approach')")
        assert run("preview() === 'Try another approach'"), action

    # An unchanged log after a running-state transition is not a new answer.
    run("mount(); update({running:true}); update({running:false})")
    quiet("no new message")
    run("mount({}, {running:true}); update({running:false})")
    quiet("mounted mid-turn with only stale history")
    run("mount({}, {running:true}); begin(); progress()")
    quiet("still running")
    run("finish()")
    advance(200)
    assert run("jobs.length === 0")
    advance(150)
    assert run("jobs.length === 1 && jobs[0].payload.draft === ''")
    assert run("jobs[0].payload.history") == [
        {"role": "user", "text": "Review the parser"},
        {"role": "assistant", "text": "Fixed the parser"},
    ]
    run("jobs[0].reply('Run the tests')")
    assert run("preview() === 'Run the tests' && state.draft === ''")
    press("Tab")
    assert run("state.draft === 'Run the tests' && !preview() && document.activeElement === edit")
    run("refocus(); refocus()")
    advance(800)
    assert run("jobs.length === 1 && submits === 0")

    # Partial acceptance is intentional. Typing the very same prefix is not.
    next_job()
    run("jobs[0].reply('Run the tests')")
    press("ArrowRight")
    assert run("state.draft === 'Run' && preview() === ' the tests'")
    press("Tab")
    assert run("state.draft === 'Run the tests' && submits === 0 && jobs.length === 1")
    next_job()
    run("jobs[0].reply('Run the tests')")
    page.keyboard.insert_text("Run")
    assert run("state.draft === 'Run' && !preview()")
    press("Alt+/")
    advance(800)
    assert run("jobs.length === 1 && !preview()")

    # The shortcut may explicitly request a next message on empty input.
    run("mount()")
    press("Alt+/")
    assert run("jobs.length === 1 && jobs[0].payload.draft === ''")
    run("jobs[0].reply('Check the logs')")
    assert run("preview() === 'Check the logs'")
    press("Escape")
    run("refocus(); refocus()")
    advance(800)
    assert run("!preview() && state.draft === '' && jobs.length === 1")
    page.keyboard.insert_text("private draft")
    press("Alt+/")
    advance(800)
    assert run("jobs.length === 1 && state.draft === 'private draft'")

    # Dismissing a prediction suppresses just that turn, even if both turns
    # leave the draft empty and its revision never changes.
    next_job()
    run("jobs[0].reply('Run the tests')")
    press("Escape")
    run("refocus()")
    advance(800)
    assert run("jobs.length === 1 && !preview()")
    run("turn()")
    advance(800)
    assert run("jobs.length === 2 && jobs[1].payload.draft === ''")

    for kind in ["error", "aborted", "interrupted", "max-tokens"]:
        run("kind => { mount(); turn(kind) }", kind)
        quiet(kind)
        press("Alt+/")
        quiet("manual after " + kind)
    for setup in ["mount({context:0}); turn()", "mount(); state.events().shift()"]:
        run(setup)
        quiet(setup)
        press("Alt+/")
        quiet("manual without a pair " + setup)
    run("mount({next:false}); turn()")
    quiet("next disabled")
    run("mount(); update({blocked:true}); turn()")
    quiet("queue or attachment")
    run("update({blocked:false}); refocus()")
    quiet("queue or attachment removed")
    run("mount(); outside.focus(); turn()")
    quiet("unfocused")
    run("focusEnd()")
    advance(800)
    assert run("jobs.length === 1 && jobs[0].payload.draft === ''")

    run("mount(); edit.dispatchEvent(new CompositionEvent('compositionstart')); turn()")
    quiet("composition during the reply")
    run("edit.dispatchEvent(new CompositionEvent('compositionend'))")
    quiet("composition ended")

    # User intent during the delay cancels the suggestion for this turn.
    for action in ["edit", "composition", "dismiss"]:
        run("mount(); turn()")
        advance(50)
        if action == "edit":
            page.keyboard.insert_text("x")
            press("Backspace")
        elif action == "composition":
            run("edit.dispatchEvent(new CompositionEvent('compositionstart'))")
            run("edit.dispatchEvent(new CompositionEvent('compositionend'))")
        else:
            press("Escape")
        run("refocus()")
        quiet(action)

    # An in-flight result must also yield to actual typing.
    next_job()
    page.keyboard.insert_text("Run")
    run("jobs[0].reply('Run the tests')")
    advance(800)
    assert run("jobs.length === 1 && jobs[0].signal.aborted && !preview() && state.draft === 'Run'")

    # Do not show a toolbar warning for background failures.
    for outcome in ["jobs[0].fail()", "jobs[0].reply('', 'reasoning')", "timeout"]:
        next_job()
        if outcome == "timeout":
            advance(9500)
        else:
            run(outcome)
        assert run("!lastStatus.loading && notices.length === 0 && !preview()"), outcome
        run("refocus()")
        advance(800)
        assert run("jobs.length === 1")

    # DSH can reuse one contenteditable across sessions. Discard both an
    # already visible preview and late responses belonging to the old session.
    next_job()
    run("jobs[0].reply('Run the tests')")
    assert run("!!preview()")
    visit("empty", history=False)
    quiet("session switch")
    next_job()
    run("window.stale = jobs[0]")
    visit("empty", history=False)
    run("stale.reply('too late')")
    assert run("stale.signal.aborted")
    quiet("delayed response")
    visit("current")
    advance(520)
    run("jobs[0].reply('Keep this suggestion')")
    visit("late")
    advance(520)
    run("window.stale = jobs[0]")
    visit("current")
    advance(32)
    run("stale.reply('wrong session')")
    advance(800)
    assert run("stale.signal.aborted && preview() === 'Keep this suggestion' && !jobs.length")
    run("client.destroy()")
    browser.close()
