import { sql } from "drizzle-orm";
import {
  bigint, boolean, check, customType, date, foreignKey, index, integer, jsonb, numeric, pgEnum, pgTable,
  primaryKey, text, timestamp, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import type { EventConfig, ThemeLayout } from "@/modules/events/config";

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });
const id = () => uuid("id").primaryKey().defaultRandom();
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const createdAt = () => ts("created_at").notNull().defaultNow();
const money = (name: string) => numeric(name, { precision: 12, scale: 2, mode: "number" });

/* ───────────── Sabit durum kümeleri ───────────── */
export const eventRole = pgEnum("event_role", ["organizer", "instructor", "assistant", "jury", "participant"]);
export const eventStatus = pgEnum("event_status", ["draft", "published", "archived"]);
export const category = pgEnum("category", ["programmer", "designer"]);
export const applicationStatus = pgEnum("application_status", ["submitted", "accepted", "reserve", "rejected", "withdrawn"]);
export const verification = pgEnum("verification", ["pending", "verified", "rejected"]);
export const invitationStatus = pgEnum("invitation_status", ["pending", "accepted", "declined", "expired"]);
export const emailStatus = pgEnum("email_status", ["queued", "sending", "sent", "failed"]);
export const earningStatus = pgEnum("earning_status", ["pending", "approved", "paid"]);
export const attendanceStatus = pgEnum("attendance_status", ["present", "late", "excused", "absent"]);
export const taskStatus = pgEnum("task_status", ["todo", "doing", "done"]);
export const supportStatus = pgEnum("support_status", ["open", "assigned", "resolved"]);
export const gameStatus = pgEnum("game_status", ["draft", "submitted", "published"]);
export const reviewStatus = pgEnum("review_status", ["draft", "submitted"]);
export const visibility = pgEnum("visibility", ["public", "event"]);
export const fileScope = pgEnum("file_scope", ["public", "event", "private"]);

/* ───────────── Kimlik ───────────── */
export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull(),
  name: text("name").notNull(),
  phone: text("phone"),
  passwordHash: text("password_hash"),
  isAdmin: boolean("is_admin").notNull().default(false),
  isActive: boolean("is_active").notNull().default(true),
  emailVerifiedAt: ts("email_verified_at"),
  bio: text("bio"),
  title: text("title"),
  githubUrl: text("github_url"),
  portfolioUrl: text("portfolio_url"),
  avatarFileId: uuid("avatar_file_id"),
  anonymizedAt: ts("anonymized_at"),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("users_email_uq").on(sql`lower(${t.email})`),
  index("users_name_idx").on(t.name),
]);

export const sessions = pgTable("sessions", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  userAgent: text("user_agent"),
  createdAt: createdAt(),
  lastSeenAt: ts("last_seen_at").notNull().defaultNow(),
  expiresAt: ts("expires_at").notNull(),
}, (t) => [index("sessions_user_idx").on(t.userId)]);

export const authTokens = pgTable("auth_tokens", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: text("kind", { enum: ["activation", "reset", "magic"] }).notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: ts("expires_at").notNull(),
  usedAt: ts("used_at"),
  createdAt: createdAt(),
}, (t) => [index("auth_tokens_user_idx").on(t.userId, t.kind)]);

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resetAt: ts("reset_at").notNull(),
});

export const files = pgTable("files", {
  id: id(),
  storageKey: text("storage_key").notNull().unique(),
  scope: fileScope("scope").notNull(),
  kind: text("kind").notNull(),
  ownerId: uuid("owner_id").references(() => users.id, { onDelete: "set null" }),
  eventId: uuid("event_id"),
  name: text("name").notNull(),
  mime: text("mime").notNull(),
  size: bigint("size", { mode: "number" }).notNull(),
  sha256: text("sha256").notNull(),
  width: integer("width"),
  height: integer("height"),
  createdAt: createdAt(),
}, (t) => [index("files_owner_idx").on(t.ownerId), index("files_event_idx").on(t.eventId, t.kind)]);

/** Dosya içeriği; yalnızca STORAGE_DRIVER=db iken dolar. `files` satırına bağlı değildir: açılmış oyun dosyaları da buradadır. */
export const fileBlobs = pgTable("file_blobs", {
  key: text("key").notNull(),
  part: integer("part").notNull(),
  data: bytea("data").notNull(),
}, (t) => [primaryKey({ columns: [t.key, t.part] })]);

