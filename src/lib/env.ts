import { z } from "zod";

/** Ortam değişkenleri tek yerde doğrulanır; eksik/zayıf ayarla uygulama hiç açılmaz. */
const schema = z.object({
  APP_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.url().default("http://localhost:3000"),
  DATABASE_URL: z.string().min(1),
  APP_SECRET: z.string().min(32, "APP_SECRET en az 32 karakter olmalı"),
  STORAGE_DRIVER: z.enum(["disk", "db"]).default("disk"),
  STORAGE_DIR: z.string().default(".data/storage"),
  MAX_UPLOAD_MB: z.coerce.number().positive().default(100),
  STUDENT_EMAIL_DOMAINS: z.string().default("baun.edu.tr,ogr.balikesir.edu.tr,balikesir.edu.tr"),
  SMTP_URL: z.string().optional(),
  MAIL_FROM: z.string().default("Kırk Sekiz <no-reply@localhost>"),
  MAIL_DIR: z.string().default(".data/mail"),
  GITHUB_TOKEN: z.string().optional(),
  GITHUB_API: z.string().default("https://api.github.com"),
  CLAMAV_HOST: z.string().optional(),
  CLAMAV_PORT: z.coerce.number().default(3310),
  GAMES_ORIGIN: z.string().optional(),
  TRUST_PROXY: z.string().default("0"),
  WORKER_INLINE: z.string().default("0"),
  WORKER_ON_REQUEST: z.string().default("0"),
  CRON_SECRET: z.string().min(16).optional(),
}).superRefine((v, ctx) => {
  if (v.APP_ENV === "production" && !v.APP_URL.startsWith("https://") && !v.APP_URL.startsWith("http://localhost")) {
    ctx.addIssue({ code: "custom", path: ["APP_URL"], message: "Üretimde APP_URL https:// olmalı" });
  }
});

/** Vercel: kalıcı disk ve sürekli çalışan süreç yoktur, gövde sınırı 20 MB'dir. Açıkça verilen ayar her zaman önceliklidir. */
const platformDefaults = (): Record<string, string> => (process.env.VERCEL ? {
  APP_ENV: "production", STORAGE_DRIVER: "db", MAIL_DIR: "/tmp/mail", MAX_UPLOAD_MB: "19", TRUST_PROXY: "1", WORKER_ON_REQUEST: "1",
  ...(process.env.VERCEL_PROJECT_PRODUCTION_URL && { APP_URL: `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` }),
} : {});

function load() {
  // Boş dizgeler "tanımsız" sayılır (.env dosyasında SMTP_URL= gibi)
  const raw = { ...platformDefaults(), ...Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== "")) };
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`Ortam ayarları geçersiz:\n${parsed.error.issues.map((i) => `- ${i.path.join(".")}: ${i.message}`).join("\n")}`);
  }
  return parsed.data;
}

let cached: z.infer<typeof schema> | undefined;
export const env = new Proxy({} as z.infer<typeof schema>, {
  get: (_t, key: string) => (cached ??= load())[key as keyof z.infer<typeof schema>],
});

/** Barındırmanın izin verdiği üst sınıra göre kısılmış yükleme sınırı (MB). */
export const uploadMb = (wanted: number) => Math.min(wanted, env.MAX_UPLOAD_MB);
export const isHttps = () => env.APP_URL.startsWith("https://");
export const studentDomains = () => env.STUDENT_EMAIL_DOMAINS.split(",").map((d) => d.trim().toLowerCase()).filter(Boolean);
export const isStudentEmail = (email: string) => studentDomains().includes(email.toLowerCase().split("@")[1] ?? "");
