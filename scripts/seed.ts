import "./env";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { readFile } from "node:fs/promises";
import { asc, eq, sql } from "drizzle-orm";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { ZipFile } from "yazl";
import { db, pool, t } from "@/db/client";
import { hashPassword } from "@/lib/auth";
import { execute, type Command, type SessionUser } from "@/lib/command";
import { randomToken } from "@/lib/crypto";
import { loadFonts } from "@/modules/certificates/pdf";
import { defaultLayout } from "@/modules/events/config";
import { announceResults } from "@/modules/jury/commands";
import { commands } from "@/modules/registry";
import { runJobs, runSchedule } from "@/modules/system/tasks";
import { makeMotif } from "@/modules/teams/motif";
import { seededRandom } from "@/modules/teams/rules";

/**
 * Örnek veri. Tüm kişiler ve numaralar uydurmadır; adresler var olamayan `.test` alanındadır.
 * Kayıtlar gerçek iş komutlarıyla oluşturulur: veri, uygulamanın kendi kurallarından geçmiş olur.
 */
const FORCE = process.argv.includes("--sifirla"), NOW = Date.now(), at = (days: number) => new Date(NOW + days * 86_400_000), rnd = seededRandom("ilmek-ornek-veri");
const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)]!;
const [found] = await db.select({ n: sql<number>`count(*)::int` }).from(t.users);
if (found!.n) {
  if (!FORCE) { console.log("Veritabanında kayıt var; örnek veri eklenmedi. Tümünü silip yeniden kurmak için: npm run db:seed -- --sifirla"); await pool.end(); process.exit(0); }
  if (process.env.APP_ENV === "production") throw new Error("--sifirla üretim ortamında çalışmaz.");
  const { rows } = await db.execute<{ names: string }>(sql`select string_agg(format('%I', tablename), ', ') as names from pg_tables where schemaname = 'public'`);
  await db.execute(sql.raw(`truncate ${rows[0]!.names} cascade`));
}
const started = Date.now(), secret = process.env.SEED_PASSWORD || `ilmek-${randomToken(9)}`, passwordHash = await hashPassword(secret);

const call = (name: string, input: Record<string, unknown>, as: SessionUser): Promise<any> => execute(commands.get(name) as Command, input, { user: as });
let ip = 0;
async function person(name: string, email: string, over: Partial<typeof t.users.$inferInsert> = {}): Promise<SessionUser> {
  const [u] = await db.insert(t.users).values({ name, email, emailVerifiedAt: at(-900), ...over }).returning();
  return { id: u!.id, name, email, isAdmin: u!.isAdmin, sessionId: `00000000-0000-4000-8000-${String(++ip).padStart(12, "0")}` };
}

/* ── Fakülte ve bölümler ── */
const LISTS: Record<string, string[]> = {
  "Mühendislik Fakültesi": ["Bilgisayar Mühendisliği", "Elektrik-Elektronik Mühendisliği", "Endüstri Mühendisliği", "Makine Mühendisliği", "İnşaat Mühendisliği"], "Güzel Sanatlar Fakültesi": ["Resim", "Grafik Tasarımı"], "Mimarlık Fakültesi": ["Mimarlık"],
  "Necatibey Eğitim Fakültesi": ["Bilgisayar ve Öğretim Teknolojileri Eğitimi", "Matematik Eğitimi"], "Fen-Edebiyat Fakültesi": ["Matematik", "Fizik", "Türk Dili ve Edebiyatı"], "Balıkesir Meslek Yüksekokulu": ["Bilgisayar Programcılığı"],
};
const deps: Record<string, string> = {};
for (const [name, list] of Object.entries(LISTS)) { const [f] = await db.insert(t.faculties).values({ name }).returning(); for (const d of await db.insert(t.departments).values(list.map((x) => ({ facultyId: f!.id, name: x }))).returning()) deps[d.name] = d.id; }

