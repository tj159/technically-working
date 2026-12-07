// Shotgun site: demo replay, car picker, news ticker. No tracking, no cookies.
const BETA_URL = "https://docs.google.com/forms/d/e/1FAIpQLSf_v4q4C4AEOqCunC9rOSulsGHhb2ZGJd-_NFyrj95nTId2Gg/viewform";
document.querySelectorAll("[data-beta]").forEach(a => { a.href = BETA_URL; a.target = "_blank"; a.rel = "noopener"; });

// ---------- simulated drive (120 s loop) ----------
const wave = (t, p, a = 1) => Math.sin((t / p) * Math.PI * 2) * a;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function drive(t) {
  const s = t % 120;
  const climb = s > 40 && s < 95 ? Math.min(1, (s - 40) / 30) * (s < 85 ? 1 : (95 - s) / 10) : 0;
  const speed = clamp(58 + wave(t, 23, 6) + (s < 8 ? -50 + s * 6 : 0) - climb * 6, 0, 80);
  const rpm = 1500 + speed * 14 + climb * 650 + wave(t, 7, 80);
  const gear = speed < 12 ? 2 : speed < 25 ? 3 : speed < 40 ? 4 : climb > 0.5 ? 5 : 6;
  const load = clamp(28 + climb * 55 + wave(t, 5, 6), 5, 98);
  const mpg = clamp(24 - climb * 15 + wave(t, 9, 2.2) - (s < 8 ? 10 : 0), 3, 45);
  const volt = 14.1 + wave(t, 13, 0.12) - ((s > 70 && s < 73) || (s > 104 && s < 106) ? 2.3 : 0);
  return {
    speed, rpm, gear, load, mpg, volt,
    trans: 178 + climb * 62 + wave(t, 17, 2),
    coolant: 196 + climb * 16 + wave(t, 19, 1.5),
    oil: 205 + climb * 28 + wave(t, 29, 2),
    fuel: 62 - (t % 600) / 60,
    flow: clamp(1.2 + climb * 3.8 + wave(t, 6, 0.25), 0.3, 8),
    avg: 21.4 + wave(t, 60, 0.6),
    cost: 1.2 + (t % 600) * 0.012,
    throttle: clamp(18 + climb * 45 + wave(t, 4, 5), 0, 100),
    iat: 74 + climb * 9,
    trim: 3.1 + wave(t, 11, 1.4) + ((s > 70 && s < 73) ? 6 : 0),
    range: 330 - (t % 600) / 4,
    outside: 41,
  };
}

const T = (id, label, unit, key, dec = 0, warn, bad, low = false) => ({ id, label, unit, key, dec, warn, bad, low });
const PRESETS = {
  tow: { hint: "Climbing a grade with a trailer: watch transmission temperature turn orange, then red.", tiles: [
    T("trans", "Trans temp", "°F", "trans", 0, 215, 235), T("coolant", "Coolant", "°F", "coolant", 0, 220, 235), T("oil", "Oil temp", "°F", "oil", 0, 240, 260),
    T("gear", "Gear", "", "gear"), T("speed", "Speed", "mph", "speed"), T("rpm", "RPM", "", "rpm"),
    T("volt", "Battery", "V", "volt", 1, 12.4, 12.0, true), T("mpg", "MPG now", "", "mpg", 1), T("fuel", "Fuel", "%", "fuel", 0, 20, 10, true)]},
  eco: { hint: "Watch mpg drop on the climb and recover on the flat. The drive summary turns this into a score.", tiles: [
    T("mpg", "MPG now", "", "mpg", 1, 12, 8, true), T("avg", "MPG drive", "", "avg", 1), T("cost", "This drive", "$", "cost", 2),
    T("flow", "Fuel flow", "gal/h", "flow", 1, 3.5, 4.5), T("speed", "Speed", "mph", "speed"), T("rpm", "RPM", "", "rpm"),
    T("load", "Engine load", "%", "load", 0, 70, 85), T("throttle", "Throttle", "%", "throttle"), T("fuel", "Fuel", "%", "fuel", 0, 20, 10, true)]},
  volt: { hint: "The battery voltage dips for a few seconds every so often. Shotgun warns you and the recording keeps the proof.", tiles: [
    T("volt", "Battery", "V", "volt", 1, 13.2, 12.4, true), T("rpm", "RPM", "", "rpm"), T("trim", "Fuel trim", "%", "trim", 1, 8, 12),
    T("coolant", "Coolant", "°F", "coolant", 0, 220, 235), T("load", "Engine load", "%", "load"), T("iat", "Intake air", "°F", "iat"),
    T("speed", "Speed", "mph", "speed"), T("gear", "Gear", "", "gear"), T("fuel", "Fuel", "%", "fuel", 0, 20, 10, true)]},
  daily: { hint: "A calm everyday layout: the few numbers worth a glance.", tiles: [
    T("speed", "Speed", "mph", "speed"), T("mpg", "MPG now", "", "mpg", 1), T("fuel", "Fuel", "%", "fuel", 0, 20, 10, true),
    T("coolant", "Coolant", "°F", "coolant", 0, 220, 235), T("range", "Range", "mi", "range"), T("volt", "Battery", "V", "volt", 1, 12.4, 12.0, true),
    T("oil", "Oil temp", "°F", "oil", 0, 240, 260), T("outside", "Outside", "°F", "outside"), T("gear", "Gear", "", "gear")]},
};

