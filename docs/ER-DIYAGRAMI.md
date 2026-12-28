<!-- Bu dosya `npm run docs:api` ile koddan üretilir. -->
# Veritabanı

69 tablo. Diyagramlar okunabilsin diye alanlara bölündü; alanlar arası yabancı anahtarlar sonda listelenir. Şema: `src/db/schema.ts`, veritabanı kuralları ve arşiv kilidi: `src/db/migrations/0001_guards.sql`.

## Kimlik ve sistem

```mermaid
erDiagram
  audit_logs {
    uuid id PK
    timestamp_with_time_zone at
    uuid actor_id FK
    uuid event_id FK
    text action
    text entity_id
    jsonb data
  }
  auth_tokens {
    uuid id PK
    uuid user_id FK
    text kind
    text token_hash
    timestamp_with_time_zone expires_at
    timestamp_with_time_zone used_at
    timestamp_with_time_zone created_at
  }
  departments {
    uuid id PK
    uuid faculty_id FK
    text name
    boolean is_active
  }
  email_templates {
    uuid id PK
    uuid event_id FK
    text key
    text subject
    text body
  }
  emails {
    uuid id PK
    uuid event_id FK
    uuid user_id FK
    text to_address
    text template
    text subject
    text body
    text secret
    email_status status
    integer attempts
    text last_error
    timestamp_with_time_zone next_attempt_at
    text dedupe_key
    timestamp_with_time_zone sent_at
    timestamp_with_time_zone created_at
  }
  faculties {
    uuid id PK
    text name
    boolean is_active
  }
  files {
    uuid id PK
    text storage_key
    file_scope scope
    text kind
    uuid owner_id FK
    uuid event_id
    text name
    text mime
    bigint size
    text sha256
    integer width
    integer height
    timestamp_with_time_zone created_at
  }
  jobs {
    uuid id PK
    text type
    jsonb payload
    text status
    integer attempts
    text last_error
    timestamp_with_time_zone run_at
    timestamp_with_time_zone created_at
  }
  notifications {
    uuid id PK
    uuid user_id FK
    uuid event_id FK
    text title
    text body
    text link
    text dedupe_key
    timestamp_with_time_zone read_at
    timestamp_with_time_zone created_at
  }
  rate_limits {
    text key PK
    integer count
    timestamp_with_time_zone reset_at
  }
  sessions {
    uuid id PK
    uuid user_id FK
    text token_hash
    text user_agent
    timestamp_with_time_zone created_at
    timestamp_with_time_zone last_seen_at
    timestamp_with_time_zone expires_at
  }
  users {
    uuid id PK
    text email
    text name
    text phone
    text password_hash
    boolean is_admin
    boolean is_active
    timestamp_with_time_zone email_verified_at
    text bio
    text title
    text github_url
    text portfolio_url
    uuid avatar_file_id
    timestamp_with_time_zone anonymized_at
    timestamp_with_time_zone created_at
  }
  users ||--o{ audit_logs : actor_id
  users ||--o{ auth_tokens : user_id
  faculties ||--o{ departments : faculty_id
  users ||--o{ emails : user_id
  users ||--o{ files : owner_id
  users ||--o{ notifications : user_id
  users ||--o{ sessions : user_id
```

## Etkinlik ve başvuru

