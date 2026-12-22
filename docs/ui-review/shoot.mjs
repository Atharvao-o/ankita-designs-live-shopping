// Screenshots and audits every screen through the Chrome DevTools Protocol. No dependencies.
// usage: node shoot.mjs <outDir> <baseUrl>
// env (all optional, comma separated): ONLY=home,vendor  THEMES=light,dark  SIZES=small,mobile,tablet,laptop,desktop,wide  FULL=0  FAIL=http://localhost:8000 (that API answers 500, to see error states)
// Signed-in screens use the user ids of a LOCAL seeded backend, so they only fill in when the site talks to one.
import { spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [outDir, base] = process.argv.slice(2);
if (!outDir || !base) throw new Error("usage: node shoot.mjs <outDir> <baseUrl>");
mkdirSync(outDir, { recursive: true });
const list = (name, all) => (process.env[name] ? process.env[name].split(",") : all);

const users = {
  user: { id: "user-1", name: "Priya Sharma", email: "user-1@example.test", phone: "+919800000000", role: "user", avatar: "/avatars/avatar-1.png" },
  vendor: { id: "vend-1", name: "Meera Iyer", email: "vend-1@example.test", phone: "+919800000000", role: "vendor", avatar: null },
  fix: { id: "vend-5", name: "Sunita Devi", email: "vend-5@example.test", phone: "+919800000000", role: "vendor", avatar: null },
  admin: { id: "admin-1", name: "Local Admin", email: "admin-1@example.test", phone: "+919800000000", role: "admin", avatar: null }
};
const routes = [
  ["home", "/"], ["explore", "/explore"], ["login", "/login"], ["login-otp", "/login/otp"], ["register", "/register"],
  ["register-vendor", "/register?role=vendor"], ["register-mobile", "/register/mobile"], ["exhibitions", "/exhibitions"],
  ["exhibition-detail", "/exhibition/diwali-bazaar"], ["live-guest", "/live/white-metal-gifts"], ["live-missing", "/live/nope"],
  ["store", "/stalls/rao-kurtis/store"], ["product", "/product/p1"], ["post", "/p/post0"], ["vendor-public", "/v/shubh-white-metal"],
  ["vendor-missing", "/v/nope"], ["cart-empty", "/cart"], ["checkout-guest", "/checkout"], ["success-empty", "/success"],
  ["not-found", "/nope"], ["profile-guest", "/profile"], ["settings-guest", "/settings"],
  ["home-user", "/", "user"], ["live-user", "/live/white-metal-gifts", "user"], ["cart", "/cart", "user"], ["checkout", "/checkout", "user"],
  ["success", "/success", "user"], ["orders", "/orders", "user"], ["profile", "/profile", "user"], ["settings", "/settings", "user"],
  ["vendor", "/vendor", "vendor"], ["vendor-application", "/vendor/application", "vendor"], ["vendor-application-fix", "/vendor/application", "fix"],
  ["vendor-profile", "/vendor/profile", "vendor"], ["vendor-posts", "/vendor/posts", "vendor"], ["vendor-subscription", "/vendor/subscription", "vendor"],
  ["vendor-live-slots", "/vendor/live-slots", "vendor"], ["vendor-exhibitions", "/vendor/exhibitions", "vendor"], ["vendor-stall", "/vendor/stall", "vendor"],
  ["vendor-products", "/vendor/products", "vendor"], ["vendor-orders", "/vendor/orders", "vendor"], ["vendor-live", "/vendor/live", "vendor"],
  ["admin", "/admin", "admin"], ["admin-feed", "/admin/feed", "admin"], ["admin-products", "/admin/products", "admin"],
  ["admin-subscriptions", "/admin/subscriptions", "admin"], ["admin-live-slots", "/admin/live-slots", "admin"], ["admin-exhibitions", "/admin/exhibitions", "admin"],
  ["admin-advertisements", "/admin/advertisements", "admin"], ["admin-vendors", "/admin/vendors", "admin"], ["admin-stalls", "/admin/stalls", "admin"],
  ["admin-orders", "/admin/orders", "admin"], ["admin-analytics", "/admin/analytics", "admin"]
];
const sizes = { small: [360, 740], mobile: [390, 844], tablet: [768, 1024], laptop: [1024, 768], desktop: [1440, 900], wide: [1920, 1080] };
const cart = [
  { id: "p1", productId: "p1", title: "Engraved Pooja Thali Set", image: "/assets/product-diya.svg", price: 1499, compareAtPrice: 1999, quantity: 1, stallId: "white-metal-gifts", vendorId: "v1" },
  { id: "p6", productId: "p6", title: "Temple Jhumka Earrings", image: "/assets/product-jewellery.svg", price: 649, compareAtPrice: 899, quantity: 2, stallId: "temple-jewels", vendorId: "v3" }
];

// Runs inside the page. Returns a list of problems.
function audit() {
  const out = [], W = innerWidth, seen = new Set();
  const add = (k, el, extra = "") => { const t = (el.innerText || el.placeholder || el.getAttribute?.("aria-label") || el.tagName).trim().replace(/\s+/g, " ").slice(0, 40); const m = `${k}: "${t}" ${extra}`; if (!seen.has(m)) { seen.add(m); out.push(m); } };
  const rgba = (c) => { const x = c.match(/rgba?\(([^)]+)\)/); if (x) { const p = x[1].split(/[ ,/]+/).map(Number); return [p[0], p[1], p[2], p[3] ?? 1]; } const y = c.match(/color\(srgb ([^)]+)\)/); if (y) { const p = y[1].split(/[ /]+/).map(Number); return [p[0] * 255, p[1] * 255, p[2] * 255, p[3] ?? 1]; } return null; };
  const lum = (c) => { const f = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  if (document.documentElement.scrollWidth > W + 1 || document.body.scrollWidth > W + 1) out.push(`PAGE-OVERFLOW ${Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)} > ${W}`);
  for (const el of document.querySelectorAll("body *")) {
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    if (!r.width || !r.height || cs.visibility === "hidden" || +cs.opacity === 0 || el.closest("[aria-hidden=true],.sr-only,svg,nextjs-portal")) continue;
    let scroller = el.parentElement, scrollable = false, hiddenBy = false;
    for (; scroller; scroller = scroller.parentElement) { const o = getComputedStyle(scroller).overflowX; if (o === "auto" || o === "scroll") scrollable = true; if (o === "hidden" && scroller !== document.body && scroller !== document.documentElement && scroller.tagName !== "MAIN") hiddenBy = true; }
    if (!scrollable && !hiddenBy && r.right > W + 2 && r.left < W && cs.position !== "fixed") add("OFFSCREEN", el, `right=${Math.round(r.right)}`);
    const text = [...el.childNodes].filter((n) => n.nodeType === 3 && n.data.trim()).map((n) => n.data.trim()).join(" ");
    if (matches(el, "button,a,input,select,[role=button]") && W < 768 && (r.height < 32 || r.width < 24) && cs.display !== "inline" && cs.position !== "absolute" && !(el.type === "checkbox" || el.type === "radio" || el.type === "file")) add("SMALL-TARGET", el, `${Math.round(r.width)}x${Math.round(r.height)}`);
    if (matches(el, "button,a[href]") && !(el.innerText || "").trim() && !el.getAttribute("aria-label") && !el.title && !el.querySelector("img[alt]:not([alt=''])")) add("NO-NAME", el, el.className.toString().slice(0, 50));
    if (text && el.tagName !== "OPTION") {
      if (parseFloat(cs.fontSize) < 11) add("TINY-TEXT", el, cs.fontSize);
      if (!cs.textOverflow.includes("ellipsis") && cs.webkitLineClamp === "none" && cs.overflow === "hidden" && el.scrollWidth > el.clientWidth + 2) add("CLIPPED", el);
      let bg = null, unknown = false, layers = [], alpha = 1;
      for (let p = el; p; p = p.parentElement) { const s = getComputedStyle(p); alpha *= +s.opacity; if (s.backgroundImage !== "none" && !/repeating-linear/.test(s.backgroundImage)) { unknown = true; break; } const c = rgba(s.backgroundColor); if (c && c[3] > 0) { layers.push(c); if (c[3] === 1) break; } if (s.position === "absolute" || s.position === "fixed") { if (!layers.some((l) => l[3] === 1)) { unknown = p.tagName !== "BODY"; if (unknown) break; } } }
      if (!unknown) {
        bg = document.documentElement.classList.contains("dark") ? [11, 11, 17, 1] : [251, 244, 232, 1];
        for (const l of layers.reverse()) bg = over(l, bg);
        const fg = rgba(cs.webkitTextFillColor && cs.webkitTextFillColor !== cs.color ? cs.webkitTextFillColor : cs.color);
        if (fg) { const f = over([fg[0], fg[1], fg[2], fg[3] * alpha], bg), a = lum(f), b = lum(bg), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), big = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.6 && +cs.fontWeight >= 700); if (ratio < (big ? 3 : 4.5) - 0.05) add(el.closest(":disabled,[aria-disabled=true]") ? "DISABLED-CONTRAST" : "CONTRAST", el, `${ratio.toFixed(2)} ${cs.color}`); }
      }
    }
    if (el.tagName === "IMG" && el.complete && !el.naturalWidth) add("BROKEN-IMG", el, el.src.slice(-60));
  }
  function matches(e, s) { return e.matches(s); }
  const h1 = [...document.querySelectorAll("h1")].filter((h) => h.offsetParent).length;
  if (h1 !== 1) out.push(`H1-COUNT ${h1}`);
  return out;
}