function state(def, v) {
  if (def.warn == null) return "";
  if (def.low) return v <= def.bad ? "bad" : v <= def.warn ? "warn" : "ok";
  return v >= def.bad ? "bad" : v >= def.warn ? "warn" : "ok";
}
function fmt(def, v) {
  if (def.key === "gear") return String(v);
  return def.unit === "$" ? v.toFixed(2) : v.toFixed(def.dec);
}
function render(el, defs, d) {
  if (el.children.length !== defs.length || el.dataset.p !== defs.map(x => x.id).join()) {
    el.innerHTML = defs.map(x => `<div class="tile"><span class="l">${x.label}</span><span class="v"></span></div>`).join("");
    el.dataset.p = defs.map(x => x.id).join();
  }
  defs.forEach((def, i) => {
    const v = d[def.key], tile = el.children[i];
    tile.className = "tile " + state(def, v);
    const unit = def.unit && def.unit !== "$" ? `<small>${def.unit}</small>` : "";
    tile.querySelector(".v").innerHTML = (def.unit === "$" ? "$" : "") + fmt(def, v) + unit;
  });
}

let preset = "tow";
const slots = {
  hero: () => PRESETS.tow.tiles.slice(0, 6),
  lock: () => PRESETS.tow.tiles.slice(0, 6),
  phone: () => PRESETS[preset].tiles,
  carplay: () => PRESETS[preset].tiles.slice(0, 9),
  lock2: () => PRESETS[preset].tiles.slice(0, 6),
};
const start = performance.now();
function frame() {
  const d = drive((performance.now() - start) / 1000 * 1.6);
  document.querySelectorAll("[data-tiles]").forEach(el => {
    const f = slots[el.dataset.tiles];
    if (f && el.offsetParent !== null) render(el, f(), d);
  });
}
setInterval(frame, 500); frame();

const hint = document.getElementById("presetHint");
function setPreset(p) {
  preset = p; hint.textContent = PRESETS[p].hint;
  document.querySelectorAll("#presets .chip").forEach(c => c.classList.toggle("on", c.dataset.preset === p));
  frame();
}
document.querySelectorAll("#presets .chip").forEach(c => c.onclick = () => setPreset(c.dataset.preset));
setPreset("tow");

