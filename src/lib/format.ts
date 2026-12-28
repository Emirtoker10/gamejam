const TZ = "Europe/Istanbul";
const make = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("tr-TR", { timeZone: TZ, ...o });
const dt = make({ day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
const d = make({ day: "numeric", month: "long", year: "numeric" });
const short = make({ day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const hm = make({ hour: "2-digit", minute: "2-digit" });
const wd = make({ weekday: "long", day: "numeric", month: "long" });
const dm = make({ day: "numeric", month: "long" });

type D = Date | string | null | undefined;
const wrap = (f: Intl.DateTimeFormat) => (v: D) => (v ? f.format(new Date(v)) : "—");
export const fmtDateTime = wrap(dt), fmtDate = wrap(d), fmtShort = wrap(short), fmtTime = wrap(hm), fmtDay = wrap(wd), fmtDayMonth = wrap(dm);
export const fmtMoney = (n: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(n);
export const fmtNumber = (n: number, digits = 1) => new Intl.NumberFormat("tr-TR", { maximumFractionDigits: digits }).format(n);
export const fmtHours = (min: number) => `${fmtNumber(min / 60, 2)} sa`;
export const fmtSize = (b: number) => (b > 1048576 ? `${fmtNumber(b / 1048576)} MB` : `${Math.ceil(b / 1024)} KB`);
/** datetime-local girdisi için Türkiye saatiyle değer */
export const toLocalInput = (v: D) => (v ? new Date(new Date(v).getTime() + 3 * 3600_000).toISOString().slice(0, 16) : "");
export const dayKey = (v: Date) => toLocalInput(v).slice(0, 10);

const MAP: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", â: "a", î: "i", û: "u" };
export const slugify = (s: string) =>
  s.toLocaleLowerCase("tr").replace(/[çğıöşüâîû]/g, (c) => MAP[c]!).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "kayit";

/** Hiçbir zaman gerçek olamayan, denemeye ayrılmış alan adları (RFC 2606). */
export const isDemoAddress = (email: string) => /[@.](test|example|invalid|localhost)$/i.test(email.trim());