const profile = join(tmpdir(), `shoot-profile-${Date.now()}`), port = 9333 + Math.floor(Math.random() * 500);
const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--hide-scrollbars", "--no-first-run", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows"]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let wsUrl;
for (let i = 0; i < 80 && !wsUrl; i++) { await sleep(150); try { wsUrl = (await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl; } catch {} }
const ws = new WebSocket(wsUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map(), sessions = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); } else sessions.get(m.sessionId)?.(m); };
const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const mid = ++id; pending.set(mid, (m) => (m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result))); ws.send(JSON.stringify({ id: mid, method, params, sessionId })); });

const only = list("ONLY", null), jobs = [];
for (const [name, path, role] of routes) if (!only || only.some((o) => (o.endsWith("*") ? name.startsWith(o.slice(0, -1)) : name === o)))
  for (const size of list("SIZES", ["mobile", "desktop"])) for (const theme of list("THEMES", ["light", "dark"])) jobs.push({ name, path, role, size, theme });
const report = {};

async function shoot({ name, path, role, size, theme }) {
  const [w, h] = sizes[size], mobile = w < 768, problems = [];
  const { browserContextId } = await send("Target.createBrowserContext");
  const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId, newWindow: true });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const s = (m, p) => send(m, p, sessionId);
  let open = 0, last = Date.now();
  sessions.set(sessionId, (m) => {
    if (m.method === "Network.requestWillBeSent") { open++; last = Date.now(); }
    if (m.method === "Network.loadingFinished" || m.method === "Network.loadingFailed") { open--; last = Date.now(); }
    if (m.method === "Fetch.requestPaused") s("Fetch.fulfillRequest", { requestId: m.params.requestId, responseCode: m.params.request.method === "OPTIONS" ? 204 : 500, responseHeaders: ["Origin", "Headers", "Methods"].map((h) => ({ name: `Access-Control-Allow-${h}`, value: h === "Headers" ? "authorization,content-type" : "*" })), body: "" }).catch(() => {});
    if (!process.env.FAIL && m.method === "Network.responseReceived" && m.params.response.status >= 500) problems.push(`API-${m.params.response.status} ${new URL(m.params.response.url).pathname}`);
    if (m.method === "Runtime.exceptionThrown") problems.push("EXCEPTION " + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 160));
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") problems.push("CONSOLE " + m.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 200));
  });
  await Promise.all([s("Page.enable"), s("Runtime.enable"), s("Network.enable")]);
  await s("Emulation.setFocusEmulationEnabled", { enabled: true });
  await s("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
  if (mobile) await s("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await s("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }, { name: "prefers-reduced-motion", value: "reduce" }] });
  const user = role && users[role];
  const state = user ? { currentUser: user, authToken: `mvp-token:${user.role}:${user.id}`, cart: user.role === "user" ? cart : [], selectedAvatarId: user.avatar, currentVendor: role === "vendor" ? { id: "v1", userId: user.id, businessName: "Shubh White Metal Gifts", status: "approved" } : role === "fix" ? { id: "v5", userId: user.id, businessName: "Sunita Sweets", status: "changes_requested" } : null } : {};
  await s("Page.addScriptToEvaluateOnNewDocument", { source: `try{localStorage.setItem("ankita-expoverse-theme",${JSON.stringify(theme)});["preAuth","user","vendor","admin"].forEach(r=>localStorage.setItem("ankita-expoverse:tutorial:"+r+":v1","skipped"));if(!localStorage.getItem("ankita-expoverse-store")&&${!!user})localStorage.setItem("ankita-expoverse-store",${JSON.stringify(JSON.stringify({ state, version: 3 }))});}catch(e){}` });
  if (process.env.FAIL) await s("Fetch.enable", { patterns: [{ urlPattern: process.env.FAIL + "/*" }] });
  await s("Page.navigate", { url: base + path });
  const start = Date.now();
  while (Date.now() - start < 12000 && (Date.now() - start < 900 || open > 0 || Date.now() - last < 600)) { await sleep(80); if (Date.now() - start > 5000 && name.includes("live")) break; }
  await sleep(500);
  const { result } = await s("Runtime.evaluate", { expression: `JSON.stringify({p:location.pathname,h:Math.max(document.documentElement.scrollHeight,document.body.scrollHeight),a:(${audit})()})`, returnByValue: true });
  const info = JSON.parse(result.value ?? "{}");
  if (info.p !== path.split("?")[0]) problems.unshift(`REDIRECT ${info.p}`);
  problems.push(...(info.a ?? ["AUDIT FAILED"]));
  const full = process.env.FULL !== "0";
  if (full && info.h > h) { await s("Emulation.setDeviceMetricsOverride", { width: w, height: Math.min(info.h, 6000), deviceScaleFactor: 1, mobile }); await sleep(250); }
  const { data } = await s("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(outDir, `${name}_${size}_${theme}.png`), Buffer.from(data, "base64"));
  report[`${name}_${size}_${theme}`] = problems;
  sessions.delete(sessionId);
  await send("Target.disposeBrowserContext", { browserContextId });
}

const t0 = Date.now(), total = jobs.length;
await Promise.all(Array.from({ length: 6 }, async () => { for (let j; (j = jobs.shift()); ) await shoot(j).catch((e) => (report[`${j.name}_${j.size}_${j.theme}`] = ["FAILED " + e.message])); }));
writeFileSync(join(outDir, "report.json"), JSON.stringify(report, null, 1));
// Group identical problems so one bad shared component reads as one line.
const grouped = {};
for (const [k, v] of Object.entries(report)) for (const p of v) (grouped[p] ??= []).push(k);
for (const [p, k] of Object.entries(grouped).sort((a, b) => b[1].length - a[1].length)) console.log(`${String(k.length).padStart(3)}  ${p}   [${k.slice(0, 2).join(", ")}${k.length > 2 ? ", …" : ""}]`);
console.log(`${total} shots, ${Object.keys(grouped).length} distinct problems, ${Math.round((Date.now() - t0) / 1000)}s`);
await send("Browser.close").catch(() => {}); ws.close(); chrome.kill();
await sleep(500); try { rmSync(profile, { recursive: true, force: true }); } catch {}
