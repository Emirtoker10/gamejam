import { z } from "zod";

z.config(z.locales.tr());

/** HTML formları her şeyi dizge gönderir; bu yardımcılar boş dizgeyi ve tür dönüşümünü tek yerde çözer. */
export const uuid = z.uuid("Geçersiz kayıt.");
export const text = (max = 200, min = 1) =>
  z.string().trim().min(min, min === 1 ? "Bu alan zorunlu." : `En az ${min} karakter yazın.`).max(max, `En fazla ${max} karakter.`);
export const optText = (max = 2000) => z.string().trim().max(max, `En fazla ${max} karakter.`).default("");
const blank = (v: unknown) => (v === "" || v === undefined ? null : v);
export const optUuid = z.preprocess(blank, uuid.nullable());
export const httpUrl = z.string().trim().max(500).refine((v) => /^https?:\/\/[^\s]+$/i.test(v) && URL.canParse(v), "http(s):// ile başlayan geçerli bir adres girin.");
export const optUrl = z.preprocess(blank, httpUrl.nullable());
export const int = (min: number, max: number) => z.coerce.number({ error: "Sayı girin." }).int("Tam sayı girin.").min(min, `En az ${min} olmalı.`).max(max, `En fazla ${max} olmalı.`);
export const amount = z.preprocess((v) => (typeof v === "string" ? v.replace(",", ".") || "0" : v ?? 0), z.coerce.number().min(0, "Negatif olamaz.").max(99_999_999));
export const bool = z.preprocess((v) => v === true || v === "on" || v === "true" || v === "1", z.boolean());
export const email = z.string().trim().toLowerCase().pipe(z.email("Geçerli bir e-posta girin."));
export const reason = text(500, 5);
export const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Renk #RRGGBB biçiminde olmalı.").transform((v) => v.toLowerCase());

/** datetime-local değerleri Türkiye saatidir (UTC+3, yaz saati yok). */
export const trDate = (v: string) => new Date(/Z|[+-]\d\d:\d\d$/.test(v) ? v : `${v}${v.length === 16 ? ":00" : ""}+03:00`);
export const dateTime = z.preprocess((v) => (typeof v === "string" && v ? trDate(v) : v), z.date({ error: "Tarih ve saat seçin." }));
export const optDateTime = z.preprocess((v) => (v === "" || v == null ? null : typeof v === "string" ? trDate(v) : v), z.date({ error: "Geçersiz tarih." }).nullable());
export const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tarih seçin.");

export const file = z.custom<File>((v) => v instanceof File && v.size > 0, "Dosya seçin.");
export const optFile = z.preprocess((v) => (v instanceof File && v.size > 0 ? v : null), z.custom<File>((v) => v instanceof File).nullable());
export const password = z.string().min(10, "Parola en az 10 karakter olmalı.").max(128)
  .refine((v) => /\p{L}/u.test(v) && /[\d\W_]/u.test(v), "Harfin yanında en az bir rakam ya da simge kullanın.")
  .refine((v) => !/^(.)\1+$/.test(v) && !/(password|parola|123456|qwerty|balikesir)/i.test(v), "Bu parola çok kolay tahmin edilir.");