```mermaid
erDiagram
  announcements {
    uuid id PK
    uuid event_id FK
    text title
    text body
    jsonb audience
    boolean is_public
    boolean send_email
    timestamp_with_time_zone publish_at
    timestamp_with_time_zone published_at
    uuid author_id FK
    timestamp_with_time_zone created_at
  }
  application_notes {
    uuid application_id FK
    uuid reviewer_id FK
    text body
    timestamp_with_time_zone updated_at
  }
  application_scores {
    uuid application_id FK
    uuid reviewer_id FK
    uuid criterion_id FK
    integer score
  }
  applications {
    uuid id PK
    uuid event_id FK
    uuid user_id FK
    text full_name
    text student_no
    text email
    text phone
    uuid department_id FK
    integer grade
    numeric gpa
    category category
    uuid transcript_file_id FK
    jsonb answers
    application_status status
    verification student_status
    integer reserve_rank
    text decision_reason
    uuid decided_by FK
    timestamp_with_time_zone decided_at
    timestamp_with_time_zone consent_at
    timestamp_with_time_zone created_at
    timestamp_with_time_zone updated_at
  }
  criteria {
    uuid id PK
    uuid event_id FK
    text scope
    text name
    text hint
    integer weight
    integer min_score
    integer max_score
    integer position
  }
  event_members {
    uuid event_id FK
    uuid user_id FK
    event_role role
    category category
    boolean is_active
    text left_reason
    timestamp_with_time_zone created_at
  }
  event_secrets {
    uuid event_id PK
    text jam_theme
    text jam_theme_note
    timestamp_with_time_zone reveal_at
    timestamp_with_time_zone announced_at
  }
  event_themes {
    uuid event_id PK
    text ground
    text accent
    text thread
    text font
    jsonb layout
    uuid logo_file_id FK
    uuid cover_file_id FK
    uuid background_file_id FK
  }
  events {
    uuid id PK
    text slug
    text name
    integer year
    text tagline
    text description
    text location
    text contact_email
    text contact_phone
    text rules
    event_status status
    boolean is_listed
    timestamp_with_time_zone apply_opens_at
    timestamp_with_time_zone apply_closes_at
    timestamp_with_time_zone confirm_by
    timestamp_with_time_zone camp_starts_at
    timestamp_with_time_zone camp_ends_at
    timestamp_with_time_zone inputs_due_at
    timestamp_with_time_zone jam_starts_at
    timestamp_with_time_zone jam_ends_at
    timestamp_with_time_zone jury_due_at
    timestamp_with_time_zone voting_opens_at
    timestamp_with_time_zone voting_closes_at
    timestamp_with_time_zone results_at
    integer quota_programmer
    integer quota_designer
    jsonb config
    uuid copied_from_id
    timestamp_with_time_zone archived_at
    jsonb archive_snapshot
    timestamp_with_time_zone created_at
  }
  faqs {
    uuid id PK
    uuid event_id FK
    text question
    text answer
    integer position
  }
  form_fields {
    uuid id PK
    uuid event_id FK
    text key
    text label
    text hint
    text type
    jsonb options
    boolean is_required
    boolean is_enabled
    integer position
  }
  invitations {
    uuid id PK
    uuid application_id FK
    invitation_status status
    timestamp_with_time_zone expires_at
    timestamp_with_time_zone responded_at
    timestamp_with_time_zone created_at
  }
  sponsors {
    uuid id PK
    uuid event_id FK
    text name
    text url
    text tier
    uuid logo_file_id FK
    numeric cash_amount
    text in_kind
    numeric in_kind_value
  }
  events ||--o{ announcements : event_id
  applications ||--o{ application_notes : application_id
  applications ||--o{ application_scores : application_id
  criteria ||--o{ application_scores : criterion_id
  events ||--o{ applications : event_id
  events ||--o{ criteria : event_id
  events ||--o{ event_members : event_id
  events ||--o{ event_secrets : event_id
  events ||--o{ event_themes : event_id
  events ||--o{ events : copied_from_id
  events ||--o{ faqs : event_id
  events ||--o{ form_fields : event_id
  applications ||--o{ invitations : application_id
  events ||--o{ sponsors : event_id
```

## Eğitim, yoklama, hakediş

```mermaid
erDiagram
  attendance {
    uuid session_id FK
    uuid user_id FK
    attendance_status status
    text method
    text note
    timestamp_with_time_zone at
  }
  attendance_history {
    uuid id PK
    uuid session_id FK
    uuid user_id FK
    attendance_status old_status
    attendance_status new_status
    text note
    uuid by_id FK
    timestamp_with_time_zone at
  }
  attendance_sessions {
    uuid id PK
    uuid training_id FK
    text label
    timestamp_with_time_zone starts_at
    text qr_secret
    timestamp_with_time_zone qr_open_until
  }
  earning_adjustments {
    uuid id PK
    uuid earning_id FK
    integer old_minutes
    integer new_minutes
    numeric old_amount
    numeric new_amount
    text reason
    uuid by_id FK
    timestamp_with_time_zone at
  }
  earnings {
    uuid id PK
    uuid event_id FK
    uuid training_id FK
    uuid user_id FK
    text role
    integer minutes
    numeric hourly
    numeric amount
    earning_status status
    uuid approved_by FK
    timestamp_with_time_zone approved_at
    date paid_on
    text payment_note
    timestamp_with_time_zone created_at
  }
  fee_rates {
    uuid id PK
    uuid event_id FK
    text role
    uuid user_id FK
    uuid training_id FK
    numeric hourly
    timestamp_with_time_zone updated_at
  }
  materials {
    uuid id PK
    uuid training_id FK
    uuid author_id FK
    text kind
    text title
    text body
    text url
    uuid file_id FK
    timestamp_with_time_zone created_at
  }
  questions {
    uuid id PK
    uuid training_id FK
    uuid author_id FK
    text body
    text answer
    uuid answered_by FK
    timestamp_with_time_zone answered_at
    timestamp_with_time_zone created_at
  }
  training_feedback {
    uuid training_id FK
    uuid user_id FK
    integer rating
    text comment
  }
  training_staff {
    uuid training_id FK
    uuid user_id FK
    text role
  }
  trainings {
    uuid id PK
    uuid event_id FK
    text title
    text description
    text location
    timestamp_with_time_zone starts_at
    integer planned_minutes
    integer actual_minutes
    uuid actual_reported_by FK
    timestamp_with_time_zone actual_approved_at
    timestamp_with_time_zone created_at
  }
  attendance_sessions ||--o{ attendance : session_id
  attendance_sessions ||--o{ attendance_history : session_id
  trainings ||--o{ attendance_sessions : training_id
  earnings ||--o{ earning_adjustments : earning_id
  trainings ||--o{ earnings : training_id
  trainings ||--o{ fee_rates : training_id
  trainings ||--o{ materials : training_id
  trainings ||--o{ questions : training_id
  trainings ||--o{ training_feedback : training_id
  trainings ||--o{ training_staff : training_id
```

