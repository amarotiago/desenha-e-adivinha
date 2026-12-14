// Profit & Loss diário: regista o resultado de cada dia com botões de + e −.
const CUR = "EUR", STEPS = [-100, -10, 10, 100], SMALL_STEPS = [-10, 10];
const P = (light, dark) => ({ light, dark });
const PROFIT = "#7DF5D5", LOSS = "#FFA39B", INK = "#FFFFFF";
const key = (ms, tz) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(ms));
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const daysFrom = (first, n) => Array.from({ length: n }, (_, i) => first + i);
const weekOf = (day, firstWeekday = 0) => daysFrom(day - (partsOf(day).weekday - firstWeekday + 7) % 7, 7);
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });
const iso = day => new Date(day * DAY).toISOString().slice(0, 10);

const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o }), pill = (label, color, { icon, font = 15, ...o }) => HStack({ spacing: 6, clip: "capsule", ...o }, icon ? Icon(icon, { font: 17, weight: "semibold", color }) : null, t(label, font, "semibold", { color, padding: { trailing: icon ? 4 : 0 } }));
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    main: (label, action, args, o = {}) => Button({ action, args }, pill(label, ground, { height: 40, padding: { horizontal: 16 }, background: ink, ...o })),
    quiet: (label, action, args, o = {}) => Button({ action, args }, pill(label, ink, { height: 32, padding: { horizontal: 12 }, border: { color: { color: ink, opacity: 0.2 }, width: 1 }, ...o })),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };
const { t, second, quiet, root, gray, muted, well } = system({ ground: P("#2B1FA8", "#1D1570"), well: P("#211885", "#150F55"), ink: P(INK, INK), gray: P("#FFFFFFB3", "#FFFFFFB3"), accent: P(PROFIT, PROFIT), muted: P("#FFFFFF94", "#FFFFFF82") });

const money = (v, locale) => new Intl.NumberFormat(locale, { style: "currency", currency: CUR, maximumFractionDigits: 0, signDisplay: "exceptZero", notation: Math.abs(v) >= 100000 ? "compact" : "standard" }).format(v);
const tone = v => (v > 0 ? PROFIT : v < 0 ? LOSS : INK);
const word = v => (v > 0 ? "Lucro hoje" : v < 0 ? "Prejuízo hoje" : "P&L hoje");