/* ───────────── Etkinlik ───────────── */
export const events = pgTable("events", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  year: integer("year").notNull(),
  tagline: text("tagline").notNull().default(""),
  description: text("description").notNull().default(""),
  location: text("location").notNull().default(""),
  contactEmail: text("contact_email").notNull().default(""),
  contactPhone: text("contact_phone").notNull().default(""),
  rules: text("rules").notNull().default(""),
  status: eventStatus("status").notNull().default("draft"),
  isListed: boolean("is_listed").notNull().default(true),
  applyOpensAt: ts("apply_opens_at"),
  applyClosesAt: ts("apply_closes_at"),
  confirmBy: ts("confirm_by"),
  campStartsAt: ts("camp_starts_at"),
  campEndsAt: ts("camp_ends_at"),
  inputsDueAt: ts("inputs_due_at"),
  jamStartsAt: ts("jam_starts_at"),
  jamEndsAt: ts("jam_ends_at"),
  juryDueAt: ts("jury_due_at"),
  votingOpensAt: ts("voting_opens_at"),
  votingClosesAt: ts("voting_closes_at"),
  resultsAt: ts("results_at"),
  quotaProgrammer: integer("quota_programmer").notNull().default(16),
  quotaDesigner: integer("quota_designer").notNull().default(8),
  config: jsonb("config").$type<EventConfig>().notNull(),
  copiedFromId: uuid("copied_from_id"),
  archivedAt: ts("archived_at"),
  archiveSnapshot: jsonb("archive_snapshot").$type<Record<string, unknown>>(),
  createdAt: createdAt(),
}, (t) => [
  index("events_year_idx").on(t.year, t.status),
  foreignKey({ columns: [t.copiedFromId], foreignColumns: [t.id] }).onDelete("set null"),
  check("events_quota_ck", sql`${t.quotaProgrammer} >= 0 and ${t.quotaDesigner} >= 0`),
  check("events_apply_ck", sql`${t.applyClosesAt} > ${t.applyOpensAt}`),
  check("events_jam_ck", sql`${t.jamEndsAt} > ${t.jamStartsAt}`),
]);

/** Yarışma teması ayrı tabloda: `events` satırını okuyan hiçbir sorgu onu yanlışlıkla sızdıramaz. */
export const eventSecrets = pgTable("event_secrets", {
  eventId: uuid("event_id").primaryKey().references(() => events.id, { onDelete: "cascade" }),
  jamTheme: text("jam_theme").notNull(),
  jamThemeNote: text("jam_theme_note").notNull().default(""),
  revealAt: ts("reveal_at").notNull(),
  announcedAt: ts("announced_at"),
});

export const eventThemes = pgTable("event_themes", {
  eventId: uuid("event_id").primaryKey().references(() => events.id, { onDelete: "cascade" }),
  ground: text("ground").notNull(),
  accent: text("accent").notNull(),
  thread: text("thread").notNull(),
  font: text("font").notNull(),
  layout: jsonb("layout").$type<ThemeLayout>().notNull(),
  logoFileId: uuid("logo_file_id").references(() => files.id, { onDelete: "set null" }),
  coverFileId: uuid("cover_file_id").references(() => files.id, { onDelete: "set null" }),
  backgroundFileId: uuid("background_file_id").references(() => files.id, { onDelete: "set null" }),
});

export const eventMembers = pgTable("event_members", {
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: eventRole("role").notNull(),
  category: category("category"),
  isActive: boolean("is_active").notNull().default(true),
  leftReason: text("left_reason"),
  createdAt: createdAt(),
}, (t) => [
  primaryKey({ columns: [t.eventId, t.userId, t.role] }),
  index("event_members_user_idx").on(t.userId),
  check("event_members_category_ck", sql`${t.role} <> 'participant' or ${t.category} is not null`),
]);

export const faqs = pgTable("faqs", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  position: integer("position").notNull().default(0),
}, (t) => [index("faqs_event_idx").on(t.eventId)]);

export const sponsors = pgTable("sponsors", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  url: text("url"),
  tier: text("tier").notNull(),
  logoFileId: uuid("logo_file_id").references(() => files.id, { onDelete: "set null" }),
  cashAmount: money("cash_amount").notNull().default(0),
  inKind: text("in_kind").notNull().default(""),
  inKindValue: money("in_kind_value").notNull().default(0),
}, (t) => [index("sponsors_event_idx").on(t.eventId)]);

/* ───────────── Başvuru ───────────── */
export const faculties = pgTable("faculties", {
  id: id(),
  name: text("name").notNull().unique(),
  isActive: boolean("is_active").notNull().default(true),
});