## Takım, oyun, jüri

```mermaid
erDiagram
  awards {
    uuid id PK
    uuid event_id FK
    text name
    text prize
    text basis
    integer rank
    uuid criterion_id FK
    uuid winner_game_id FK
    integer position
  }
  creative_inputs {
    uuid event_id FK
    uuid user_id FK
    jsonb values
    timestamp_with_time_zone updated_at
  }
  devlogs {
    uuid id PK
    uuid team_id FK
    uuid author_id FK
    text title
    text body
    timestamp_with_time_zone created_at
  }
  game_screenshots {
    uuid game_id FK
    uuid file_id FK
  }
  game_versions {
    uuid id PK
    uuid game_id FK
    integer number
    text notes
    uuid file_id FK
    text download_url
    text play_key
    uuid submitted_by FK
    timestamp_with_time_zone submitted_at
  }
  games {
    uuid id PK
    uuid event_id FK
    uuid team_id FK
    text slug
    text title
    text description
    text genre
    text engine
    text technologies
    text instructions
    text video_url
    text source_url
    text download_url
    uuid cover_file_id FK
    game_status status
    uuid final_version_id
    timestamp_with_time_zone published_at
    timestamp_with_time_zone created_at
  }
  jury_reviews {
    uuid id PK
    uuid game_id FK
    uuid juror_id FK
    review_status status
    text feedback
    timestamp_with_time_zone submitted_at
    timestamp_with_time_zone updated_at
  }
  jury_scores {
    uuid review_id FK
    uuid criterion_id FK
    integer score
  }
  results {
    uuid event_id PK
    jsonb ranking
    uuid finalized_by FK
    timestamp_with_time_zone finalized_at
    timestamp_with_time_zone announced_at
  }
  support_requests {
    uuid id PK
    uuid team_id FK
    uuid created_by FK
    text title
    text body
    support_status status
    uuid assignee_id FK
    text resolution
    timestamp_with_time_zone created_at
    timestamp_with_time_zone resolved_at
  }
  team_changes {
    uuid id PK
    uuid event_id FK
    uuid user_id FK
    text from_team
    text to_team
    text reason
    uuid by_id FK
    timestamp_with_time_zone at
  }
  team_members {
    uuid id PK
    uuid team_id FK
    uuid event_id FK
    uuid user_id FK
    category category
    text duty
    timestamp_with_time_zone joined_at
    timestamp_with_time_zone left_at
  }
  team_runs {
    uuid id PK
    uuid event_id FK
    text seed
    text status
    jsonb result
    text reason
    uuid by_id FK
    timestamp_with_time_zone at
  }
  team_tasks {
    uuid id PK
    uuid team_id FK
    text title
    task_status status
    uuid assignee_id FK
    timestamp_with_time_zone created_at
  }
  teams {
    uuid id PK
    uuid event_id FK
    text name
    text slug
    text about
    text repo_url
    uuid logo_file_id FK
    uuid workspace_id FK
    timestamp_with_time_zone extended_until
    timestamp_with_time_zone created_at
  }
  votes {
    uuid event_id FK
    uuid user_id FK
    uuid game_id FK
    timestamp_with_time_zone created_at
  }
  games ||--o{ awards : winner_game_id
  teams ||--o{ devlogs : team_id
  games ||--o{ game_screenshots : game_id
  games ||--o{ game_versions : game_id
  teams ||--o{ games : team_id
  games ||--o{ jury_reviews : game_id
  jury_reviews ||--o{ jury_scores : review_id
  teams ||--o{ support_requests : team_id
  teams ||--o{ team_members : team_id
  teams ||--o{ team_tasks : team_id
  games ||--o{ votes : game_id
```

