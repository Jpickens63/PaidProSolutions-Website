(() => {
  "use strict";
  // One measured demo session per tab. No cookies, IPs, identifiers from the
  // workspace, typed content, or referrer are sent. Optional feedback is separate.
  const endpoint = "/api/demo-activity";
  const exit = document.getElementById("demo-exit");
  const button = document.getElementById("demo-feedback");
  const dialog = document.getElementById("demo-feedback-dialog");
  const form = document.getElementById("demo-feedback-form");
  if (!exit || !button || !dialog || !form) return;
  const key = "paidpro-lite-demo-activity-v1";
  let state;
  try { state = JSON.parse(sessionStorage.getItem(key)); } catch {}
  if (!state?.id || Date.now() - state.started > 86400000) {
    if (!crypto.randomUUID) return;
    state = {id: crypto.randomUUID(), started: Date.now(), ms: 0, sent: -1, reviewed: false};
  }
  const save = () => { try { sessionStorage.setItem(key, JSON.stringify(state)); } catch {} };
  const active = () => Math.min(7200, Math.ceil(state.ms / 1000));
  const payload = (kind, extra) => JSON.stringify({id: state.id, active: active(), kind, ...extra});
  const post = (kind, extra) => fetch(endpoint, {method:"POST", keepalive:true,
    headers:{"Content-Type":"application/json"}, body:payload(kind, extra)});
  let lastInteraction = -Infinity, last = performance.now();
  let visible = document.visibilityState === "visible";
  function sample() {
    const now = performance.now();
    if (visible) {
      const end = Math.min(now, lastInteraction + 30000);
      state.ms = Math.min(7200000, state.ms + Math.max(0, Math.min(end - last, 1500)));
    }
    last = now;
  }
  function activity(e) {
    if (!e.isTrusted || !visible) return;
    sample();
    lastInteraction = last;
  }
  function flush(unloading = false) {
    if (active() <= state.sent) return;
    save();
    if (unloading && navigator.sendBeacon?.(endpoint, new Blob([payload("usage")],
        {type:"application/json"}))) return;
    const n = active();
    post(n ? "usage" : "open").then(r => {
      if (r.ok) { state.sent = Math.max(state.sent, n); save(); }
    }).catch(() => {});
  }
  const events = ["pointerdown", "keydown", "input", "wheel", "touchstart"];
  function listen(target) {
    for (const event of events) target.addEventListener(event, activity, {capture:true, passive:true});
  }
  listen(document.querySelector("main.client"));
  const iframe = document.getElementById("task-manager-module");
  iframe?.addEventListener("load", () => { try { if (iframe.contentDocument) listen(iframe.contentDocument); } catch {} });
  document.addEventListener("visibilitychange", () => {
    sample();
    visible = document.visibilityState === "visible";
    lastInteraction = -Infinity;
    if (!visible) flush(true);
  });
  window.addEventListener("pagehide", () => { sample(); visible = false; flush(true); });
  window.addEventListener("pageshow", () => { last = performance.now(); visible = document.visibilityState === "visible"; });
  window.setInterval(sample, 1000);
  window.setInterval(() => flush(), 15000);
  save();
  flush();
  let leaving = false;
  const status = form.querySelector("[role=status]");
  const submit = form.querySelector("[type=submit]");
  function open(promptAtExit) {
    leaving = promptAtExit;
    status.textContent = "";
    dialog.showModal();
  }
  function finish() {
    if (leaving) location.assign(exit.href);
    else dialog.close();
  }
  if (typeof dialog.showModal !== "function") return;
  button.hidden = !!state.reviewed;
  button.addEventListener("click", () => open(false));
  exit.addEventListener("click", e => {
    if (state.reviewed || state.ms <= 0 && lastInteraction === -Infinity ||
        e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
    sample();
    flush();
    e.preventDefault();
    open(true);
  });
  form.querySelector("[data-skip]").addEventListener("click", finish);
  dialog.addEventListener("cancel", e => { e.preventDefault(); finish(); });
  form.addEventListener("submit", async e => {
    e.preventDefault();
    submit.disabled = true;
    status.textContent = "Sending feedback…";
    try {
      const r = await post("feedback", {rating:Number(form.elements.rating.value),
        comment:form.elements.comment.value});
      if (!r.ok) throw Error();
      state.reviewed = true;
      save();
      button.hidden = true;
      finish();
    } catch {
      status.textContent = "Couldn’t send feedback. Try again, or choose Skip.";
    } finally {
      submit.disabled = false;
    }
  });
})();
