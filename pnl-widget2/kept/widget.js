// P&L diário do VWCE: quantidade × (cotação − fecho anterior), com a cotação do Yahoo de hora a hora.
const SYMBOL = "VWCE.DE", NAME = "VWCE", QTY = 334.4906, CUR = "EUR", MARKET_TZ = "Europe/Berlin";
const URL = "https://query1.finance.yahoo.com/v8/finance/chart/" + SYMBOL + "?range=1mo&interval=1d";
// Xetra closes at 17:30. Stuttgart and Frankfurt trade VWCE until 22:00 and 20:00, as the broker does: their latest price stands for today.
const LATE = ["VWCE.SG", "VWCE.F"].map(s => "https://query1.finance.yahoo.com/v8/finance/chart/" + s + "?range=1d&interval=1d");
// With no late quote: VWCE's move after Xetra's close is estimated from VT (the same FTSE world index, in USD, trading in New York) and EUR/USD.
const PROXY = ["VT", "EURUSD=X"].map(s => "https://query1.finance.yahoo.com/v8/finance/chart/" + s + "?range=1d&interval=5m");
const getJson = u => fetch(u).then(x => (x.ok ? x.json() : null)).catch(() => null);
const priceAt = (j, t) => { const r = j?.chart?.result?.[0], ts = r?.timestamp ?? [], c = r?.indicators?.quote?.[0]?.close ?? []; let v = null; ts.forEach((s, i) => { if (s <= t && typeof c[i] === "number") v = c[i]; }); return v; };
const SOURCE = { "VWCE.DE": "Xetra", "VWCE.SG": "Estugarda", "VWCE.F": "Frankfurt" };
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
const iso = day => new Date(day * DAY).toISOString().slice(0, 10);

const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o });
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    round: (icon, label, action, args, o = {}) => Button({ action, args }, Icon(icon, { label, font: 17, color: gray, width: 32, height: 32, ...o })),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };
const { t, second, round, root, gray, muted } = system({ ground: P("#2B1FA8", "#1D1570"), well: P("#211885", "#150F55"), ink: P(INK, INK), gray: P("#FFFFFFB3", "#FFFFFFB3"), accent: P(PROFIT, PROFIT), muted: P("#FFFFFF94", "#FFFFFF82") });