export const departments = pgTable("departments", {
  id: id(),
  facultyId: uuid("faculty_id").notNull().references(() => faculties.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  isActive: boolean("is_active").notNull().default(true),
}, (t) => [uniqueIndex("departments_uq").on(t.facultyId, t.name)]);

export const formFields = pgTable("form_fields", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  key: text("key").notNull(),
  label: text("label").notNull(),
  hint: text("hint").notNull().default(""),
  type: text("type", { enum: ["text", "textarea", "url", "number", "select", "checkbox"] }).notNull(),
  options: jsonb("options").$type<string[]>().notNull().default([]),
  isRequired: boolean("is_required").notNull().default(false),
  isEnabled: boolean("is_enabled").notNull().default(true),
  position: integer("position").notNull().default(0),
}, (t) => [uniqueIndex("form_fields_uq").on(t.eventId, t.key)]);

export const applications = pgTable("applications", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  fullName: text("full_name").notNull(),
  studentNo: text("student_no").notNull(),
  email: text("email").notNull(),
  phone: text("phone").notNull(),
  departmentId: uuid("department_id").notNull().references(() => departments.id),
  grade: integer("grade").notNull(),
  gpa: numeric("gpa", { precision: 3, scale: 2, mode: "number" }).notNull(),
  category: category("category").notNull(),
  transcriptFileId: uuid("transcript_file_id").references(() => files.id, { onDelete: "set null" }),
  /** GitHub, portfolyo vb. isteğe bağlı ve dinamik alanların tümü; anahtarlar form_fields.key */
  answers: jsonb("answers").$type<Record<string, string>>().notNull().default({}),
  status: applicationStatus("status").notNull().default("submitted"),
  studentStatus: verification("student_status").notNull().default("pending"),
  reserveRank: integer("reserve_rank"),
  decisionReason: text("decision_reason"),
  decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "set null" }),
  decidedAt: ts("decided_at"),
  consentAt: ts("consent_at").notNull(),
  createdAt: createdAt(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("applications_student_uq").on(t.eventId, t.studentNo),
  uniqueIndex("applications_user_uq").on(t.eventId, t.userId),
  index("applications_list_idx").on(t.eventId, t.status, t.category),
  index("applications_history_idx").on(t.studentNo),
  check("applications_gpa_ck", sql`${t.gpa} between 0 and 4`),
  check("applications_grade_ck", sql`${t.grade} between 0 and 6`),
]);

/** Hem aday değerlendirme hem jüri ölçütleri. */
export const criteria = pgTable("criteria", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  scope: text("scope", { enum: ["application", "jury"] }).notNull(),
  name: text("name").notNull(),
  hint: text("hint").notNull().default(""),
  weight: integer("weight").notNull(),
  minScore: integer("min_score").notNull().default(0),
  maxScore: integer("max_score").notNull().default(10),
  position: integer("position").notNull().default(0),
}, (t) => [
  uniqueIndex("criteria_uq").on(t.eventId, t.scope, t.name),
  check("criteria_weight_ck", sql`${t.weight} between 1 and 100`),
  check("criteria_range_ck", sql`${t.maxScore} > ${t.minScore}`),
]);