## Medya, belge, organizasyon

```mermaid
erDiagram
  albums {
    uuid id PK
    uuid event_id FK
    text title
  }
  budget_entries {
    uuid id PK
    uuid event_id FK
    text direction
    text category
    text description
    numeric planned
    numeric actual
    date entry_date
  }
  certificate_templates {
    uuid event_id FK
    text kind
    text title
    text body
    text signatory
  }
  certificates {
    uuid id PK
    text number
    uuid event_id FK
    uuid user_id FK
    text kind
    uuid award_id FK
    jsonb snapshot
    timestamp_with_time_zone issued_at
    timestamp_with_time_zone revoked_at
    text revoke_reason
  }
  comments {
    uuid id PK
    uuid post_id FK
    uuid author_id FK
    text body
    boolean is_hidden
    timestamp_with_time_zone created_at
  }
  deadline_changes {
    uuid id PK
    uuid event_id FK
    uuid team_id FK
    timestamp_with_time_zone old_end
    timestamp_with_time_zone new_end
    text reason
    uuid by_id FK
    timestamp_with_time_zone at
  }
  equipment {
    uuid id PK
    uuid event_id FK
    text name
    integer quantity
    text note
  }
  equipment_allocations {
    uuid equipment_id FK
    uuid team_id FK
    integer quantity
  }
  file_blobs {
    text key
    integer part
    bytea data
  }
  github_snapshots {
    uuid application_id PK
    text status
    jsonb data
    timestamp_with_time_zone fetched_at
  }
  likes {
    uuid post_id FK
    uuid user_id FK
  }
  meals {
    uuid id PK
    uuid event_id FK
    timestamp_with_time_zone served_at
    text name
    integer headcount
    numeric unit_cost
  }
  org_tasks {
    uuid id PK
    uuid event_id FK
    text title
    uuid assignee_id FK
    task_status status
    timestamp_with_time_zone due_at
  }
  post_tags {
    uuid id PK
    uuid post_id FK
    uuid user_id FK
    uuid team_id FK
  }
  posts {
    uuid id PK
    uuid event_id FK
    uuid author_id FK
    uuid album_id FK
    text caption
    text kind
    uuid file_id FK
    uuid thumb_file_id FK
    visibility visibility
    boolean is_hidden
    timestamp_with_time_zone created_at
  }
  reports {
    uuid id PK
    uuid post_id FK
    uuid reporter_id FK
    text reason
    timestamp_with_time_zone resolved_at
    timestamp_with_time_zone created_at
  }
  workspaces {
    uuid id PK
    uuid event_id FK
    text name
    integer capacity
  }
  posts ||--o{ comments : post_id
  equipment ||--o{ equipment_allocations : equipment_id
  posts ||--o{ likes : post_id
  posts ||--o{ post_tags : post_id
  albums ||--o{ posts : album_id
  posts ||--o{ reports : post_id
```

## Bütün yabancı anahtarlar

