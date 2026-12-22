export type Dates = {
  status: "draft" | "published" | "archived";
  applyOpensAt: Date | null; applyClosesAt: Date | null; campStartsAt: Date | null; campEndsAt: Date | null;
  jamStartsAt: Date | null; jamEndsAt: Date | null; juryDueAt: Date | null; resultsAt: Date | null;
};
export const PHASES = {
  draft: "Taslak", soon: "Yakında", apply: "Başvuru açık", selection: "Aday seçimi", camp: "Eğitim kampı",
  waiting: "Yarışma bekleniyor", jam: "Game Jam sürüyor", jury: "Jüri değerlendirmesi", results: "Sonuçlandı", archived: "Arşiv",
} as const;
export type Phase = keyof typeof PHASES;

const passed = (d: Date | null, now: Date) => d !== null && d <= now;

/** Aşama elle seçilmez, tarihlerden türetilir; bu yüzden tarih değişince her yerde birlikte değişir. */
export function phaseOf(e: Dates, now = new Date()): Phase {
  if (e.status !== "published") return e.status === "draft" ? "draft" : "archived";
  if (passed(e.resultsAt, now)) return "results";
  if (passed(e.jamEndsAt, now)) return "jury";
  if (passed(e.jamStartsAt, now)) return "jam";
  if (passed(e.campEndsAt, now)) return "waiting";
  if (passed(e.campStartsAt, now)) return "camp";
  if (passed(e.applyClosesAt, now)) return "selection";
  if (passed(e.applyOpensAt, now)) return "apply";
  return "soon";
}

/** Geri sayımın hedefleyeceği bir sonraki tarih. */
export function nextMilestone(e: Dates, now = new Date()) {
  const list: [string, Date | null][] = [
    ["Başvurular açılıyor", e.applyOpensAt], ["Başvurular kapanıyor", e.applyClosesAt], ["Kamp başlıyor", e.campStartsAt],
    ["Yarışma başlıyor", e.jamStartsAt], ["Teslim kapanıyor", e.jamEndsAt], ["Sonuçlar açıklanıyor", e.resultsAt],
  ];
  const next = list.filter((x): x is [string, Date] => x[1] !== null && x[1] > now).sort((a, b) => +a[1] - +b[1])[0];
  return next ? { label: next[0], at: next[1] } : null;
}

const ORDER: [keyof Dates, string][] = [
  ["applyOpensAt", "Başvuru açılışı"], ["applyClosesAt", "Başvuru kapanışı"], ["campStartsAt", "Kamp başlangıcı"], ["campEndsAt", "Kamp bitişi"],
  ["jamStartsAt", "Yarışma başlangıcı"], ["jamEndsAt", "Teslim son tarihi"], ["juryDueAt", "Jüri son tarihi"], ["resultsAt", "Sonuç açıklama"],
];
export function dateErrors(e: Partial<Dates>): Record<string, string> {
  const errors: Record<string, string> = {};
  let last: [string, Date] | null = null;
  for (const [key, label] of ORDER) {
    const value = e[key] as Date | null | undefined;
    if (!value) continue;
    if (last && value < last[1]) errors[key] = `${label}, ${last[0].toLocaleLowerCase("tr")} tarihinden önce olamaz.`;
    last = [label, value];
  }
  return errors;
}