export const applicationScores = pgTable("application_scores", {
  applicationId: uuid("application_id").notNull().references(() => applications.id, { onDelete: "cascade" }),
  reviewerId: uuid("reviewer_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  criterionId: uuid("criterion_id").notNull().references(() => criteria.id, { onDelete: "cascade" }),
  score: integer("score").notNull(),
}, (t) => [primaryKey({ columns: [t.applicationId, t.reviewerId, t.criterionId] })]);

export const applicationNotes = pgTable("application_notes", {
  applicationId: uuid("application_id").notNull().references(() => applications.id, { onDelete: "cascade" }),
  reviewerId: uuid("reviewer_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  body: text("body").notNull(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.applicationId, t.reviewerId] })]);

export const githubSnapshots = pgTable("github_snapshots", {
  applicationId: uuid("application_id").primaryKey().references(() => applications.id, { onDelete: "cascade" }),
  status: text("status", { enum: ["ok", "not_found", "unavailable"] }).notNull(),
  data: jsonb("data").$type<GithubData>(),
  fetchedAt: ts("fetched_at").notNull().defaultNow(),
});
export type GithubData = {
  login: string; publicRepos: number; followers: number; since: string;
  repos: { name: string; language: string | null; stars: number; pushedAt: string; url: string }[];
};

export const invitations = pgTable("invitations", {
  id: id(),
  applicationId: uuid("application_id").notNull().unique().references(() => applications.id, { onDelete: "cascade" }),
  status: invitationStatus("status").notNull().default("pending"),
  expiresAt: ts("expires_at").notNull(),
  respondedAt: ts("responded_at"),
  createdAt: createdAt(),
}, (t) => [index("invitations_expiry_idx").on(t.status, t.expiresAt)]);

/* ───────────── E-posta, bildirim, iş kuyruğu ───────────── */
export const emailTemplates = pgTable("email_templates", {
  id: id(),
  eventId: uuid("event_id").references(() => events.id, { onDelete: "cascade" }),
  key: text("key").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
}, (t) => [uniqueIndex("email_templates_uq").on(sql`coalesce(${t.eventId}, '00000000-0000-0000-0000-000000000000'::uuid)`, t.key)]);

export const emails = pgTable("emails", {
  id: id(),
  eventId: uuid("event_id").references(() => events.id, { onDelete: "cascade" }),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  toAddress: text("to_address").notNull(),
  template: text("template").notNull(),
  subject: text("subject").notNull(),
  /** Gövdede tek kullanımlık bağlantı yerine {{link}} kalır; bağlantı AES-GCM ile secret alanındadır. */
  body: text("body").notNull(),
  secret: text("secret"),
  status: emailStatus("status").notNull().default("queued"),
  attempts: integer("attempts").notNull().default(0),
  lastError: text("last_error"),
  nextAttemptAt: ts("next_attempt_at").notNull().defaultNow(),
  dedupeKey: text("dedupe_key").unique(),
  sentAt: ts("sent_at"),
  createdAt: createdAt(),
}, (t) => [index("emails_queue_idx").on(t.status, t.nextAttemptAt), index("emails_event_idx").on(t.eventId, t.createdAt)]);

export const announcements = pgTable("announcements", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  body: text("body").notNull(),
  audience: jsonb("audience").$type<string[]>().notNull(),
  isPublic: boolean("is_public").notNull().default(false),
  sendEmail: boolean("send_email").notNull().default(false),
  publishAt: ts("publish_at").notNull(),
  publishedAt: ts("published_at"),
  authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [index("announcements_event_idx").on(t.eventId, t.publishAt)]);

export const notifications = pgTable("notifications", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  eventId: uuid("event_id").references(() => events.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  link: text("link"),
  dedupeKey: text("dedupe_key"),
  readAt: ts("read_at"),
  createdAt: createdAt(),
}, (t) => [
  index("notifications_user_idx").on(t.userId, t.createdAt),
  uniqueIndex("notifications_dedupe_uq").on(t.userId, t.dedupeKey),
]);

export const jobs = pgTable("jobs", {
  id: id(),
  type: text("type").notNull(),
  payload: jsonb("payload").$type<Record<string, string>>().notNull().default({}),
  status: text("status", { enum: ["queued", "done", "failed"] }).notNull().default("queued"),
  attempts: integer("attempts").notNull().default(0),
  lastError: text("last_error"),
  runAt: ts("run_at").notNull().defaultNow(),
  createdAt: createdAt(),
}, (t) => [index("jobs_queue_idx").on(t.status, t.runAt)]);

export const auditLogs = pgTable("audit_logs", {
  id: id(),
  at: ts("at").notNull().defaultNow(),
  actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
  eventId: uuid("event_id").references(() => events.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  entityId: text("entity_id"),
  data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
}, (t) => [index("audit_event_idx").on(t.eventId, t.at), index("audit_at_idx").on(t.at)]);

/* ───────────── Eğitim, ücret, yoklama ───────────── */
export const trainings = pgTable("trainings", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  location: text("location").notNull().default(""),
  startsAt: ts("starts_at").notNull(),
  plannedMinutes: integer("planned_minutes").notNull(),
  actualMinutes: integer("actual_minutes"),
  actualReportedBy: uuid("actual_reported_by").references(() => users.id, { onDelete: "set null" }),
  actualApprovedAt: ts("actual_approved_at"),
  createdAt: createdAt(),
}, (t) => [
  index("trainings_event_idx").on(t.eventId, t.startsAt),
  check("trainings_minutes_ck", sql`${t.plannedMinutes} > 0 and (${t.actualMinutes} is null or ${t.actualMinutes} >= 0)`),
]);

export const trainingStaff = pgTable("training_staff", {
  trainingId: uuid("training_id").notNull().references(() => trainings.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: text("role", { enum: ["instructor", "assistant"] }).notNull(),
}, (t) => [primaryKey({ columns: [t.trainingId, t.userId] }), index("training_staff_user_idx").on(t.userId)]);

export const materials = pgTable("materials", {
  id: id(),
  trainingId: uuid("training_id").notNull().references(() => trainings.id, { onDelete: "cascade" }),
  authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
  kind: text("kind", { enum: ["note", "slides", "pdf", "code", "video", "link"] }).notNull(),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  url: text("url"),
  fileId: uuid("file_id").references(() => files.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [index("materials_training_idx").on(t.trainingId)]);

export const questions = pgTable("questions", {
  id: id(),
  trainingId: uuid("training_id").notNull().references(() => trainings.id, { onDelete: "cascade" }),
  authorId: uuid("author_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  body: text("body").notNull(),
  answer: text("answer"),
  answeredBy: uuid("answered_by").references(() => users.id, { onDelete: "set null" }),
  answeredAt: ts("answered_at"),
  createdAt: createdAt(),
}, (t) => [index("questions_training_idx").on(t.trainingId)]);

export const trainingFeedback = pgTable("training_feedback", {
  trainingId: uuid("training_id").notNull().references(() => trainings.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  rating: integer("rating").notNull(),
  comment: text("comment").notNull().default(""),
}, (t) => [
  primaryKey({ columns: [t.trainingId, t.userId] }),
  check("training_feedback_rating_ck", sql`${t.rating} between 1 and 5`),
]);

/** Öncelik: kişi+eğitim > eğitim > kişi > rol varsayılanı. */
export const feeRates = pgTable("fee_rates", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  role: text("role", { enum: ["instructor", "assistant"] }).notNull(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  trainingId: uuid("training_id").references(() => trainings.id, { onDelete: "cascade" }),
  hourly: money("hourly").notNull(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("fee_rates_uq").on(t.eventId, t.role,
    sql`coalesce(${t.userId}, '00000000-0000-0000-0000-000000000000'::uuid)`,
    sql`coalesce(${t.trainingId}, '00000000-0000-0000-0000-000000000000'::uuid)`),
  check("fee_rates_hourly_ck", sql`${t.hourly} >= 0`),
]);

export const earnings = pgTable("earnings", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  trainingId: uuid("training_id").notNull().references(() => trainings.id, { onDelete: "restrict" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  role: text("role", { enum: ["instructor", "assistant"] }).notNull(),
  minutes: integer("minutes").notNull(),
  /** Onay anında tarifenin kopyası: tarife sonradan değişse de bu değer sabittir. */
  hourly: money("hourly").notNull(),
  amount: money("amount").notNull(),
  status: earningStatus("status").notNull().default("pending"),
  approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "set null" }),
  approvedAt: ts("approved_at"),
  paidOn: date("paid_on"),
  paymentNote: text("payment_note"),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("earnings_uq").on(t.trainingId, t.userId),
  index("earnings_event_idx").on(t.eventId, t.status),
  index("earnings_user_idx").on(t.userId),
  check("earnings_paid_ck", sql`${t.status} <> 'paid' or ${t.paidOn} is not null`),
]);

export const earningAdjustments = pgTable("earning_adjustments", {
  id: id(),
  earningId: uuid("earning_id").notNull().references(() => earnings.id, { onDelete: "cascade" }),
  oldMinutes: integer("old_minutes").notNull(),
  newMinutes: integer("new_minutes").notNull(),
  oldAmount: money("old_amount").notNull(),
  newAmount: money("new_amount").notNull(),
  reason: text("reason").notNull(),
  byId: uuid("by_id").references(() => users.id, { onDelete: "set null" }),
  at: ts("at").notNull().defaultNow(),
}, (t) => [index("earning_adjustments_idx").on(t.earningId)]);

export const attendanceSessions = pgTable("attendance_sessions", {
  id: id(),
  trainingId: uuid("training_id").notNull().references(() => trainings.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  startsAt: ts("starts_at").notNull(),
  qrSecret: text("qr_secret").notNull(),
  qrOpenUntil: ts("qr_open_until"),
}, (t) => [index("attendance_sessions_idx").on(t.trainingId)]);

export const attendance = pgTable("attendance", {
  sessionId: uuid("session_id").notNull().references(() => attendanceSessions.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  status: attendanceStatus("status").notNull(),
  method: text("method", { enum: ["qr", "manual"] }).notNull(),
  note: text("note").notNull().default(""),
  at: ts("at").notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.sessionId, t.userId] }), index("attendance_user_idx").on(t.userId)]);

export const attendanceHistory = pgTable("attendance_history", {
  id: id(),
  sessionId: uuid("session_id").notNull().references(() => attendanceSessions.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  oldStatus: attendanceStatus("old_status"),
  newStatus: attendanceStatus("new_status").notNull(),
  note: text("note").notNull().default(""),
  byId: uuid("by_id").references(() => users.id, { onDelete: "set null" }),
  at: ts("at").notNull().defaultNow(),
}, (t) => [index("attendance_history_idx").on(t.sessionId, t.at)]);

/* ───────────── Yaratıcı girdi ve takım ───────────── */
export const creativeInputs = pgTable("creative_inputs", {
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  values: jsonb("values").$type<Record<string, string[]>>().notNull(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.eventId, t.userId] })]);

export const workspaces = pgTable("workspaces", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  capacity: integer("capacity").notNull().default(4),
}, (t) => [uniqueIndex("workspaces_uq").on(t.eventId, t.name)]);

export const teams = pgTable("teams", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  about: text("about").notNull().default(""),
  repoUrl: text("repo_url"),
  logoFileId: uuid("logo_file_id").references(() => files.id, { onDelete: "set null" }),
  workspaceId: uuid("workspace_id").references(() => workspaces.id, { onDelete: "set null" }),
  /** Takıma özel ek süre; boşsa etkinlik bitişi geçerlidir. */
  extendedUntil: ts("extended_until"),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("teams_slug_uq").on(t.eventId, t.slug), uniqueIndex("teams_name_uq").on(t.eventId, t.name)]);

export const teamMembers = pgTable("team_members", {
  id: id(),
  teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  category: category("category").notNull(),
  duty: text("duty").notNull().default(""),
  joinedAt: ts("joined_at").notNull().defaultNow(),
  leftAt: ts("left_at"),
}, (t) => [
  uniqueIndex("team_members_active_uq").on(t.eventId, t.userId).where(sql`${t.leftAt} is null`),
  index("team_members_team_idx").on(t.teamId),
]);

export const teamRuns = pgTable("team_runs", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  seed: text("seed").notNull(),
  status: text("status", { enum: ["preview", "applied", "discarded"] }).notNull().default("preview"),
  result: jsonb("result").$type<{ userId: string; category: "programmer" | "designer" }[][]>().notNull(),
  reason: text("reason").notNull().default(""),
  byId: uuid("by_id").references(() => users.id, { onDelete: "set null" }),
  at: ts("at").notNull().defaultNow(),
}, (t) => [index("team_runs_idx").on(t.eventId, t.at)]);

export const teamChanges = pgTable("team_changes", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  fromTeam: text("from_team"),
  toTeam: text("to_team"),
  reason: text("reason").notNull(),
  byId: uuid("by_id").references(() => users.id, { onDelete: "set null" }),
  at: ts("at").notNull().defaultNow(),
}, (t) => [index("team_changes_idx").on(t.eventId, t.at)]);

export const teamTasks = pgTable("team_tasks", {
  id: id(),
  teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  status: taskStatus("status").notNull().default("todo"),
  assigneeId: uuid("assignee_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [index("team_tasks_idx").on(t.teamId)]);

export const devlogs = pgTable("devlogs", {
  id: id(),
  teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  body: text("body").notNull(),
  createdAt: createdAt(),
}, (t) => [index("devlogs_idx").on(t.teamId, t.createdAt)]);

export const supportRequests = pgTable("support_requests", {
  id: id(),
  teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  body: text("body").notNull(),
  status: supportStatus("status").notNull().default("open"),
  assigneeId: uuid("assignee_id").references(() => users.id, { onDelete: "set null" }),
  resolution: text("resolution"),
  createdAt: createdAt(),
  resolvedAt: ts("resolved_at"),
}, (t) => [index("support_team_idx").on(t.teamId, t.status)]);

/* ───────────── Oyun, jüri, sonuç ───────────── */
export const games = pgTable("games", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  teamId: uuid("team_id").notNull().unique().references(() => teams.id, { onDelete: "cascade" }),
  slug: text("slug").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  genre: text("genre").notNull().default(""),
  engine: text("engine").notNull().default(""),
  technologies: text("technologies").notNull().default(""),
  instructions: text("instructions").notNull().default(""),
  videoUrl: text("video_url"),
  sourceUrl: text("source_url"),
  downloadUrl: text("download_url"),
  coverFileId: uuid("cover_file_id").references(() => files.id, { onDelete: "set null" }),
  status: gameStatus("status").notNull().default("draft"),
  finalVersionId: uuid("final_version_id"),
  publishedAt: ts("published_at"),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("games_slug_uq").on(t.eventId, t.slug)]);

export const gameScreenshots = pgTable("game_screenshots", {
  gameId: uuid("game_id").notNull().references(() => games.id, { onDelete: "cascade" }),
  fileId: uuid("file_id").notNull().references(() => files.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.gameId, t.fileId] })]);

export const gameVersions = pgTable("game_versions", {
  id: id(),
  gameId: uuid("game_id").notNull().references(() => games.id, { onDelete: "cascade" }),
  number: integer("number").notNull(),
  notes: text("notes").notNull().default(""),
  fileId: uuid("file_id").references(() => files.id, { onDelete: "restrict" }),
  downloadUrl: text("download_url"),
  /** HTML5 paketinin açıldığı klasör; yalnızca index.html içeren doğrulanmış arşivlerde dolu. */
  playKey: text("play_key"),
  submittedBy: uuid("submitted_by").references(() => users.id, { onDelete: "set null" }),
  submittedAt: ts("submitted_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("game_versions_uq").on(t.gameId, t.number),
  check("game_versions_source_ck", sql`${t.fileId} is not null or ${t.downloadUrl} is not null`),
]);

export const deadlineChanges = pgTable("deadline_changes", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  teamId: uuid("team_id").references(() => teams.id, { onDelete: "cascade" }),
  oldEnd: ts("old_end"),
  newEnd: ts("new_end").notNull(),
  reason: text("reason").notNull(),
  byId: uuid("by_id").references(() => users.id, { onDelete: "set null" }),
  at: ts("at").notNull().defaultNow(),
}, (t) => [index("deadline_changes_idx").on(t.eventId)]);

export const juryReviews = pgTable("jury_reviews", {
  id: id(),
  gameId: uuid("game_id").notNull().references(() => games.id, { onDelete: "cascade" }),
  jurorId: uuid("juror_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  status: reviewStatus("status").notNull().default("draft"),
  feedback: text("feedback").notNull().default(""),
  submittedAt: ts("submitted_at"),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("jury_reviews_uq").on(t.gameId, t.jurorId)]);

export const juryScores = pgTable("jury_scores", {
  reviewId: uuid("review_id").notNull().references(() => juryReviews.id, { onDelete: "cascade" }),
  criterionId: uuid("criterion_id").notNull().references(() => criteria.id, { onDelete: "restrict" }),
  score: integer("score").notNull(),
}, (t) => [primaryKey({ columns: [t.reviewId, t.criterionId] })]);

export const awards = pgTable("awards", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  prize: text("prize").notNull().default(""),
  basis: text("basis", { enum: ["overall", "criterion", "public", "manual"] }).notNull(),
  rank: integer("rank").notNull().default(1),
  criterionId: uuid("criterion_id").references(() => criteria.id, { onDelete: "set null" }),
  winnerGameId: uuid("winner_game_id").references(() => games.id, { onDelete: "set null" }),
  position: integer("position").notNull().default(0),
}, (t) => [uniqueIndex("awards_uq").on(t.eventId, t.name)]);

export const results = pgTable("results", {
  eventId: uuid("event_id").primaryKey().references(() => events.id, { onDelete: "cascade" }),
  ranking: jsonb("ranking").$type<RankingRow[]>().notNull(),
  finalizedBy: uuid("finalized_by").references(() => users.id, { onDelete: "set null" }),
  finalizedAt: ts("finalized_at").notNull().defaultNow(),
  announcedAt: ts("announced_at"),
});
export type RankingRow = {
  gameId: string; title: string; teamName: string; score: number; rank: number;
  reviews: number; votes: number; byCriterion: Record<string, number>;
};

export const votes = pgTable("votes", {
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  gameId: uuid("game_id").notNull().references(() => games.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.eventId, t.userId] }), index("votes_game_idx").on(t.gameId)]);

/* ───────────── Medya ───────────── */
export const albums = pgTable("albums", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
}, (t) => [uniqueIndex("albums_uq").on(t.eventId, t.title)]);