| Tablo | Sütun | Hedef | Silinince |
|---|---|---|---|
| albums | event_id | events | cascade |
| announcements | event_id | events | cascade |
| announcements | author_id | users | set null |
| application_notes | application_id | applications | cascade |
| application_notes | reviewer_id | users | cascade |
| application_scores | application_id | applications | cascade |
| application_scores | reviewer_id | users | cascade |
| application_scores | criterion_id | criteria | cascade |
| applications | event_id | events | cascade |
| applications | user_id | users | cascade |
| applications | department_id | departments | no action |
| applications | transcript_file_id | files | set null |
| applications | decided_by | users | set null |
| attendance | session_id | attendance_sessions | cascade |
| attendance | user_id | users | cascade |
| attendance_history | session_id | attendance_sessions | cascade |
| attendance_history | user_id | users | cascade |
| attendance_history | by_id | users | set null |
| attendance_sessions | training_id | trainings | cascade |
| audit_logs | actor_id | users | set null |
| audit_logs | event_id | events | set null |
| auth_tokens | user_id | users | cascade |
| awards | event_id | events | cascade |
| awards | criterion_id | criteria | set null |
| awards | winner_game_id | games | set null |
| budget_entries | event_id | events | cascade |
| certificate_templates | event_id | events | cascade |
| certificates | event_id | events | restrict |
| certificates | user_id | users | restrict |
| certificates | award_id | awards | set null |
| comments | post_id | posts | cascade |
| comments | author_id | users | cascade |
| creative_inputs | event_id | events | cascade |
| creative_inputs | user_id | users | cascade |
| criteria | event_id | events | cascade |
| deadline_changes | event_id | events | cascade |
| deadline_changes | team_id | teams | cascade |
| deadline_changes | by_id | users | set null |
| departments | faculty_id | faculties | cascade |
| devlogs | team_id | teams | cascade |
| devlogs | author_id | users | set null |
| earning_adjustments | earning_id | earnings | cascade |
| earning_adjustments | by_id | users | set null |
| earnings | event_id | events | cascade |
| earnings | training_id | trainings | restrict |
| earnings | user_id | users | restrict |
| earnings | approved_by | users | set null |
| email_templates | event_id | events | cascade |
| emails | event_id | events | cascade |
| emails | user_id | users | cascade |
| equipment | event_id | events | cascade |
| equipment_allocations | equipment_id | equipment | cascade |
| equipment_allocations | team_id | teams | cascade |
| event_members | event_id | events | cascade |
| event_members | user_id | users | cascade |
| event_secrets | event_id | events | cascade |
| event_themes | event_id | events | cascade |
| event_themes | logo_file_id | files | set null |
| event_themes | cover_file_id | files | set null |
| event_themes | background_file_id | files | set null |
| events | copied_from_id | events | set null |
| faqs | event_id | events | cascade |
| fee_rates | event_id | events | cascade |
| fee_rates | user_id | users | cascade |
| fee_rates | training_id | trainings | cascade |
| files | owner_id | users | set null |
| form_fields | event_id | events | cascade |
| game_screenshots | game_id | games | cascade |
| game_screenshots | file_id | files | cascade |
| game_versions | game_id | games | cascade |
| game_versions | file_id | files | restrict |
| game_versions | submitted_by | users | set null |
| games | event_id | events | cascade |
| games | team_id | teams | cascade |
| games | cover_file_id | files | set null |
| github_snapshots | application_id | applications | cascade |
| invitations | application_id | applications | cascade |
| jury_reviews | game_id | games | cascade |
| jury_reviews | juror_id | users | restrict |
| jury_scores | review_id | jury_reviews | cascade |
| jury_scores | criterion_id | criteria | restrict |
| likes | post_id | posts | cascade |
| likes | user_id | users | cascade |
| materials | training_id | trainings | cascade |
| materials | author_id | users | set null |
| materials | file_id | files | set null |
| meals | event_id | events | cascade |
| notifications | user_id | users | cascade |
| notifications | event_id | events | cascade |
| org_tasks | event_id | events | cascade |
| org_tasks | assignee_id | users | set null |
| post_tags | post_id | posts | cascade |
| post_tags | user_id | users | cascade |
| post_tags | team_id | teams | cascade |
| posts | event_id | events | cascade |
| posts | author_id | users | cascade |
| posts | album_id | albums | set null |
| posts | file_id | files | restrict |
| posts | thumb_file_id | files | set null |
| questions | training_id | trainings | cascade |
| questions | author_id | users | cascade |
| questions | answered_by | users | set null |
| reports | post_id | posts | cascade |
| reports | reporter_id | users | cascade |
| results | event_id | events | cascade |
| results | finalized_by | users | set null |
| sessions | user_id | users | cascade |
| sponsors | event_id | events | cascade |
| sponsors | logo_file_id | files | set null |
| support_requests | team_id | teams | cascade |
| support_requests | created_by | users | set null |
| support_requests | assignee_id | users | set null |
| team_changes | event_id | events | cascade |
| team_changes | user_id | users | cascade |
| team_changes | by_id | users | set null |
| team_members | team_id | teams | cascade |
| team_members | event_id | events | cascade |
| team_members | user_id | users | cascade |
| team_runs | event_id | events | cascade |
| team_runs | by_id | users | set null |
| team_tasks | team_id | teams | cascade |
| team_tasks | assignee_id | users | set null |
| teams | event_id | events | cascade |
| teams | logo_file_id | files | set null |
| teams | workspace_id | workspaces | set null |
| training_feedback | training_id | trainings | cascade |
| training_feedback | user_id | users | cascade |
| training_staff | training_id | trainings | cascade |
| training_staff | user_id | users | cascade |
| trainings | event_id | events | cascade |
| trainings | actual_reported_by | users | set null |
| votes | event_id | events | cascade |
| votes | user_id | users | cascade |
| votes | game_id | games | cascade |
| workspaces | event_id | events | cascade |
