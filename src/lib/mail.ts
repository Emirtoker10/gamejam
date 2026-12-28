import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import nodemailer, { type Transporter } from "nodemailer";
import { db, t, type Exec } from "@/db/client";
import { decrypt, encrypt } from "./crypto";
import { env } from "./env";
import { fmtDateTime, isDemoAddress } from "./format";

/** Varsayılan şablonlar; organizatör her birini etkinlik bazında değiştirebilir. {{…}} değişkenleri doldurulur. */
export const TEMPLATES = {
  magic: { label: "Giriş bağlantısı", subject: "Kırk Sekiz giriş bağlantınız", body: "Merhaba,\n\nDevam etmek için bağlantıyı açın:\n{{link}}\n\nBağlantı 30 dakika geçerlidir ve bir kez kullanılabilir. Bu isteği siz yapmadıysanız e-postayı yok sayın." },
  reset: { label: "Parola sıfırlama", subject: "Parola sıfırlama", body: "Merhaba {{ad}},\n\nYeni parola belirlemek için:\n{{link}}\n\nBağlantı 1 saat geçerlidir ve bir kez kullanılabilir." },
  account: { label: "Hesap açıldı", subject: "Kırk Sekiz hesabınız açıldı", body: "Merhaba {{ad}},\n\nAdınıza hesap açıldı. Parolanızı belirleyin:\n{{link}}\n\nBağlantı 7 gün geçerlidir ve bir kez kullanılabilir." },
  application_received: { label: "Başvuru alındı", subject: "{{etkinlik}}: başvurunuz alındı", body: "Merhaba {{ad}},\n\n{{etkinlik}} başvurunuz bize ulaştı. {{tarih}} tarihine kadar güncelleyebilirsiniz.\n\nDurumunuzu izleyin: {{adres}}" },
  application_accepted: { label: "Kabul", subject: "{{etkinlik}}: kabul edildiniz", body: "Merhaba {{ad}},\n\n{{etkinlik}} için kabul edildiniz. Yerinizi korumak için {{tarih}} tarihine kadar katılımınızı onaylayın.\n\n{{link}}\n\nBağlantı bir kez kullanılabilir; hesabınızın parolasını burada belirlersiniz." },
  application_reserve: { label: "Yedek liste", subject: "{{etkinlik}}: yedek listedesiniz", body: "Merhaba {{ad}},\n\n{{etkinlik}} için yedek listedesiniz (sıra: {{sira}}). Yer açılırsa size davet göndereceğiz." },
  application_rejected: { label: "Ret", subject: "{{etkinlik}}: başvuru sonucunuz", body: "Merhaba {{ad}},\n\n{{etkinlik}} için bu kez yer açamadık. Sonraki etkinliğe yeniden başvurursanız önceki başvurunuz öncelik sağlar." },
  announcement: { label: "Duyuru", subject: "{{etkinlik}}: {{baslik}}", body: "{{metin}}\n\n{{adres}}" },
  reminder: { label: "Hatırlatma", subject: "{{etkinlik}}: {{baslik}}", body: "Merhaba {{ad}},\n\n{{metin}}\n\n{{adres}}" },
} as const;
export type TemplateKey = keyof typeof TEMPLATES;

export const fill = (template: string, vars: Record<string, string>) =>
  template.replace(/\{\{(\w+)\}\}/g, (all, k: string) => (k === "link" ? all : vars[k] ?? ""));

type Mail = {
  template: TemplateKey; to: string; userId?: string | null; eventId?: string | null;
  vars?: Record<string, string | Date>; link?: string; dedupeKey?: string;
};

/** Giden kutusu deseni: e-posta, iş kaydıyla aynı transaction'da kuyruğa girer; gönderim hatası kaydı bozamaz. */
export async function queueMail(tx: Exec, mail: Mail) {
  const rows = await tx.select().from(t.emailTemplates).where(and(
    eq(t.emailTemplates.key, mail.template),
    or(isNull(t.emailTemplates.eventId), mail.eventId ? eq(t.emailTemplates.eventId, mail.eventId) : sql`false`)));
  const tpl = rows.find((r) => r.eventId) ?? rows[0] ?? TEMPLATES[mail.template];
  const vars = Object.fromEntries(Object.entries(mail.vars ?? {}).map(([k, v]) => [k, v instanceof Date ? fmtDateTime(v) : v]));
  await tx.insert(t.emails).values({
    eventId: mail.eventId ?? null, userId: mail.userId ?? null, toAddress: mail.to, template: mail.template,
    subject: fill(tpl.subject, vars).replace(/[\r\n]+/g, " "), body: fill(tpl.body, vars),
    secret: mail.link ? encrypt(mail.link) : null, dedupeKey: mail.dedupeKey ?? null,
  }).onConflictDoNothing({ target: t.emails.dedupeKey });
}

let transport: Transporter | undefined;
/** Testler gönderim hatasını bununla benzetir. */
export const mailer = {
  async send(message: { id: string; to: string; subject: string; text: string }) {
    // Örnek hesapların adresi gerçek değildir; onlara giden iletiler SMTP açıkken de dosyaya yazılır.
    if (!env.SMTP_URL || isDemoAddress(message.to)) {
      await mkdir(env.MAIL_DIR, { recursive: true });
      const eml = `To: ${message.to}\nSubject: ${message.subject}\nDate: ${new Date().toISOString()}\n\n${message.text}\n`;
      await writeFile(path.join(/* turbopackIgnore: true */ env.MAIL_DIR, `${Date.now()}-${message.id.slice(0, 8)}.eml`), eml);
      return;
    }
    transport ??= nodemailer.createTransport(env.SMTP_URL, { connectionTimeout: 10_000, socketTimeout: 20_000 } as object);
    await transport.sendMail({ from: env.MAIL_FROM, to: message.to, subject: message.subject, text: message.text, messageId: `<${message.id}@ilmek>` });
  },
};

export const MAX_ATTEMPTS = 5;

export async function deliverPending(limit = 20) {
  // SKIP LOCKED: birden fazla işleyici aynı e-postayı iki kez almaz. "sending"de 5 dk takılan kayıt yeniden alınır.
  const { rows } = await db.execute<{ id: string }>(sql`
    update emails set status = 'sending', attempts = attempts + 1, next_attempt_at = now() + interval '5 minutes'
    where id in (select id from emails where status in ('queued','sending') and next_attempt_at <= now()
                 order by created_at limit ${limit} for update skip locked) returning id`);
  let sent = 0;
  await Promise.all(rows.map(async ({ id }) => {
    const [mail] = await db.select().from(t.emails).where(eq(t.emails.id, id));
    if (!mail) return;
    try {
      const text = mail.body.replaceAll("{{link}}", mail.secret ? decrypt(mail.secret) : "");
      await mailer.send({ id, to: mail.toAddress, subject: mail.subject, text });
      await db.update(t.emails).set({ status: "sent", sentAt: new Date(), secret: null, lastError: null }).where(eq(t.emails.id, id));
      sent++;
    } catch (error) {
      const dead = mail.attempts >= MAX_ATTEMPTS;
      await db.update(t.emails).set({
        status: dead ? "failed" : "queued", lastError: String((error as Error).message).slice(0, 300),
        nextAttemptAt: new Date(Date.now() + 2 ** mail.attempts * 30_000),
      }).where(eq(t.emails.id, id));
    }
  }));
  return sent;
}
