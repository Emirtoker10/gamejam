import { z } from "zod";

/** Etkinlik bazlı iş kuralı ayarları. Koddaki değerler yalnızca yeni etkinliğin başlangıç önerisidir. */
export const configSchema = z.object({
  application: z.object({
    priorityGrades: z.array(z.number().int().min(0).max(6)).default([2, 3]),
    gradeBonus: z.number().min(0).max(50).default(5),
    returningBonus: z.number().min(0).max(50).default(5),
    requireVerified: z.boolean().default(true),
    inviteDays: z.number().int().min(1).max(60).default(5),
    autoInviteReserve: z.boolean().default(true),
  }).prefault({}),
  attendance: z.object({
    minRate: z.number().min(0).max(100).default(70),
    warnRate: z.number().min(0).max(100).default(80),
    lateAfterMin: z.number().int().min(0).max(240).default(15),
    lateCredit: z.number().min(0).max(100).default(50),
    excused: z.enum(["exclude", "present", "absent"]).default("exclude"),
    qrSeconds: z.number().int().min(10).max(300).default(30),
  }).prefault({}),
  creative: z.object({
    fields: z.array(z.object({
      key: z.string().regex(/^[a-z][a-z0-9_]{1,20}$/, "Anahtar küçük harfle başlamalı."),
      label: z.string().min(1).max(60),
      type: z.enum(["word", "color", "sentence"]),
      count: z.number().int().min(1).max(5),
    })).min(1).max(8).default([
      { key: "kavram", label: "Kavram", type: "word", count: 2 },
      { key: "renk", label: "Renk", type: "color", count: 2 },
      { key: "cumle", label: "Cümle", type: "sentence", count: 1 },
    ]),
  }).prefault({}),
  teams: z.object({
    count: z.number().int().min(1).max(100).default(8),
    programmers: z.number().int().min(0).max(10).default(2),
    designers: z.number().int().min(0).max(10).default(1),
  }).prefault({}),
  jury: z.object({
    minReviews: z.number().int().min(1).max(20).default(2),
    tieBreakers: z.array(z.enum(["top_criterion", "votes", "earliest"])).default(["top_criterion", "votes", "earliest"]),
  }).prefault({}),
  voting: z.object({ enabled: z.boolean().default(true), studentsOnly: z.boolean().default(false) }).prefault({}),
  certificates: z.object({ requireAttendance: z.boolean().default(true), requireSubmission: z.boolean().default(false) }).prefault({}),
  visibility: z.object({ schedule: z.boolean().default(true), teams: z.boolean().default(true), people: z.boolean().default(true) }).prefault({}),
  retention: z.object({ transcriptDays: z.number().int().min(1).max(3650).default(180) }).prefault({}),
});
export type EventConfig = z.output<typeof configSchema>;
export const defaultConfig = () => configSchema.parse({});

export const SECTIONS = {
  countdown: "Geri sayım", about: "Hakkında", timeline: "Aşamalar", schedule: "Eğitim programı", people: "Ekip",
  games: "Oyunlar", rules: "Kurallar", sponsors: "Sponsorlar", faq: "Sık sorulanlar", media: "Kareler",
} as const;
export type SectionKey = keyof typeof SECTIONS;
export type ThemeLayout = { hero: "weave" | "cover" | "plain"; sections: { key: SectionKey; on: boolean }[] };
// "weave" anahtarı kayıtlı temalarda durduğu için korunur; arayüzdeki adı "Kamp sahnesi"dir.
export const defaultLayout = (): ThemeLayout => ({
  hero: "weave", sections: (Object.keys(SECTIONS) as SectionKey[]).map((key) => ({ key, on: true })),
});
export const FONTS = { gabarito: "Gabarito (yuvarlak)", handjet: "Handjet (piksel)", onest: "Onest (sade)", serif: "Serif (klasik)", mono: "Mono (teknik)" } as const;
export type FontKey = keyof typeof FONTS;
