/**
 * Self-contained HTML test page for the real-time monitoring stream.
 * Served at GET /monitor. Loads the Socket.IO client from the same origin
 * (/socket.io/socket.io.js), authenticates with a manager access token, and
 * renders live events plus REST dashboard snapshots.
 */
export const monitorPageHtml = /* html */ `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>MBank — Live Monitoring</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 14px/1.5 system-ui, sans-serif; background: #0f172a; color: #e2e8f0; }
  header { padding: 16px 24px; background: #1e293b; border-bottom: 1px solid #334155; }
  h1 { margin: 0; font-size: 18px; }
  .sub { color: #94a3b8; font-size: 12px; margin-top: 2px; }
  main { padding: 24px; max-width: 1100px; margin: 0 auto; }
  .row { display: flex; gap: 12px; flex-wrap: wrap; align-items: flex-end; }
  label { display: block; font-size: 12px; color: #94a3b8; margin-bottom: 4px; }
  input { width: 420px; max-width: 100%; padding: 8px 10px; border-radius: 6px; border: 1px solid #334155; background: #0f172a; color: #e2e8f0; }
  button { padding: 8px 16px; border-radius: 6px; border: 0; background: #3b82f6; color: white; cursor: pointer; font-weight: 600; }
  button.secondary { background: #334155; }
  button:disabled { opacity: .5; cursor: not-allowed; }
  .status { display: inline-block; padding: 2px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; }
  .status.on { background: #166534; color: #bbf7d0; }
  .status.off { background: #7f1d1d; color: #fecaca; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-top: 24px; }
  .card { background: #1e293b; border: 1px solid #334155; border-radius: 10px; padding: 16px; }
  .card h2 { margin: 0 0 12px; font-size: 14px; color: #cbd5e1; }
  #events { list-style: none; margin: 0; padding: 0; max-height: 460px; overflow-y: auto; }
  #events li { padding: 8px 10px; border-radius: 6px; margin-bottom: 6px; font-size: 13px; border-left: 3px solid #475569; background: #0f172a; }
  #events li.tx { border-left-color: #3b82f6; }
  #events li.rb { border-left-color: #f59e0b; }
  #events li.alert { border-left-color: #ef4444; }
  #events li.freeze { border-left-color: #0ea5e9; }
  #events li.unfreeze { border-left-color: #22c55e; }
  #events li.support { border-left-color: #a855f7; }
  #events li .t { color: #64748b; font-size: 11px; }
  pre { background: #0f172a; padding: 12px; border-radius: 8px; overflow-x: auto; font-size: 12px; margin: 0; }
  .muted { color: #64748b; }
</style>
</head>
<body>
<header>
  <h1>MBank — Live Monitoring Dashboard</h1>
  <div class="sub">Socket.IO stream + REST snapshots · managers only</div>
</header>
<main>
  <div class="row">
    <div>
      <label>Manager access token (from POST /api/manager/login)</label>
      <input id="token" placeholder="paste manager accessToken here" />
    </div>
    <button id="connectBtn">Connect</button>
    <button id="disconnectBtn" class="secondary" disabled>Disconnect</button>
    <span id="status" class="status off">disconnected</span>
  </div>

  <div class="grid">
    <div class="card">
      <h2>Live events <span class="muted" id="count">(0)</span></h2>
      <ul id="events"></ul>
    </div>
    <div class="card">
      <h2>REST snapshot
        <button id="refreshBtn" class="secondary" style="float:right; padding:4px 10px" disabled>Refresh</button>
      </h2>
      <pre id="snapshot" class="muted">Connect, then Refresh to load /stats and /health.</pre>
    </div>
  </div>
</main>

<script src="/socket.io/socket.io.js"></script>
<script>
  const $ = (id) => document.getElementById(id);
  let socket = null;
  let count = 0;

  function setStatus(on, text) {
    const s = $("status");
    s.className = "status " + (on ? "on" : "off");
    s.textContent = text;
    $("connectBtn").disabled = on;
    $("disconnectBtn").disabled = !on;
    $("refreshBtn").disabled = !on;
  }

  function addEvent(kind, label, data) {
    count++;
    $("count").textContent = "(" + count + ")";
    const li = document.createElement("li");
    li.className = kind;
    li.innerHTML = '<div class="t">' + new Date().toLocaleTimeString() + " · " + label + "</div>" +
      "<div>" + escapeHtml(JSON.stringify(data)) + "</div>";
    const list = $("events");
    list.insertBefore(li, list.firstChild);
  }

  function escapeHtml(s) {
    return s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  }

  $("connectBtn").onclick = () => {
    const token = $("token").value.trim();
    if (!token) { alert("Paste a manager access token first."); return; }
    socket = io("", { auth: { token } });

    socket.on("connect", () => setStatus(true, "connected"));
    socket.on("connected", (d) => addEvent("tx", "connected", d));
    socket.on("transaction:new", (e) => addEvent("tx", "transaction:new", e));
    socket.on("transaction:rolledback", (e) => addEvent("rb", "transaction:rolledback", e));
    socket.on("alert:new", (e) => addEvent("alert", "alert:new", e));
    socket.on("alert:resolved", (e) => addEvent("alert", "alert:resolved", e));
    socket.on("account:frozen", (e) => addEvent("freeze", "account:frozen", e));
    socket.on("account:unfrozen", (e) => addEvent("unfreeze", "account:unfrozen", e));
    socket.on("support:ticket:new", (e) => addEvent("support", "support:ticket:new", e));
    socket.on("support:message:new", (e) => addEvent("support", "support:message:new", e));
    socket.on("disconnect", () => setStatus(false, "disconnected"));
    socket.on("connect_error", (err) => { setStatus(false, "error: " + err.message); });
  };

  $("disconnectBtn").onclick = () => { if (socket) socket.disconnect(); };

  $("refreshBtn").onclick = async () => {
    const token = $("token").value.trim();
    const headers = { Authorization: "Bearer " + token };
    try {
      const [stats, health] = await Promise.all([
        fetch("/api/manager/dashboard/stats", { headers }).then((r) => r.json()),
        fetch("/api/manager/dashboard/health", { headers }).then((r) => r.json()),
      ]);
      $("snapshot").classList.remove("muted");
      $("snapshot").textContent = JSON.stringify({ stats: stats.data, health: health.data }, null, 2);
    } catch (e) {
      $("snapshot").textContent = "Failed to load snapshot: " + e;
    }
  };
</script>
</body>
</html>`;
