// Scoped to our slot. The top layer keeps settings clear of the composer scrollport.
export const style: string = `
.tf-trigger, .tf-panel, .tf-flash {
  --tf-ink:var(--dsw-alias-label-primary,CanvasText);
  --tf-muted:var(--dsw-alias-label-secondary,GrayText);
  --tf-accent:var(--dsw-alias-state-business-primary,#4274eb);
  --tf-soft:color-mix(in srgb,var(--tf-ink) 5%,transparent);
  --tf-line:color-mix(in srgb,var(--tf-ink) 10%,transparent);
}
.tf-trigger {
  position:relative; display:grid; place-items:center; width:28px; height:28px;
  border:0; padding:0; border-radius:9px; background:transparent; cursor:pointer;
  color:var(--tf-muted); transition:color .16s,background .16s; flex:none
}
.tf-trigger:hover,.tf-trigger[aria-expanded=true]{background:var(--tf-soft)}
.tf-trigger[data-state=on],.tf-trigger[data-state=loading]{color:var(--tf-accent)}
.tf-flash:popover-open{
  position:fixed;inset:auto;margin:0;display:flex;align-items:center;gap:6px;box-sizing:border-box;
  width:max-content;max-width:calc(100vw - 16px);border:0;border-radius:11px;padding:8px 12px;
  white-space:normal;font:400 12px/1.5 var(--dsw-font-family,system-ui);color:var(--tf-ink);
  background:var(--dsw-specific-menu,Canvas);backdrop-filter:blur(20px);
  box-shadow:0 0 0 1px var(--tf-line),0 3px 16px #0002;pointer-events:none;user-select:none
}
.tf-flash svg{color:var(--tf-accent);width:16px;height:16px;flex:none}
.tf-flash kbd{font:500 11px/1.4 system-ui;border:1px solid var(--tf-line);border-radius:5px;padding:0 4px;color:var(--tf-muted)}
@media (prefers-reduced-motion:no-preference) {
  @keyframes tf-quiet-pulse { 50% {opacity:.42} }
  .tf-trigger[data-state=loading] svg{animation:tf-quiet-pulse 1.2s .35s infinite}
}
.tf-panel {
  inset:auto; position:fixed; margin:0; box-sizing:border-box; padding:17px 18px 14px;
  width:min(336px,calc(100vw - 16px)); max-height:calc(100dvh - 18px);
  overflow:auto; overscroll-behavior:contain; border:none; border-radius:18px;
  box-shadow:0 0 0 1px var(--tf-line),0 6px 40px #0002,0 1px 5px #0001;
  background:var(--dsw-specific-menu,Canvas);backdrop-filter:blur(20px);
  color:var(--tf-ink); font:400 13px/1.55 var(--dsw-font-family,system-ui);
  white-space:normal; text-align:start; cursor:default;
}
.tf-panel button,.tf-panel select { font:inherit; cursor:pointer; border:0; margin:0; color:inherit; padding:0; background:none }
.tf-panel :focus-visible, .tf-trigger:focus-visible{outline:2px solid var(--tf-accent);outline-offset:2px}
.tf-panel .tf-row,.tf-panel .tf-info{display:flex;align-items:center;justify-content:space-between;gap:6px;min-height:36px}
.tf-panel .tf-title{min-height:24px}
.tf-panel .tf-name{font-size:16px;font-weight:620;letter-spacing:-.45px;display:flex;align-items:center;gap:7px}
.tf-panel .tf-name svg{color:var(--tf-accent);width:21px;height:21px}
.tf-panel .tf-title small{font:400 11px system-ui;letter-spacing:0;color:var(--tf-muted)}
.tf-panel .tf-info,.tf-panel .tf-note{color:var(--tf-muted);font-size:12px;line-height:1.55;min-height:0;margin-top:6px}
.tf-panel .tf-info span + span{white-space:nowrap;font-variant-numeric:tabular-nums}
.tf-panel .tf-summary{font-size:13px;line-height:1.6;margin:10px 0;color:var(--tf-muted)}
.tf-panel .tf-footer{border-top:1px solid var(--tf-line);margin-top:13px;padding-top:11px;flex-wrap:wrap;min-height:24px}
.tf-panel .tf-more,.tf-panel .tf-back{display:inline-flex;gap:4px;align-items:center}
.tf-panel .tf-more{font-size:12px;color:var(--tf-muted);min-height:26px}
.tf-panel .tf-back{font-size:14px;font-weight:600}
.tf-panel button.tf-check-toggle{width:100%;min-height:28px;margin-top:6px;color:var(--tf-muted)}
.tf-panel .tf-back:hover,.tf-panel button.tf-check-toggle:hover{color:var(--tf-accent)}
.tf-panel .tf-keys{display:flex;align-items:center;gap:5px}
.tf-panel .tf-keys kbd+kbd{margin-left:6px}
.tf-panel .tf-checks{margin-top:12px;padding:8px 12px 12px;background:var(--tf-soft);border-radius:12px}
.tf-panel .tf-checks strong{font-weight:550;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tf-panel .tf-checks button{flex:none;background:var(--tf-soft);padding:4px 10px;color:var(--tf-accent);border-radius:8px;font-size:12px}
.tf-panel .tf-checks button:hover:not(:disabled){background:var(--tf-line)}
.tf-panel .tf-checks .tf-note{margin:1px 0 6px}
.tf-panel .tf-checks .tf-sample{background:var(--dsw-specific-input-major,Canvas);overflow-wrap:anywhere}
.tf-panel .tf-checks .tf-sample span{color:var(--tf-accent)}
.tf-panel .tf-sample{border-radius:10px;background:var(--tf-soft);padding:9px 12px;margin-top:10px}
.tf-panel .tf-sample kbd{margin-left:8px;color:var(--tf-muted)}
.tf-panel .tf-group{border-bottom:1px solid var(--tf-line);padding:8px 0 12px}
.tf-panel .tf-switch {
  position:relative; flex:none; width:32px; height:19px; border-radius:20px;
  background:color-mix(in srgb,var(--tf-ink) 22%,transparent); transition:background .15s
}
.tf-panel .tf-switch::before {
  content:""; display:block; margin-left:2px; background:#fff; width:15px; height:15px;
  box-shadow:0 1px 3px #0002; border-radius:50%; transition:transform .15s
}
.tf-panel .tf-switch[aria-checked=true]{background:var(--tf-accent)}
.tf-panel .tf-switch[aria-checked=true]::before{transform:translateX(13px)}
.tf-panel button:disabled{cursor:default;opacity:.38}
.tf-panel select{max-width:58%;font-size:12px;outline-offset:3px;text-overflow:ellipsis;text-align:end;color:var(--tf-muted)}
.tf-panel option,.tf-panel optgroup{color:CanvasText;background:Canvas}
.tf-panel .tf-more:hover,.tf-panel select:hover{color:var(--tf-accent)}
.tf-panel input{width:48%; accent-color:var(--tf-accent)}
.tf-panel .tf-segments{background:var(--tf-soft); padding:3px; border-radius:9px;display:flex}
.tf-panel .tf-segments button{padding:2px 8px;font-size:12px; color:var(--tf-muted);font-variant-numeric:tabular-nums}
.tf-panel .tf-segments button[aria-pressed=true]{
  color:var(--tf-ink); border-radius:6px; background:var(--dsw-specific-input-major,Canvas); box-shadow:0 1px 4px #0002
}
.tf-panel .tf-keys{min-height:26px;flex-wrap:wrap;font-size:11px;color:var(--tf-muted)}
.tf-panel kbd{font:500 11px/1.4 system-ui; border:1px solid var(--tf-line); padding:1px 4px; border-radius:5px}
.tf-panel .tf-note{font-size:11.5px}
@media (prefers-reduced-motion:reduce){.tf-panel *, .tf-panel ::before, .tf-trigger{transition:none!important}}
`