document.querySelectorAll("[data-device]").forEach(b => b.onclick = () => {
  document.querySelectorAll("[data-device]").forEach(x => x.classList.toggle("on", x === b));
  document.getElementById("phone").hidden = b.dataset.device !== "phone";
  document.getElementById("carplay").hidden = b.dataset.device !== "carplay";
  frame();
});
const titles = { dash: "Dashboard", codes: "Codes", drives: "Drives", lock: "" };
document.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => {
  document.querySelectorAll("[data-tab]").forEach(x => x.classList.toggle("on", x === b));
  document.querySelectorAll(".view").forEach(v => v.classList.toggle("on", v.dataset.view === b.dataset.tab));
  document.getElementById("appTitle").textContent = titles[b.dataset.tab];
  frame();
});
document.getElementById("clearBtn").onclick = e => {
  e.target.textContent = "Cleared"; e.target.classList.add("done");
  document.getElementById("clearNote").textContent = "Done. If the cause is still there, the code comes back after a drive or two.";
};
document.querySelectorAll("[data-tag]").forEach(b => b.onclick = () => {
  b.classList.toggle("on"); b.textContent = b.classList.contains("on") ? "Business" : "Mark as business";
});

// ---------- news ----------
fetch("news.json").then(r => r.json()).then(items => {
  const nice = s => new Date(s + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const row = items.map(i => `<span><b>${nice(i.date)}</b>${i.text}</span>`).join("");
  document.getElementById("ticker").innerHTML = row + row;
  document.getElementById("newslist").innerHTML = items.map(i => `<li><time>${nice(i.date)}</time><span>${i.text}</span></li>`).join("");
}).catch(() => {});

// ---------- car picker ----------
const makeSel = document.getElementById("make"), modelSel = document.getElementById("model"),
      yearSel = document.getElementById("year"), out = document.getElementById("carResult");
const thisYear = new Date().getFullYear() + 1;
yearSel.innerHTML = '<option value="">Year</option>' +
  Array.from({ length: thisYear - 1995 }, (_, i) => `<option>${thisYear - i}</option>`).join("") +
  '<option value="1990">Before 1996</option>';
let cars = {};
fetch("cars.json").then(r => r.json()).then(c => {
  cars = c;
  makeSel.innerHTML += Object.keys(c).sort().map(m => `<option>${m}</option>`).join("") + '<option value="other">Other make</option>';
});
makeSel.onchange = () => {
  const list = cars[makeSel.value] || [];
  modelSel.disabled = !makeSel.value;
  modelSel.innerHTML = '<option value="">Choose a model</option>' + list.map(m => `<option>${m}</option>`).join("") +
    '<option value="other">Other model</option>';
  check();
};
modelSel.onchange = yearSel.onchange = check;
function check() {
  const mk = makeSel.value, md = modelSel.value, yr = +yearSel.value;
  if (!mk || !md || !yr) { out.classList.remove("show"); return; }
  const name = `${yr >= 1996 ? yr : ""} ${mk === "other" ? "your car" : mk} ${md === "other" ? "" : md}`.trim();
  let html;
  if (yr < 1996) {
    html = `<h3>${name}<span class="badge no">Not supported</span></h3><p>OBD-II became standard in 1996 in the US, and Shotgun needs it. Older cars use different connectors and protocols.</p>`;
  } else if (mk === "Tesla") {
    html = `<h3>${name}<span class="badge no">Not yet</span></h3><p>Teslas don't have a standard OBD-II port, so a normal adapter won't plug in. We haven't tested Teslas yet.</p>`;
  } else if (md !== "other" && (cars[mk] || []).includes(md)) {
    html = `<h3>${name}<span class="badge yes">Make-specific data</span></h3><p>Everything standard, plus extra values the community has mapped for this model (often transmission temperature, oil temperature or battery data).</p>
      <ul><li>Live gauges on CarPlay and the Lock Screen</li><li>Codes, freeze frame and readiness</li><li>Drive log, fuel cost and mpg</li><li>Extra ${mk} ${md} values</li></ul>`;
  } else {
    html = `<h3>${name}<span class="badge gen">Standard OBD-II</span></h3><p>The standard values every car since 1996 reports: speed, RPM, coolant temperature, voltage, fuel level, load, fuel trims and more, plus codes and the drive log. Extra make-specific values aren't mapped for this model yet. Tell us your car in the beta form and we'll prioritize it.</p>`;
  }
  out.innerHTML = html + `<p class="fine">Results come from the open vehicle database Shotgun uses. Real support can vary by engine and trim; the beta will tell.</p>`;
  out.classList.add("show");
}