widget = {
  layout: 2,
  initialState: { log: {}, last: null },
  refreshMinutes: 720,
  timeline(ctx) { return midnights(ctx.now); },
  actions: {
    add(ctx, a) {
      const s = ctx.state, k = key(ctx.now, ctx.timeZone);
      const log = { ...s.log, [k]: (s.log[k] ?? 0) + a.by };
      s.log = Object.fromEntries(Object.entries(log).sort(([x], [y]) => (x < y ? -1 : 1)).slice(-400));
      s.last = { k, by: a.by };
    },
    undo(ctx) {
      const s = ctx.state, l = s.last;
      if (!l || s.log[l.k] === undefined) { s.last = null; return; }
      const v = s.log[l.k] - l.by, log = { ...s.log };
      if (v === 0 && l.k !== key(ctx.now, ctx.timeZone)) delete log[l.k]; else log[l.k] = v;
      s.log = log; s.last = null;
    },
  },
  render(ctx) {
    const f = ctx.family, W = ctx.width, H = ctx.height, L = ctx.locale, log = ctx.state.log ?? {};
    const today = dayOf(ctx.now, ctx.timeZone), tk = iso(today), v = log[tk] ?? 0, p = partsOf(today);
    const sumOf = days => days.reduce((a, d) => a + (log[iso(d)] ?? 0), 0);
    const monthDays = daysFrom(dayAt(p.year, p.month, 1), p.n), month = sumOf(monthDays), week = sumOf(weekOf(today, 1).filter(d => d <= today));
    const amount = (x, font, weight = "semibold", o = {}) => t(money(x, L), font, weight, { color: tone(x), privacy: true, monospacedDigit: true, ...o });
    const heroText = money(v, L), heroSize = f === "small" ? (heroText.length > 6 ? 28 : 34) : heroText.length > 9 ? 28 : 34;
    const hero = VStack({ align: "leading", spacing: 2 }, second(word(v)),
      t(heroText, heroSize, "bold", { color: tone(v), contentTransition: "numericText", accentable: true, privacy: true, minScale: 0.6, maxWidth: "infinity", frameAlign: "leading" }));
    const line = (label, x, font = 15, lw) => HStack({ spacing: 8 }, second(label, font, lw ? { width: lw, frameAlign: "leading" } : { fixedSize: true }), amount(x, font));
    const step = (by, h) => quiet((by > 0 ? "+" : "−") + Math.abs(by), "add", { by }, { height: h, padding: 0, maxWidth: "infinity", color: by > 0 ? PROFIT : LOSS, border: { color: { color: INK, opacity: 0.25 }, width: 1 } });
    const undo = side => Button({ action: "undo", hidden: !ctx.state.last }, Icon("arrow-bend-up-left", { label: "Desfazer", font: 17, weight: "semibold", color: INK, width: side, height: side, border: { color: "#FFFFFF40", width: 1 }, clip: "circle" }));
    const controls = (steps, h) => HStack({ spacing: 8, maxWidth: "infinity", margin: { horizontal: -4, bottom: -4 } }, steps.map(by => step(by, h)), undo(h));

    // Bars around a zero line: profit rises, loss falls.
    const bars = (n, h) => {
      const days = daysFrom(today - n + 1, n);
      if (days.every(d => !log[iso(d)])) {
        const wk = weekOf(today, 1);
        return VStack({ spacing: 6, height: h, maxWidth: "infinity", label: "Esta semana" }, Spacer({ minLength: 0 }),
          Dots({ data: wk.map(() => 0), columns: 7, gap: 0.5, today: wk.indexOf(today), maxWidth: "infinity" }),
          HStack({ spacing: 0, maxWidth: "infinity" }, wk.map(d => second(sayDay(d, L, { weekday: "narrow" }), 13, { color: d === today ? INK : muted, maxWidth: "infinity" }))));
      }
      return Chart({ type: "bar", data: days.map((d, i) => { const x = log[iso(d)] ?? 0; return { x: String(i), y: x, color: x >= 0 ? PROFIT : LOSS }; }), goal: 0, xAxis: false, yAxis: false, barRadius: 3, barWidth: 0.6, height: h, maxWidth: "infinity", privacy: true, label: "P&L dos últimos " + n + " dias" });
    };

    if (f === "small") return VStack({ ...root, spacing: 0, align: "leading" }, hero, Spacer({ minLength: 4 }), line("Mês", month, 13), Spacer({ minLength: 8 }), controls(SMALL_STEPS, 36));

    if (f === "medium") return VStack({ ...root, spacing: 0, align: "leading" },
      HStack({ spacing: 16, align: "top" }, VStack({ spacing: 2, align: "leading", maxWidth: "infinity" }, hero, line("Mês", month)),
        VStack({ width: 150 }, bars(14, 81))),
      Spacer({ minLength: 8 }), controls(STEPS, 36));

    // Large and extraLarge: hero with totals, the bars, buttons, then every logged day.
    const xl = f === "extraLarge";
    const top = VStack({ spacing: 8, align: "leading", height: 87 }, HStack({ spacing: 16, align: "top" }, hero, VStack({ width: 150 }, bars(14, 61))),
      HStack({ spacing: 24 }, line("Semana", week), line("Mês", month), Spacer({ minLength: 0 })));
    const monthBlock = () => {
      const first = dayAt(p.year, p.month, 1), lead = (partsOf(first).weekday + 6) % 7, len = partsOf(dayAt(p.year, p.month + 1, 0)).n;
      const data = [...Array(lead).fill(null), ...daysFrom(first, len).map(d => { const x = log[iso(d)]; if (!x || d > today) return 0; const a = Math.round(40 + 60 * Math.min(1, Math.abs(x) / Math.max(1, ...monthDays.map(m => Math.abs(log[iso(m)] ?? 0))))); return (x > 0 ? PROFIT : LOSS) + Math.round(a * 2.55).toString(16).padStart(2, "0"); })];
      const vals = monthDays.map(d => log[iso(d)]).filter(x => x !== undefined), up = vals.filter(x => x > 0).length, down = vals.filter(x => x < 0).length;
      const best = vals.length ? Math.max(...vals) : 0, worst = vals.length ? Math.min(...vals) : 0;
      return HStack({ spacing: 16, align: "top" },
        VStack({ spacing: 0, align: "leading", width: 100 },
          Dots({ data, columns: 7, gap: 0.3, shape: "rounded", color: PROFIT, empty: { color: INK, opacity: 0.12 }, today: lead + p.n - 1, width: 100, privacy: true, label: "Dias do mês" })),
        VStack({ spacing: 8, align: "leading", maxWidth: "infinity" }, t(formatOf(L, { month: "long", timeZone: "UTC" }).format(new Date(today * DAY)), 15, "semibold"), second(up + (up === 1 ? " dia" : " dias") + " ▲  ·  " + down + (down === 1 ? " dia" : " dias") + " ▼", 15), line("Melhor", best, 15, 56), line("Pior", worst, 15, 56)));
    };
    const days = daysFrom(today - 29, 30).reverse().map(iso);
    const fixed = 87 + 8 + 40 + 8 + (xl ? 102 + 12 : 0), listH = H - 40 - fixed, per = xl ? 6 : 4, rowH = Math.max(32, Math.min(56, Math.floor((listH - 32) / per)));
    const row = k => HStack({ height: rowH, maxWidth: "infinity", spacing: 8 },
      t(k === tk ? "Hoje" : sayDay(dayOf(k), L), 15, k === tk ? "semibold" : "regular", { color: k === tk ? INK : gray, maxWidth: "infinity", frameAlign: "leading" }), log[k] === undefined ? second("—", 15, { color: muted, width: 110, frameAlign: "trailing" }) : amount(log[k], 15, "semibold", { width: 110, frameAlign: "trailing" }));
    return VStack({ ...root, spacing: 0, align: "leading" }, top, Spacer({ minLength: 8 }), controls(STEPS, 40), Spacer({ minLength: 8 }),
      xl ? [monthBlock(), Spacer({ minLength: 12 })] : null,
      days.length ? List({ id: "days", spacing: 0 }, Header({ height: 32 }, t("Últimos 30 dias", 17, "semibold", { maxWidth: "infinity", frameAlign: "leading", minScale: 0.8 })), days.map(row))
        : VStack({ ...FULL, spacing: 6, align: "leading" }, t("Últimos 30 dias", 17, "semibold"), second("O resultado de hoje aparece aqui ao primeiro toque.", 15, { lineLimit: 2 }), Spacer()));
  },
};