export const posts = pgTable("posts", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  authorId: uuid("author_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  albumId: uuid("album_id").references(() => albums.id, { onDelete: "set null" }),
  caption: text("caption").notNull().default(""),
  kind: text("kind", { enum: ["image", "video"] }).notNull(),
  fileId: uuid("file_id").notNull().references(() => files.id, { onDelete: "restrict" }),
  thumbFileId: uuid("thumb_file_id").references(() => files.id, { onDelete: "set null" }),
  visibility: visibility("visibility").notNull().default("event"),
  isHidden: boolean("is_hidden").notNull().default(false),
  createdAt: createdAt(),
}, (t) => [index("posts_event_idx").on(t.eventId, t.createdAt)]);

export const postTags = pgTable("post_tags", {
  id: id(),
  postId: uuid("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  teamId: uuid("team_id").references(() => teams.id, { onDelete: "cascade" }),
}, (t) => [
  index("post_tags_idx").on(t.postId),
  check("post_tags_one_ck", sql`num_nonnulls(${t.userId}, ${t.teamId}) = 1`),
]);

export const likes = pgTable("likes", {
  postId: uuid("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.postId, t.userId] })]);

export const comments = pgTable("comments", {
  id: id(),
  postId: uuid("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
  authorId: uuid("author_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  body: text("body").notNull(),
  isHidden: boolean("is_hidden").notNull().default(false),
  createdAt: createdAt(),
}, (t) => [index("comments_idx").on(t.postId, t.createdAt)]);

export const reports = pgTable("reports", {
  id: id(),
  postId: uuid("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
  reporterId: uuid("reporter_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  reason: text("reason").notNull(),
  resolvedAt: ts("resolved_at"),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("reports_uq").on(t.postId, t.reporterId)]);

/* ───────────── Belgeler ───────────── */
export const certificateTemplates = pgTable("certificate_templates", {
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  kind: text("kind", { enum: ["participant", "instructor", "assistant", "jury", "award"] }).notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  signatory: text("signatory").notNull().default(""),
}, (t) => [primaryKey({ columns: [t.eventId, t.kind] })]);

export const certificates = pgTable("certificates", {
  id: id(),
  number: text("number").notNull().unique(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "restrict" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  kind: text("kind", { enum: ["participant", "instructor", "assistant", "jury", "award"] }).notNull(),
  awardId: uuid("award_id").references(() => awards.id, { onDelete: "set null" }),
  /** Belge verildiği andaki metin ve renkler: şablon değişse de geçmiş belge değişmez. */
  snapshot: jsonb("snapshot").$type<{ name: string; title: string; body: string; signatory: string; eventName: string; ground: string; accent: string; thread: string }>().notNull(),
  issuedAt: ts("issued_at").notNull().defaultNow(),
  revokedAt: ts("revoked_at"),
  revokeReason: text("revoke_reason"),
}, (t) => [
  uniqueIndex("certificates_uq").on(t.eventId, t.userId, t.kind, sql`coalesce(${t.awardId}, '00000000-0000-0000-0000-000000000000'::uuid)`)
    .where(sql`${t.revokedAt} is null`),
  index("certificates_user_idx").on(t.userId),
]);

/* ───────────── Bütçe ve organizasyon ───────────── */
export const budgetEntries = pgTable("budget_entries", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  direction: text("direction", { enum: ["income", "expense"] }).notNull(),
  category: text("category").notNull(),
  description: text("description").notNull().default(""),
  planned: money("planned").notNull().default(0),
  actual: money("actual").notNull().default(0),
  entryDate: date("entry_date"),
}, (t) => [index("budget_event_idx").on(t.eventId), check("budget_positive_ck", sql`${t.planned} >= 0 and ${t.actual} >= 0`)]);

export const equipment = pgTable("equipment", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  quantity: integer("quantity").notNull(),
  note: text("note").notNull().default(""),
}, (t) => [uniqueIndex("equipment_uq").on(t.eventId, t.name), check("equipment_qty_ck", sql`${t.quantity} >= 0`)]);

export const equipmentAllocations = pgTable("equipment_allocations", {
  equipmentId: uuid("equipment_id").notNull().references(() => equipment.id, { onDelete: "cascade" }),
  teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  quantity: integer("quantity").notNull(),
}, (t) => [primaryKey({ columns: [t.equipmentId, t.teamId] }), check("allocations_qty_ck", sql`${t.quantity} > 0`)]);

export const meals = pgTable("meals", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  servedAt: ts("served_at").notNull(),
  name: text("name").notNull(),
  headcount: integer("headcount").notNull(),
  unitCost: money("unit_cost").notNull().default(0),
}, (t) => [index("meals_idx").on(t.eventId, t.servedAt)]);

export const orgTasks = pgTable("org_tasks", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  assigneeId: uuid("assignee_id").references(() => users.id, { onDelete: "set null" }),
  status: taskStatus("status").notNull().default("todo"),
  dueAt: ts("due_at"),
}, (t) => [index("org_tasks_idx").on(t.eventId, t.status)]);