/* ── Kişiler ── */
const demo = { passwordHash };
const admin = await person("Sistem Yöneticisi", "yonetici@ilmek.test", { ...demo, isAdmin: true });
const org = await person("Defne Karaca", "organizator@ilmek.test", { ...demo, title: "Etkinlik koordinatörü" }), org2 = await person("Mert Yalın", "organizator2@ilmek.test", { title: "Organizatör" });
const teachers = [await person("Ozan Tuna", "egitmen@ilmek.test", { ...demo, title: "Oyun programcısı" }), await person("Selin Akarsu", "egitmen2@ilmek.test", { title: "Oyun tasarımcısı" }), await person("Baran Ekici", "egitmen3@ilmek.test", { title: "Teknik sanatçı" })];
const helpers = [await person("Ece Pınar", "yardimci@ilmek.test", { ...demo, title: "Yardımcı eğitmen" }), await person("Kaan Dere", "yardimci2@ilmek.test", { title: "Yardımcı eğitmen" })];
const jurors = [await person("Nil Sezer", "juri@ilmek.test", { ...demo, title: "Bağımsız oyun geliştirici" }), await person("Umut Göksel", "juri2@ilmek.test", { title: "Oyun yazarı" }), await person("İdil Arman", "juri3@ilmek.test", { title: "Yapımcı" })];
const FIRST = ["Aras", "Beril", "Cem", "Duru", "Emir", "Feray", "Göktuğ", "Hazal", "Ilgın", "Kerem", "Lara", "Mina", "Nehir", "Onur", "Pelin", "Rüzgar", "Sude", "Tolga", "Ulaş", "Yağmur", "Zeynep", "Alp", "Bade", "Çınar", "Derin", "Efe", "Gizem", "Işıl", "Koray", "Melis"], LAST = ["Akın", "Bulut", "Ceylan", "Demirtaş", "Eren", "Fırat", "Güner", "Işık", "Kaplan", "Mutlu", "Oral", "Özden", "Polat", "Sarı", "Tekin", "Uslu", "Yücel", "Zorlu"];
const plain = (s: string) => s.toLocaleLowerCase("tr").replace(/[çğıöşü]/g, (c) => ({ ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" })[c]!);
type Student = SessionUser & { no: string; category: "programmer" | "designer"; grade: number; gpa: number; dep: string };
const students: Student[] = [], names = new Set<string>();
async function student(category: Student["category"], name?: string, email?: string, over = {}) {
  let n = name; while (!n || names.has(n)) n = `${pick(FIRST)} ${pick(LAST)}`; names.add(n);
  const s = await person(n, email ?? `${plain(n).replace(" ", ".")}@ogr.ilmek.test`, over);
  const row: Student = { ...s, no: String(202_000_000 + students.length * 37 + 11), category, grade: 1 + Math.floor(rnd() * 4), gpa: Math.round((2 + rnd() * 1.9) * 100) / 100, dep: category === "programmer" ? pick(["Bilgisayar Mühendisliği", "Bilgisayar Mühendisliği", "Elektrik-Elektronik Mühendisliği", "Matematik", "Bilgisayar Programcılığı", "Bilgisayar ve Öğretim Teknolojileri Eğitimi"]) : pick(["Grafik Tasarımı", "Resim", "Mimarlık", "Bilgisayar Mühendisliği"]) };
  students.push(row); return row;
}
const me = await student("programmer", "Deniz Yıldız", "katilimci@ogr.ilmek.test", demo), applicant = await student("designer", "Asya Korkmaz", "aday@ogr.ilmek.test", demo);
Object.assign(me, { grade: 3, gpa: 3.24, dep: "Bilgisayar Mühendisliği" });
for (let i = 0; i < 82; i++) await student(i % 3 === 2 ? "designer" : "programmer");

/* ── Dosyalar ── */
const file = (body: Uint8Array | Buffer, name: string, type: string) => new File([new Uint8Array(body)], name, { type });
async function pdf(title: string, lines: string[]) {
  const doc = await PDFDocument.create(), { regular, bold } = await loadFonts(doc), page = doc.addPage([595, 842]);
  page.drawText(title, { x: 50, y: 780, size: 18, font: bold }); lines.forEach((l, i) => page.drawText(l, { x: 50, y: 740 - i * 20, size: 11, font: regular }));
  return Buffer.from(await doc.save());
}
const transcript = async (s: Student) => file(await pdf("ÖRNEK TRANSKRİPT", ["Bu belge sentetik örnek veridir, resmî değildir.", "", `Ad soyad: ${s.name}`, `Öğrenci no: ${s.no}`, `Bölüm: ${s.dep}`, `Genel not ortalaması: ${s.gpa.toFixed(2)}`, "", "Programlama I  BA", "Veri Yapıları  BB", "Lineer Cebir  CB"]), "transkript.pdf", "application/pdf");
async function art(seed: string, colors: string[], ground: string, w = 1280, h = 800) {
  const cell = 16, cols = Math.ceil(w / (17 * cell)) + 1, rows = Math.ceil(h / (17 * cell)) + 1, m = [0, 1].map((i) => makeMotif(`${seed}${i}`, colors, ground)); let body = "";
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const x = m[(r + c) % 2]!; x.cells.forEach((v, i) => { if (v) body += `<rect x="${(c * 17 + (i % 17)) * cell}" y="${(r * 17 + Math.floor(i / 17)) * cell}" width="${cell}" height="${cell}" fill="${x.palette[v]}"/>`; }); }
  return file(await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="${ground}"/>${body}</svg>`)).png().toBuffer(), "gorsel.png", "image/png");
}
const altUst = await (async () => {
  const z = new ZipFile(), parts: Buffer[] = [];
  for (const f of ["index.html", "style.css", "core.js", "levels.js", "game.js"]) z.addBuffer(await readFile(`games/alt-ust/${f}`), f);
  z.end(); for await (const d of z.outputStream) parts.push(d as Buffer); return file(Buffer.concat(parts), "alt-ust.zip", "application/zip");
})();

/* ── Etkinlik kurucu ── */
type Phase = "apply" | "jam" | "done";
type Spec = { name: string; tagline: string; description: string; colors: [string, string, string]; font: string; hero: "weave" | "cover" | "plain"; phase: Phase; jam: number; pool: Student[]; must: Student[]; quota: [number, number]; theme: string; games: [string, string, string][]; copyFrom?: string; fee: number };
const TRAININGS = [["Unity ile ilk sahne", "Sahne, bileşen ve fizik temelleri", 180], ["Oyun tasarımının temelleri", "Mekanik, dinamik, his; kâğıt prototip", 120], ["C# ile oynanış programlama", "Girdi, durum makineleri, nesne havuzu", 180], ["Piksel sanatı ve animasyon", "Palet kısıtı, okunur siluet, kare kare animasyon", 150], ["Git ile takım çalışması", "Dal, birleştirme, büyük dosyalar", 90], ["Ses, cila ve sunum", "Geri bildirim, ses, jüriye anlatım", 120]] as const;
const WORDS = ["rüzgâr", "tezgâh", "yankı", "ada", "pusula", "sis", "kök", "ayna", "göç", "saat", "tuz", "fener", "düğüm", "harita", "zeytin", "gölge"], SENT = ["Bir şeyi tamamlamak için önce onu sökmen gerekir.", "Kaybolan her renk bir hikâye bırakır.", "Işık yalnızca biri baktığında yanar.", "En kısa yol her zaman altından geçer.", "Herkes aynı ipin farklı ucunu tutuyor.", "Sessizlik de bir ipucudur."], INKS = ["#b3262e", "#ece7db", "#e2a32b", "#3f7f74", "#7a4a9b", "#ef7d57", "#5fa8d3", "#c9d65b"];

async function build(s: Spec) {
  const year = at(s.jam).getFullYear(), { eventId } = await call("events.create", { name: `${s.name} ${year}`, year, copyFromId: s.copyFrom ?? null }, admin), set = (v: Partial<typeof t.events.$inferInsert>) => db.update(t.events).set(v).where(eq(t.events.id, eventId));
  const day = (d: number, hour: number) => { const x = at(d); x.setUTCHours(hour - 3, 0, 0, 0); return x; }; // Türkiye saatiyle tam saat
  const plan = { applyOpensAt: day(s.jam - 56, 10), applyClosesAt: day(s.jam - 38, 23), confirmBy: day(s.jam - 32, 23), campStartsAt: day(s.jam - 26, 9), campEndsAt: day(s.jam - 8, 18), inputsDueAt: day(s.jam - 10, 23), jamStartsAt: day(s.jam, 18), jamEndsAt: day(s.jam + 2, 18), juryDueAt: day(s.jam + 5, 18), votingOpensAt: day(s.jam + 2, 18), votingClosesAt: day(s.jam + 6, 18), resultsAt: day(s.jam + 7, 20) };
  const [ground, accent, thread] = s.colors, [event] = await db.update(t.events).set({ tagline: s.tagline, description: s.description, location: "Çağış Yerleşkesi, Mühendislik Fakültesi", contactEmail: "iletisim@ilmek.test", quotaProgrammer: s.quota[0], quotaDesigner: s.quota[1], ...plan, status: "published",
    rules: "Oyun yarışma süresi içinde geliştirilir. Hazır araç ve lisansı uygun varlık kullanılabilir; kaynağı künyede belirtilir.\nHer takım en az bir sürüm teslim eder. Son tarihten sonra teslim alınmaz.\nTema oyunun mekaniğinde hissedilmelidir.\nSaygılı davranış herkes için zorunludur." }).where(eq(t.events.id, eventId)).returning();
  const cover = await art(s.name, [accent, thread], ground, 1920, 1080);
  await call("theme.update", { eventId, ground, accent, thread, font: s.font, hero: s.hero, sections: JSON.stringify(defaultLayout().sections), cover, logo: null, background: null }, admin);
  await db.delete(t.eventMembers).where(eq(t.eventMembers.userId, admin.id)); // etkinliği organizatörler yürütür
  await db.insert(t.eventMembers).values([...[org, org2].map((u) => ({ eventId, userId: u.id, role: "organizer" as const })), ...teachers.map((u) => ({ eventId, userId: u.id, role: "instructor" as const })), ...helpers.map((u) => ({ eventId, userId: u.id, role: "assistant" as const })), ...jurors.map((u) => ({ eventId, userId: u.id, role: "jury" as const }))]);
  const [{ n: faqs }] = (await db.select({ n: sql<number>`count(*)::int` }).from(t.faqs).where(eq(t.faqs.eventId, eventId))) as [{ n: number }];
  if (!faqs) for (const [question, answer] of [["Daha önce oyun yapmadım, başvurabilir miyim?", "Evet. Kamp sıfırdan başlar; merakını motivasyon alanında anlat."], ["Takımımı kendim kurabilir miyim?", "Hayır. Takımlar iki programcı ve bir tasarımcı olacak biçimde rastgele kurulur."], ["Bilgisayarımı getirmeli miyim?", "Getirmen iyi olur. Bilgisayarı olmayanlara laboratuvarda yer ayrılır."], ["Katılım ücretli mi?", "Hayır. Eğitim, çalışma alanı ve ikram ücretsizdir."]]) await call("faq.save", { eventId, question, answer }, org);
  for (const [role, hourly] of [["instructor", s.fee], ["assistant", s.fee * 0.5]] as const) await call("fees.saveRate", { eventId, role, userId: null, trainingId: null, hourly }, org);
  for (const [name, tier, cashAmount, inKind, inKindValue] of [["Karesi Yazılım", "Ana sponsor", 25000, "", 0], ["Körfez Kırtasiye", "Destekçi", 0, "30 defter ve eskiz kalemi", 4500]] as const) await call("sponsors.save", { eventId, name: `${name} (örnek)`, url: null, tier, cashAmount, inKind, inKindValue, logo: await art(name, [accent, "#ffffff"], ground, 272, 272) }, org);

  /* Başvuru: pencere geçici olarak bugüne alınır, sonunda gerçek tarihine döner. */
  await set({ applyOpensAt: at(-1), applyClosesAt: at(1), jamStartsAt: at(10), jamEndsAt: at(12), inputsDueAt: at(5) });
  const apps = new Map<string, Student>(), list = [...s.must, ...s.pool.filter((x) => !s.must.includes(x))];
  await Promise.all([0, 1, 2, 3].map(async (lane) => { for (let i = lane; i < list.length; i += 4) { const x = list[i]!, { applicationId } = await call("applications.submit", { eventId, fullName: x.name, studentNo: x.no, phone: `0555 000 ${String(10 + (i % 90))} ${String(10 + ((i * 7) % 90))}`, departmentId: deps[x.dep]!, grade: x.grade, gpa: x.gpa, category: x.category, transcript: await transcript(x), consent: "on",
    answers: JSON.stringify({ github: x === me ? "octocat" : "", portfolyo: "", deneyim: pick(["İki küçük Unity denemem var.", "Scratch ile başladım, sonra Godot'a geçtim.", "Hiç oyun yapmadım ama çizim yapıyorum.", "Geçen yıl bir mobil oyun yayınladım."]), teknolojiler: x.category === "programmer" ? pick(["C#, Unity", "Python, Godot", "C++, SDL", "JavaScript, Phaser"]) : pick(["Aseprite, Photoshop", "Blender, Krita", "Illustrator, Figma"]), motivasyon: pick(["Bir takımla baştan sona bir oyun bitirmek istiyorum.", "Çizimlerimin hareket ettiğini görmek istiyorum.", "Bölüm dışından insanlarla çalışmak bana iyi gelecek.", "Oyun sektöründe staj yapmak istiyorum."]) }) }, x); apps.set(applicationId, x); } }));
  const criteria = await db.select().from(t.criteria).where(eq(t.criteria.eventId, eventId)).orderBy(asc(t.criteria.position)), appCrit = criteria.filter((c) => c.scope === "application"), juryCrit = criteria.filter((c) => c.scope === "jury"), ids = [...apps.keys()];
  const scored = s.phase === "apply" ? ids.slice(4, Math.ceil(ids.length * 0.6)) : ids;
  for (const id of scored) { const x = apps.get(id)!; await call("applications.verifyStudent", { applicationId: id, status: "verified" }, org); for (const who of s.phase === "apply" ? [org] : [org, org2]) await call("applications.score", { applicationId: id, note: who === org && rnd() < 0.3 ? "Görüşmede takım çalışmasına yatkın izlenimi verdi." : "", scores: JSON.stringify(Object.fromEntries(appCrit.map((c, k) => [c.id, k === 0 ? Math.min(10, Math.round(x.gpa * 2.5)) : s.must.includes(x) ? 10 : 3 + Math.floor(rnd() * 8)]))) }, who); }
  if (s.phase === "apply") {
    await set(plan);
    await call("announcements.save", { eventId, title: "Başvurular açıldı", body: "Kamp ve yarışma için başvurular açıldı. Transkriptini PDF olarak hazırla; başvurunu son güne kadar güncelleyebilirsin.", audience: "[]", isPublic: "1", sendEmail: "", publishAt: null }, org);
    await db.update(t.applications).set({ createdAt: sql`${t.applications.createdAt} - random() * interval '4 days'` }).where(eq(t.applications.eventId, eventId));
    await call("orgTasks.save", { eventId, title: "Bölüm panolarına afiş as", assigneeId: org2.id, dueAt: at(3).toISOString() }, org); await call("orgTasks.save", { eventId, title: "Laboratuvarları rezerve et", assigneeId: org.id, dueAt: at(9).toISOString() }, org);
    for (const [i, x] of TRAININGS.entries()) await call("trainings.save", { eventId, trainingId: null, title: x[0], description: x[1], location: "BM Laboratuvarı 2", startsAt: slot(plan.campStartsAt, i), plannedMinutes: x[2], instructors: JSON.stringify([teachers[i % 3]!.id]), assistants: JSON.stringify([helpers[i % 2]!.id]) }, org);
    return event!;
  }

  /* Seçim, davet, onay (bir aday reddeder, yerine yedek gelir) */
  await call("applications.autoSelect", { eventId, reserves: 3, rejectRest: "1" }, org);
  for (let round = 0; round < 4; round++) for (const [i, r] of (await db.select({ id: t.invitations.id, userId: t.applications.userId }).from(t.invitations).innerJoin(t.applications, eq(t.applications.id, t.invitations.applicationId)).where(sql`${t.applications.eventId} = ${eventId} and ${t.invitations.status} = 'pending'`)).entries()) await call("invitations.respond", { invitationId: r.id, accept: round === 0 && i === 5 && r.userId !== me.id ? "" : "1" }, students.find((x) => x.id === r.userId)!);
  const members = await db.select({ userId: t.eventMembers.userId }).from(t.eventMembers).where(sql`${t.eventMembers.eventId} = ${eventId} and ${t.eventMembers.role} = 'participant'`), crew = members.map((m) => students.find((x) => x.id === m.userId)!);

  /* Eğitim, yoklama, hakediş */
  for (const [i, x] of TRAININGS.entries()) {
    const startsAt = slot(plan.campStartsAt, i);
    await call("trainings.save", { eventId, trainingId: null, title: x[0], description: x[1], location: i % 2 ? "Tasarım Atölyesi" : "BM Laboratuvarı 2", startsAt, plannedMinutes: x[2], instructors: JSON.stringify([teachers[i % 3]!.id]), assistants: JSON.stringify([helpers[i % 2]!.id]) }, org);
    const [tr] = await db.select().from(t.trainings).where(sql`${t.trainings.eventId} = ${eventId} and ${t.trainings.title} = ${x[0]}`), [ses] = await db.select().from(t.attendanceSessions).where(eq(t.attendanceSessions.trainingId, tr!.id)), start = new Date(startsAt);
    const marks = crew.map((c, k) => { const v = rnd(), status = c === me ? (i === 2 ? "late" as const : "present" as const) : k === 4 && i > 1 ? "absent" as const : v < 0.84 ? "present" as const : v < 0.92 ? "late" as const : v < 0.96 ? "excused" as const : "absent" as const; return { sessionId: ses!.id, userId: c.id, status, method: status === "present" ? "qr" as const : "manual" as const, note: status === "excused" ? "Sınav" : "", at: new Date(+start + 5 * 60_000) }; });
    await db.insert(t.attendance).values(marks); await db.insert(t.attendanceHistory).values(marks.map((m) => ({ sessionId: m.sessionId, userId: m.userId, newStatus: m.status, note: m.note, byId: m.method === "manual" ? teachers[i % 3]!.id : null, at: m.at })));
    const teacher = teachers[i % 3]!;
    await call("materials.add", { trainingId: tr!.id, kind: i % 2 ? "slides" : "note", title: i % 2 ? "Ders sunumu" : "Ders notu", body: i % 2 ? "" : `${x[1]}. Derste yazdığımız örneği evde bir kez de kendin kur.`, url: null, file: i % 2 ? file(await pdf(x[0], [x[1], "", "Örnek ders materyali"]), "sunum.pdf", "application/pdf") : null }, teacher);
    if (i < 3) { const { rows } = await db.execute<{ id: string }>(sql`insert into questions (training_id, author_id, body) values (${tr!.id}, ${crew[i + 1]!.id}, ${["Fizik adımı neden kare hızından ayrı?", "Kâğıt prototipte rastgeleliği nasıl denerim?", "Nesne havuzu küçük oyunlarda da gerekli mi?"][i]!}) returning id`); if (i !== 1 || s.phase === "done") await call("questions.answer", { questionId: rows[0]!.id, answer: ["Çarpışmaların her bilgisayarda aynı sonucu vermesi için sabit aralıkla hesaplanır.", "Zar ya da karıştırılmış kart yeterli; önemli olan aynı durumu tekrar tekrar oynamak.", "Önce ölç. Saniyede onlarca mermi üretmiyorsan gerekmez."][i]! }, teacher); }
    await db.insert(t.trainingFeedback).values(crew.slice(0, 7).map((c) => ({ trainingId: tr!.id, userId: c.id, rating: rnd() < 0.7 ? 5 : 4, comment: rnd() < 0.3 ? pick(["Örnekler çok açıklayıcıydı.", "Biraz daha uygulama süresi olsa iyi olurdu.", "Tempo tam yerindeydi."]) : "" })));
    const actual = x[2] + pick([0, 0, 15, -15]); await call("trainings.reportActual", { trainingId: tr!.id, minutes: actual }, teacher);
    if (s.phase === "done" || i < 5) { await call("trainings.approveActual", { trainingId: tr!.id, minutes: actual }, org); const rows = await db.select().from(t.earnings).where(eq(t.earnings.trainingId, tr!.id)); for (const e of rows) { if (s.phase === "done" || i < 4) await call("earnings.approve", { earningId: e.id }, org); if (s.phase === "done" || i < 2) await call("earnings.pay", { earningId: e.id, paidOn: new Date(+start + 20 * 86_400_000).toISOString().slice(0, 10), paymentNote: "Örnek ödeme" }, org); } }
  }

  /* Girdiler, takımlar */
  for (const c of crew) await call("inputs.save", { eventId, values: JSON.stringify({ kavram: [pick(WORDS), pick(WORDS)], renk: [pick(INKS), pick(INKS)], cumle: [pick(SENT)] }) }, c);
  await call("events.updateConfig", { eventId, config: JSON.stringify({ teams: { count: s.quota[0] / 2, programmers: 2, designers: 1 } }) }, org);
  await call("teams.apply", { runId: (await call("teams.preview", { eventId }, org)).runId, reason: "" }, org);
  const teams = await db.select().from(t.teams).where(eq(t.teams.eventId, eventId)).orderBy(asc(t.teams.name)), roster = await db.select().from(t.teamMembers).where(eq(t.teamMembers.eventId, eventId)), of = (id: string) => roster.filter((r) => r.teamId === id).map((r) => students.find((x) => x.id === r.userId)!);
  teams.sort((a, b) => Number(of(b.id).includes(me)) - Number(of(a.id).includes(me)));

  /* Kaynaklar ve bütçe */
  for (const [name, quantity, note] of [["Grafik tablet", 6, ""], ["Mikrofon", 2, "Ses kaydı için"], ["Uzatma kablosu", 10, ""]] as const) await call("equipment.save", { eventId, name, quantity, note }, org);
  const [tablet] = await db.select().from(t.equipment).where(sql`${t.equipment.eventId} = ${eventId} and ${t.equipment.name} = 'Grafik tablet'`);
  for (const [i, tm] of teams.entries()) { await call("workspaces.save", { eventId, name: `Masa ${i + 1}`, capacity: 4 }, org); const [w] = await db.select().from(t.workspaces).where(sql`${t.workspaces.eventId} = ${eventId} and ${t.workspaces.name} = ${`Masa ${i + 1}`}`); await call("workspaces.assign", { eventId, teamId: tm.id, workspaceId: w!.id }, org); if (i < 4) await call("equipment.allocate", { id: tablet!.id, teamId: tm.id, quantity: 1 }, org); }
  for (const [name, headcount, unitCost, d] of [["Açılış ikramı", 40, 45, -26], ["Jam akşam yemeği", 30, 180, 0.3], ["Jam kahvaltısı", 30, 95, 1]] as const) await call("meals.save", { eventId, servedAt: at(s.jam + d).toISOString(), name, headcount, unitCost }, org);
  for (const [direction, category, planned, actual] of [["income", "Üniversite desteği", 30000, 30000], ["expense", "Baskı ve afiş", 3000, 2750], ["expense", "Ödüller", 12000, s.phase === "done" ? 12000 : 0], ["expense", "Yaka kartı ve tişört", 6000, 6400]] as const) await call("budget.save", { eventId, direction, category, description: "", planned, actual, entryDate: at(s.jam - 5).toISOString().slice(0, 10) }, org);
  for (const [title, st] of [["Jüri kitini hazırla", "doing"], ["Salonun ses düzenini dene", "done"], ["Katılımcı kartlarını bas", "done"]] as const) { await call("orgTasks.save", { eventId, title, assigneeId: org2.id, dueAt: at(s.jam + 1).toISOString() }, org); await db.update(t.orgTasks).set({ status: s.phase === "done" ? "done" : st }).where(sql`${t.orgTasks.eventId} = ${eventId} and ${t.orgTasks.title} = ${title}`); }

  /* Yarışma */
  await call("jam.setTheme", { eventId, jamTheme: s.theme, jamThemeNote: "Temayı görselde değil, oyuncunun yaptığı seçimlerde arıyoruz.", revealAt: new Date(Date.now() + 60_000).toISOString() }, org);
  await set({ jamStartsAt: at(-0.8), jamEndsAt: at(1.2) }); await db.update(t.eventSecrets).set({ revealAt: at(-0.8) }).where(eq(t.eventSecrets.eventId, eventId));
  const gameIds: string[] = [];
  for (const [i, tm] of teams.entries()) {
    const crewOf = of(tm.id), lead = crewOf.includes(me) ? me : crewOf[0]!, v = { teamId: tm.id }, g = s.games[i % s.games.length]!;
    for (const [title, st] of [["Çekirdek döngüyü yaz", "done"], ["Ana karakteri çiz", i % 2 ? "done" : "doing"], ["İlk bölümü kur", "doing"], ["Ses efektlerini ekle", "todo"]] as const) { await call("tasks.add", { ...v, title, assigneeId: pick(crewOf).id }, lead); await db.update(t.teamTasks).set({ status: s.phase === "done" ? "done" : st }).where(sql`${t.teamTasks.teamId} = ${tm.id} and ${t.teamTasks.title} = ${title}`); }
    await call("devlog.add", { ...v, title: "Fikir netleşti", body: `Girdilerimizi masaya yaydık. ${g[2]}` }, lead);
    for (const [k, c] of crewOf.entries()) await call("teams.setDuty", { ...v, duty: c.category === "designer" ? "Görsel tasarım" : k ? "Oynanış programlama" : "Bölüm tasarımı ve sistemler" }, c);
    if (i < 2) { await call("support.create", { ...v, title: i ? "Derleme web'de siyah ekran" : "Çarpışmalar kaçıyor", body: i ? "Bilgisayarda çalışıyor ama tarayıcıda açılmıyor." : "Hızlı nesneler duvardan geçiyor." }, lead); if (i === 0 || s.phase === "done") { const [q] = await db.select().from(t.supportRequests).where(eq(t.supportRequests.teamId, tm.id)); await call("support.handle", { supportId: q!.id, action: "resolve", resolution: i ? "Sıkıştırma ayarını kapatın." : "Rigidbody çarpışma kipini Continuous yapın." }, teachers[0]!); } }
    const own = s.phase === "jam" && i === 0;
    await call("games.save", { ...v, title: g[0], description: g[2], genre: g[1], engine: g[0] === "Alt Üst" ? "Kendi motorumuz (Canvas)" : pick(["Unity", "Godot"]), technologies: g[0] === "Alt Üst" ? "HTML5, JavaScript" : "C#, Aseprite", instructions: g[0] === "Alt Üst" ? "Ok tuşları ya da WASD ile ilerle; dokunmatikte kaydır.\nBoşluk: düğüm at. Z: geri al. R: baştan başla.\nMekik her adımda kumaşın bir üstünden, bir altından geçer. İlmekleri yalnızca üstteyken toplarsın; güvelerin altından geç." : "Klavye ya da oyun kolu", videoUrl: null, sourceUrl: null, downloadUrl: null, cover: await art(g[0], [pick(INKS), pick(INKS), thread], ground), shot1: await art(`${g[0]}-1`, [pick(INKS), thread], ground), shot2: await art(`${g[0]}-2`, [pick(INKS), accent], ground), shot3: null, shot4: null }, lead);
    if (!own && (s.phase === "done" || i < 4)) { const alt = g[0] === "Alt Üst"; if (alt) await call("games.submitVersion", { ...v, file: altUst, downloadUrl: null, notes: "İlk oynanabilir sürüm" }, lead); const { versionId } = await call("games.submitVersion", { ...v, file: alt ? altUst : null, downloadUrl: alt ? null : `https://example.org/ornek-oyun/${i + 1}`, notes: alt ? "Yeni bölümler ve geri alma" : "Örnek indirme bağlantısı" }, lead); await call("games.finalize", { versionId }, lead); }
    const [game] = await db.select().from(t.games).where(eq(t.games.teamId, tm.id)); gameIds.push(game!.id);
  }

  /* Medya, duyuru */
  await call("albums.save", { eventId, title: "Kamp" }, org); await call("albums.save", { eventId, title: "Yarışma" }, org);
  const albums = await db.select().from(t.albums).where(eq(t.albums.eventId, eventId)).orderBy(asc(t.albums.title));
  for (const [i, caption] of ["İlk gün, ilk sahne", "Kâğıt prototipler masada", "Gece yarısı hata avı", "Takım motifimiz hazır", "Sunum provası"].entries()) { const by = crew[i % crew.length]!; await call("posts.create", { eventId, file: await art(`${s.name}-foto-${i}`, [pick(INKS), pick(INKS), thread], ground, 900 + i * 60, 700), caption, visibility: i < 4 ? "public" : "event", albumId: albums[i < 2 ? 0 : 1]!.id, users: "[]", teams: i === 3 ? JSON.stringify([teams[0]!.id]) : "[]" }, by); }
  const posts = await db.select().from(t.posts).where(eq(t.posts.eventId, eventId));
  for (const p of posts) for (const c of crew.slice(0, 2 + Math.floor(rnd() * 8))) await call("posts.like", { postId: p.id }, c);
  await call("comments.add", { postId: posts[0]!.id, body: "Bu sahneden buraya nasıl geldik!" }, crew[3]!);
  if (s.phase === "jam") await call("posts.report", { postId: posts[4]!.id, reason: "Yanlış albüme yüklenmiş olabilir." }, crew[6]!);
  await call("announcements.save", { eventId, title: "Yarışma başladı", body: "Tema panelinizde açıldı. Destek için takım alanınızdaki formu kullanın; laboratuvar gece boyunca açık.", audience: JSON.stringify(["participant", "instructor", "assistant"]), isPublic: "1", sendEmail: "", publishAt: null }, org);

  if (s.phase === "jam") { const live = day(-1, 18); const { applyOpensAt, applyClosesAt, inputsDueAt } = plan; await set({ ...plan, applyOpensAt, applyClosesAt, inputsDueAt, jamStartsAt: live, jamEndsAt: new Date(+live + 2 * 86_400_000), votingOpensAt: new Date(+live + 2 * 86_400_000), juryDueAt: day(4, 18), votingClosesAt: day(5, 18), resultsAt: day(6, 20) }); await db.update(t.eventSecrets).set({ revealAt: live }).where(eq(t.eventSecrets.eventId, eventId)); }
  else {
    /* Jüri, oylama, sonuç, belge, arşiv */
    const spread = (d: Partial<typeof plan>) => set(d);
    await spread({ jamStartsAt: at(-3), jamEndsAt: at(-0.01), juryDueAt: at(1), votingOpensAt: at(-0.01), votingClosesAt: at(1) });
    for (const gid of gameIds) await call("games.publish", { gameId: gid, publish: "1" }, org);
    for (const j of jurors) for (const [i, gid] of gameIds.entries()) await call("reviews.save", { gameId: gid, scores: JSON.stringify(Object.fromEntries(juryCrit.map((c) => [c.id, s.games[i % s.games.length]![0] === "Alt Üst" ? 9 + Math.floor(rnd() * 2) : 5 + Math.floor(rnd() * 5)]))), feedback: pick(["Mekanik ilk dakikada anlaşılıyor, güçlü bir fikir. Zorluk eğrisini biraz yumuşatın.", "Görsel dil tutarlı. Geri bildirim sesleri eklenirse etkisi artar.", "Tema oynanışa iyi oturmuş. İkinci bölümden sonra yeni bir öğe bekledim."]), submit: "1" }, j);
    for (const v of s.pool) { const allowed = gameIds.filter((_, i) => !of(teams[i]!.id).includes(v)); await call("votes.cast", { gameId: rnd() < 0.4 ? allowed[0]! : pick(allowed) }, v); } // kendi takımına oy kuralı
    await spread({ votingClosesAt: at(-0.005) }); await call("results.finalize", { eventId }, org); await db.transaction((tx) => announceResults(tx, eventId, at(s.jam + 7))); await call("certificates.issue", { eventId }, org);
    await set(plan);
    // Kayıt zamanları etkinliğin gerçek tarihine taşınır.
    const shift = sql`make_interval(days => ${Math.round(-s.jam)}::int)`;
    await db.execute(sql`update game_versions v set submitted_at = submitted_at - ${shift} from games g where g.id = v.game_id and g.event_id = ${eventId}`);
    await db.execute(sql`update games set published_at = ${plan.resultsAt.toISOString()} where event_id = ${eventId}`); await db.execute(sql`update devlogs d set created_at = d.created_at - ${shift} from teams x where x.id = d.team_id and x.event_id = ${eventId}`);
    for (const table of ["posts", "notifications", "announcements"]) await db.execute(sql`update ${sql.identifier(table)} set created_at = created_at - ${shift} where event_id = ${eventId}`);
    await db.execute(sql`update announcements set publish_at = publish_at - ${shift}, published_at = published_at - ${shift} where event_id = ${eventId}`); await db.execute(sql`update certificates set issued_at = ${at(s.jam + 8).toISOString()} where event_id = ${eventId}`); await db.execute(sql`update event_secrets set reveal_at = ${plan.jamStartsAt.toISOString()} where event_id = ${eventId}`);
    await db.execute(sql`update notifications set read_at = created_at where event_id = ${eventId}`);
  }
  await db.execute(sql`update applications set created_at = ${at(s.jam - 50).toISOString()}::timestamptz + random() * interval '10 days', updated_at = ${at(s.jam - 39).toISOString()} where event_id = ${eventId}`);
  await runJobs(30);
  if (s.phase === "done") await call("events.archive", { eventId }, org);
  return event!;
}
/** Kamp günleri: hafta içi/sonu gözetmeden üçer gün arayla, 13.00 (TR). */
function slot(start: Date, i: number) { const d = new Date(+start + i * 3 * 86_400_000).toISOString().slice(0, 10); return `${d}T13:00`; }

const GAMES_A: Spec["games"] = [["Alt Üst", "Bulmaca", "Bir dokuma tezgâhında mekiksin: her adımda kumaşın bir üstünden, bir altından geçersin. İlmekleri topla, güvelerin altından süzül, yolunu kendi üstünden geçirmeden bitir. Çözdüğün her bölüm kendi yolundan bir halı motifi dokur."], ["Son Vapur", "Macera", "Erdek iskelesinden kalkan son vapuru kaçırmamak için sisin dağıldığı kısa anlarda yolunu ezberlersin."], ["Kırk Düğüm", "Aksiyon", "Her düşman bir düğüm bırakır; düğümleri doğru sırayla çözersen kapı açılır."], ["Sessiz Tezgâh", "Gizlilik", "Ses çıkaran her adım odayı karartır. Işığı değil sessizliği yönetirsin."], ["Karesi’nin Kayıp Rengi", "Platform", "Renkleri birer birer geri getirirken yok olan zeminlerin üstünden geçersin."], ["Zeytin Göçü", "Strateji", "Bir zeytin fidanını kıraç bir ovadan denize taşımak için komşu köylerle takas yaparsın."]];
const GAMES_B: Spec["games"] = [["Fener Bekçisi", "Bulmaca", "Işığı döndürerek gemilere güvenli yolu gösterirsin."], ["Tuz ve Pusula", "Keşif", "Haritası her fırtınada değişen adalar arasında yönünü yıldızlarla bulursun."], ["Yankı Kuyusu", "Ritim", "Kuyuya attığın her ses, bir tur sonra engel olarak geri döner."], ["İp Üstünde", "Denge", "İki oyuncu aynı ipin iki ucunda birbirini dengeler."]];
const all = [...students];
const e24 = await build({ name: "Suyolu Game Jam", tagline: "Suyun ve ipin aktığı yer", description: "İlk ilmeği attığımız etkinlik: dört takım, dört oyun.", colors: ["#0f3b3a", "#e2a32b", "#f1efe6"], font: "serif", hero: "cover", phase: "done", jam: -765, pool: all.slice(26, 48), must: [], quota: [8, 4], theme: "Geri dönüş yolu", games: GAMES_B, fee: 350 });
const e25 = await build({ name: "Pıtrak Game Jam", tagline: "Bolluk motifinin yılı: altı takım, altı oyun", description: "Pıtrak, Anadolu dokumalarında bereketi anlatır. Üç haftalık kampın ardından altı takım 48 saatte altı oyun çıkardı. Aşağıdaki halı, katılımcıların yazdığı kavram, renk ve cümlelerden dokundu.", colors: ["#3a1530", "#ef7d57", "#f4e9e1"], font: "handjet", hero: "weave", phase: "done", jam: -398, pool: all.slice(0, 1).concat(all.slice(2, 32)), must: [me], quota: [12, 6], theme: "Alttan al", games: GAMES_A, copyFrom: e24.id, fee: 450 });
await build({ name: "Koçboynuzu Game Jam", tagline: "48 saat, bir tema, sekiz tezgâh", description: "Üç haftalık eğitim kampı tamamlandı, yarışma sürüyor. Takımlar motiflerini dokudu; şimdi oyunlarını dokuyorlar.", colors: ["#161d3f", "#b3262e", "#ece7db"], font: "handjet", hero: "weave", phase: "jam", jam: -0.8, pool: all.slice(0, 1).concat(all.slice(20, 60)), must: [me], quota: [16, 8], theme: "Kopan ipi bul", games: [["İlk Düğüm", "Bulmaca", "Kopan ipleri birleştirip odaları birbirine bağladığın bir bulmaca."], ...GAMES_B.map(([a, b, c]): [string, string, string] => [`${a} II`, b, c]), ["Kör Makas", "Aksiyon", "Yanlış ipi kesersen zemin sökülür."], ["Tek Tel", "Ritim", "Tek telli bir sazla bütün köyü uyandırırsın."], ["Sökük", "Platform", "Dünya arkandan sökülürken ileri doğru dokursun."]], copyFrom: e25.id, fee: 550 });
await build({ name: "Elibelinde Oyun Kampı", tagline: "Bir fikirle gel, bir oyunla dön", description: "Programcı ve tasarımcıları aynı masaya oturtan üç haftalık oyun geliştirme kampı ve ardından 48 saatlik Game Jam. Daha önce oyun yapmış olman gerekmiyor.", colors: ["#1d3a5f", "#f0b429", "#f5efe0"], font: "handjet", hero: "weave", phase: "apply", jam: 50, pool: all.slice(2, 4).concat(all.slice(54, 84)), must: [], quota: [16, 8], theme: "", games: [], copyFrom: e25.id, fee: 600 });
void applicant; // Aday hesabı başvurmadan bırakılır: başvuru akışı demo sırasında denenebilsin.

await runSchedule();
// Örnek e-postalar kimseye gitmez: gönderilmiş sayılır, biri hata ve yeniden deneme akışını göstermek için başarısız bırakılır.
await db.execute(sql`update emails set status = 'sent', secret = null, attempts = 1, sent_at = created_at`);
await db.execute(sql`update emails set status = 'failed', attempts = 5, sent_at = null, last_error = '550 örnek hata: alıcı kutusu dolu' where id = (select id from emails order by created_at desc limit 1)`);
await db.execute(sql`delete from rate_limits`);
await runJobs(50);

const accounts = [["Sistem yöneticisi", admin], ["Organizatör", org], ["Eğitmen", teachers[0]!], ["Yardımcı eğitmen", helpers[0]!], ["Jüri", jurors[0]!], ["Katılımcı", me], ["Aday (başvurmamış)", applicant]] as const;
const text = `Örnek veri hazır (${Math.round((Date.now() - started) / 1000)} sn).\n\n${accounts.map(([r, u]) => `${r.padEnd(20)} ${u.email}`).join("\n")}\n\nHepsinin parolası: ${secret}\n`;
const target = process.env.SEED_ACCOUNTS || ".data/demo-hesaplar.txt"; mkdirSync(".data", { recursive: true }); mkdirSync(dirname(target), { recursive: true }); writeFileSync(target, text); console.log(`${text}\nBu bilgiler ${target} dosyasında (depoya girmez).`);
await pool.end();