const money = (v, locale) => new Intl.NumberFormat(locale, { style: "currency", currency: CUR, maximumFractionDigits: 0, signDisplay: "exceptZero", notation: Math.abs(v) >= 100000 ? "compact" : "standard" }).format(v);
const price = (v, locale) => new Intl.NumberFormat(locale, { style: "currency", currency: CUR, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
const pct = (v, locale) => new Intl.NumberFormat(locale, { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero" }).format(v);
const tone = v => (v > 0 ? PROFIT : v < 0 ? LOSS : INK);

widget = {
  layout: 2,
  initialState: { log: {}, quote: null },
  refreshMinutes: 60,
  async load(ctx) {
    const late = Promise.all(LATE.map(getJson)), proxy = Promise.all(PROXY.map(getJson));
    const r = await fetch(URL);
    if (!r.ok) throw new Error("Yahoo " + r.status);
    const res = (await r.json())?.chart?.result?.[0], meta = res?.meta;
    if (!meta || typeof meta.regularMarketPrice !== "number") throw new Error("Sem cotação");
    const ts = Array.isArray(res.timestamp) ? res.timestamp : [], cl = res.indicators?.quote?.[0]?.close ?? [];
    // Yahoo can send 2 rows for the same day (the daily bar and a live one): keep 1 row a day, the latest close.
    const byDay = new Map();
    ts.forEach((s, i) => { if (typeof cl[i] === "number") byDay.set(key(s * 1000, MARKET_TZ), cl[i]); });
    const rows = [...byDay.entries()];
    const mk = key((meta.regularMarketTime ?? ts[ts.length - 1] ?? ctx.now / 1000) * 1000, MARKET_TZ);
    const xetraAt = meta.regularMarketTime ?? 0;
    let now = meta.regularMarketPrice, nowAt = xetraAt, src = "Xetra";
    for (const j of await late) {
      const m = j?.chart?.result?.[0]?.meta;
      if (m && typeof m.regularMarketPrice === "number" && m.currency === CUR && m.regularMarketTime > nowAt && key(m.regularMarketTime * 1000, MARKET_TZ) === mk) { now = m.regularMarketPrice; nowAt = m.regularMarketTime; src = SOURCE[m.symbol] ?? "Outra bolsa"; }
    }
    const [vt, fx] = await proxy, vm = vt?.chart?.result?.[0]?.meta, fm = fx?.chart?.result?.[0]?.meta;
    if (vm && fm && typeof vm.regularMarketPrice === "number" && typeof fm.regularMarketPrice === "number" && vm.regularMarketTime > nowAt + 900 && vm.regularMarketTime - xetraAt < 8 * 3600) {
      const vt0 = priceAt(vt, xetraAt), fx0 = priceAt(fx, xetraAt);
      if (vt0 && fx0) { now = Math.round(meta.regularMarketPrice * (vm.regularMarketPrice / vt0) * (fx0 / fm.regularMarketPrice) * 100) / 100; nowAt = vm.regularMarketTime; src = "estimado"; }
    }
    if (rows.length && rows[rows.length - 1][0] === mk) rows[rows.length - 1][1] = now; else rows.push([mk, now]);
    let prev = typeof meta.chartPreviousClose === "number" ? meta.chartPreviousClose : rows[0][1];
    const log = { ...ctx.state.log }, before = rows.length > 1 ? rows[rows.length - 2][1] : prev;
    for (const [d, c] of rows) { log[d] = Math.round(QTY * (c - prev) * 100) / 100; prev = c; }
    ctx.state.log = Object.fromEntries(Object.entries(log).sort(([x], [y]) => (x < y ? -1 : 1)).slice(-400));
    ctx.state.quote = { day: mk, price: now, prev: before, at: ctx.now, src, srcAt: nowAt * 1000 };
  },
  actions: { async refresh(ctx) { await widget.load(ctx); } },
  render(ctx) {
    const f = ctx.family, L = ctx.locale, log = ctx.state.log ?? {}, last = ctx.state.quote;
    const today = dayOf(ctx.now, ctx.timeZone), p = partsOf(today);
    const mday = last ? dayOf(last.day) : today, v = last ? log[last.day] ?? 0 : null;
    const sumOf = days => days.reduce((a, d) => a + (log[iso(d)] ?? 0), 0);
    const monthDays = daysFrom(dayAt(p.year, p.month, 1), p.n), month = sumOf(monthDays), week = sumOf(weekOf(today, 1).filter(d => d <= today));
    const amount = (x, font, weight = "semibold", o = {}) => t(money(x, L), font, weight, { color: tone(x), privacy: true, ...o });
    const label = v === null || mday === today ? "P&L hoje" : "P&L " + sayDay(mday, L, { weekday: f === "small" ? "short" : "long" });
    const heroText = v === null ? "—" : money(v, L), heroSize = f === "small" ? (heroText.length > 6 ? 28 : 34) : heroText.length > 9 ? 28 : 34;
    const hero = VStack({ align: "leading", spacing: 2 }, second(label, 15, { minScale: 0.8 }),
      t(heroText, heroSize, "bold", { color: v === null ? INK : tone(v), contentTransition: "numericText", accentable: true, privacy: true, minScale: 0.6, maxWidth: "infinity", frameAlign: "leading" }));
    const quote = (font = 15, withPct = true) => last
      ? HStack({ spacing: 6 }, t(NAME, font, "semibold", { fixedSize: true }), withPct ? null : second(price(last.price, L), font, { fixedSize: true }), withPct ? t(pct(last.prev ? last.price / last.prev - 1 : 0, L), font, "regular", { color: tone(last.price - last.prev), fixedSize: true }) : null,
          withPct && f !== "small" && last.src ? second((last.src === "estimado" ? "≈ " : "") + price(last.price, L) + " · " + last.src + " " + formatOf(L, { hour: "2-digit", minute: "2-digit", timeZone: ctx.timeZone }).format(new Date(last.srcAt)), 13, { color: muted, minScale: 0.8 }) : null)
      : second("À espera da cotação de " + NAME, font, { lineLimit: 2 });
    const line = (lbl, x, font = 15, lw) => HStack({ spacing: 8 }, second(lbl, font, lw ? { width: lw, frameAlign: "leading" } : { fixedSize: true }), amount(x, font));
    const stale = last && ctx.now - last.at > 2 * 60 * 60000 ? Text({ date: last.at, style: "relative", font: 13, color: muted }) : null;
    const refresh = round("arrow-clockwise", "Atualizar", "refresh", {}, { frameAlign: "topTrailing" });

    const bars = h => {
      const keys = Object.keys(log).sort().slice(-14);
      if (!keys.some(k => log[k])) {
        const wk = weekOf(today, 1);
        return VStack({ spacing: 6, height: h, maxWidth: "infinity", label: "Esta semana" }, Spacer({ minLength: 0 }),
          Dots({ data: wk.map(() => 0), columns: 7, gap: 0.5, today: wk.indexOf(today), maxWidth: "infinity" }),
          HStack({ spacing: 0, maxWidth: "infinity" }, wk.map(d => second(sayDay(d, L, { weekday: "narrow" }), 13, { color: d === today ? INK : muted, maxWidth: "infinity" }))));
      }
      return Chart({ type: "bar", data: keys.map(k => ({ x: k, y: log[k], color: log[k] >= 0 ? PROFIT : LOSS })), goal: 0, xAxis: false, yAxis: false, barRadius: 3, barWidth: 0.6, height: h, maxWidth: "infinity", privacy: true, label: "P&L dos últimos " + keys.length + " dias de bolsa" });
    };

    if (f === "small") return VStack({ ...root, spacing: 0, align: "leading" },
      HStack({ spacing: 0, align: "top" }, hero, HStack({ margin: { top: -4 } }, refresh)), Spacer({ minLength: 4 }),
      quote(15), Spacer({ minLength: 4 }), line("Mês", month, 15));

    if (f === "medium") return HStack({ ...root, spacing: 16, align: "top" },
      VStack({ spacing: 2, align: "leading", maxWidth: "infinity", maxHeight: "infinity" }, hero, Spacer({ minLength: 4 }), quote(15, false), Spacer({ minLength: 4 }), stale ?? line("Mês", month)),
      VStack({ width: 130, spacing: 4, maxHeight: "infinity" }, HStack({ margin: { top: -4, trailing: -4 }, maxWidth: "infinity" }, Spacer(), refresh), bars(80)));

    const xl = f === "extraLarge";
    const top = VStack({ spacing: 8, align: "leading" },
      HStack({ spacing: 16, align: "top" }, hero, VStack({ width: 150 }, bars(61))),
      quote(15),
      HStack({ spacing: 24 }, line("Semana", week), line("Mês", month), Spacer({ minLength: 0 })));
    const monthBlock = () => {
      const first = dayAt(p.year, p.month, 1), lead = (partsOf(first).weekday + 6) % 7, len = partsOf(dayAt(p.year, p.month + 1, 0)).n;
            const data = [...Array(lead).fill(null), ...daysFrom(first, len).map(d => { const x = log[iso(d)]; if (!x || d > today) return 0; return x > 0 ? 1 : 0.35; })];
      const vals = monthDays.map(d => log[iso(d)]).filter(x => x !== undefined), up = vals.filter(x => x > 0).length, down = vals.filter(x => x < 0).length;
      const best = vals.length ? Math.max(...vals) : 0, worst = vals.length ? Math.min(...vals) : 0;
      return HStack({ spacing: 16, align: "top" },
        Dots({ data, columns: 7, gap: 0.3, shape: "rounded", color: PROFIT, empty: { color: INK, opacity: 0.12 }, today: lead + p.n - 1, width: 100, privacy: true, label: "Dias do mês" }),
        VStack({ spacing: 8, align: "leading", maxWidth: "infinity" }, t(formatOf(L, { month: "long", timeZone: "UTC" }).format(new Date(today * DAY)), 15, "semibold"),
          second("Cheio: " + up + " com lucro", 15), second("Claro: " + down + " com perda", 15), line("Melhor", best, 15, 56), line("Pior", worst, 15, 56)));
    };
    const days = Object.keys(log).sort().reverse().slice(0, 30);
    const row = k => HStack({ height: xl ? 36 : 40, maxWidth: "infinity", spacing: 8 },
      t(dayOf(k) === today ? "Hoje" : sayDay(dayOf(k), L), 15, dayOf(k) === today ? "semibold" : "regular", { color: dayOf(k) === today ? INK : gray, maxWidth: "infinity", frameAlign: "leading" }),
      amount(log[k], 15, "semibold", { width: 110, frameAlign: "trailing" }));
    const head = title => ZStack({ align: "topTrailing", ...FULL }, title, HStack({ margin: { trailing: -4 } }, refresh));
    return VStack({ ...root, spacing: 0, align: "leading" }, top, Spacer({ minLength: 12 }),
      xl ? [monthBlock(), Spacer({ minLength: 12 })] : null,
      days.length ? head(List({ id: "days", spacing: 0 }, Header({ height: 32, padding: { trailing: 32 } }, t("Dias de bolsa", 17, "semibold", { maxWidth: "infinity", frameAlign: "leading", minScale: 0.8 }), stale), days.map(row)))
        : head(VStack({ ...FULL, spacing: 6, align: "leading" }, t("Dias de bolsa", 17, "semibold", { height: 32 }), second("Cada dia de bolsa aparece aqui com o seu resultado.", 15, { lineLimit: 2 }), Spacer())));
  },
};
