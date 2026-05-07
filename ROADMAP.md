# APA Foster Tracker — Engineering Roadmap

**App:** Progressive Web App for APA neonatal foster parents  
**Shelter:** Austin Pets Alive (APA)  
**MVP Goal:** Single-user PWA to manage one active foster, track kittens, submit required reports  
**Stack:** React + Vite (PWA) · Supabase (PostgreSQL + future auth) · Resend (email) · Vercel (hosting)

---

## Tech Stack Rationale

| Layer | Choice | Why |
|---|---|---|
| Frontend | React + Vite + vite-plugin-pwa | Fast PWA setup, add-to-home-screen on mobile, no app store |
| Styling | Tailwind CSS + shadcn/ui | Mobile-first, fast to build, accessible components |
| Backend | Next.js API routes (or Hono on Vercel) | One deploy, email sending, data mutations |
| Database | Supabase (PostgreSQL) | Free tier, easy setup, auth ready for v2 multi-user |
| Email | Resend | Free tier (3k/mo), React Email templates, dead simple |
| Hosting | Vercel | Free tier, automatic deploys from git |
| State | Zustand or React Query | Lightweight, works well with Supabase client |

**Total cost at MVP: $0/month** (all free tiers)

---

## Data Model

### `fosters`
| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| type | enum | `pregnant_cat`, `bottle_baby`, `dog`, `cat` |
| name | text | Mom/animal name |
| breed | text | Freeform |
| apa_number | text | APA assigned ID |
| age_estimate | text | Freeform (e.g. "~1 year") |
| gender | enum | `female`, `male` |
| intake_date | date | |
| birth_date | date | Null if pre-birth intake |
| litter_letter | text | e.g. "B" — assigned by mentor after birth |
| litter_number | text | e.g. "B-24" |
| status | enum | `active`, `archived` |
| notes | text | |
| created_at | timestamp | |

### `kittens`
| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| foster_id | uuid | FK → fosters |
| placeholder_name | text | "Kitten 1" etc. before litter letter assigned |
| name | text | Final name starting with litter letter |
| apa_number | text | |
| gender | enum | `female`, `male`, `unknown` |
| color_markings | text | |
| birth_date | date | |
| status | enum | `active`, `adopted`, `deceased` |
| notes | text | |
| created_at | timestamp | |

### `weight_feeding_logs`
| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| kitten_id | uuid | FK → kittens |
| logged_at | timestamp | Date + time of weigh/feed |
| pre_weight_g | integer | Weight before feeding (grams) |
| post_weight_g | integer | Weight after feeding (grams, nullable) |
| feeding_type | enum | `nursing`, `bottle`, `gruel`, `syringe`, `weight_only` |
| notes | text | Optional |

### `medical_events`
| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| animal_id | uuid | FK — kittens OR fosters (polymorphic via animal_type) |
| animal_type | enum | `kitten`, `foster` |
| event_type | enum | `fvrcp`, `dewormer`, `felv_test`, `flea_prevention`, `microchip`, `wellness_exam`, `rabies`, `spay_neuter`, `other` |
| due_date | date | Auto-calculated from birth date |
| completed_date | date | Null until marked done |
| notes | text | |

### `email_logs`
| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| foster_id | uuid | FK → fosters |
| type | enum | `birth_alert`, `kitten_summary`, `weekly_weight`, `mentor_note` |
| sent_at | timestamp | |
| subject | text | |
| body | text | Snapshot of what was sent |

---

## MVP Phases

---

## Phase 1 — Foundation
**Goal:** App shell, new foster flow, kitten intake  
**Acceptance:** Can create a foster, add kittens, view the dashboard

### 1.1 PWA Shell
**Engineering requirements:**
- Vite + React project with `vite-plugin-pwa`
- Web manifest: name, icons, `display: standalone`, `theme_color`
- Service worker (Workbox): cache app shell for offline shell load (data still requires network)
- Mobile viewport meta, safe-area insets for notch devices
- Bottom navigation bar: Dashboard · Kittens · Timeline · Reports

**Acceptance criteria:**
- [ ] App can be added to iPhone/Android home screen and opens full-screen with no browser chrome
- [ ] App shell loads instantly on repeat visit (cached)
- [ ] Navigation works on mobile with thumb-friendly tap targets (min 44px)

---

### 1.2 New Foster Flow
**Engineering requirements:**
- "New Foster" screen: select type (`pregnant_cat`, `bottle_baby`)
- Fields: name, breed (freeform text), APA number, age estimate, gender, intake date
- Birth date field: optional at creation (can be added later when birth occurs)
- Persist to Supabase `fosters` table

**Acceptance criteria:**
- [ ] Foster can create a new foster record in under 60 seconds on mobile
- [ ] APA number field is present and saved
- [ ] Birth date is optional — foster can save record without it
- [ ] Foster type selection gates what tracking flows appear (nursing mom vs. bottle baby)
- [ ] Only one active foster at a time (creation blocked if one already active, with option to archive current)

---

### 1.3 Kitten Intake (Post-Birth)
**Engineering requirements:**
- "Log Birth" button on the foster detail screen
- If birth date not set: prompt to enter it now
- After birth date set: "Add Kitten" flow for each kitten
- Per kitten: placeholder name auto-assigned ("Kitten 1", "Kitten 2"...), gender, color/markings, APA number (optional at this stage)
- Kittens saved to `kittens` table linked to foster

**Acceptance criteria:**
- [ ] "Log Birth" records birth date and transitions foster to active litter state
- [ ] Foster can add multiple kittens in sequence without leaving the flow
- [ ] Kittens display as placeholders ("Kitten 1") until litter letter is assigned
- [ ] APA number on kittens is optional at birth, can be added later
- [ ] Kitten list shows on dashboard with gender and color summary

---

### 1.4 Litter Letter Assignment
**Engineering requirements:**
- "Assign Litter Letter" action on the foster detail screen
- Input: litter letter (single letter) + litter number (e.g. "B-24")
- After assignment: each kitten shows a name field pre-validated to start with that letter
- Saves litter_letter and litter_number to `fosters`; updates kitten names

**Acceptance criteria:**
- [ ] Litter letter assignment is accessible but not required immediately
- [ ] Once letter assigned, kitten name field enforces first letter matches (client-side validation with clear error message)
- [ ] Litter letter + number visible on dashboard header for active foster

---

## Phase 2 — Weight & Feeding Tracking
**Goal:** Core daily tracking loop — weigh, feed, weigh  
**Acceptance:** Foster can log all feeding/weight events with correct timestamps and see history

### 2.1 Log Feeding / Weight Entry
**Engineering requirements:**
- "Log Feeding" action available on each kitten card (always visible, never locked behind a prompt)
- Form fields: timestamp (defaults to now, editable), pre-weight (g), feeding type (select: nursing/bottle/gruel/syringe/weight only), post-weight (g, optional), notes (optional)
- For `weight_only` type: only pre-weight required, no feeding fields shown
- Saves to `weight_feeding_logs`
- Bottle baby mode: no behavioral difference in the form — just always available

**Acceptance criteria:**
- [ ] Log feeding form opens in 1 tap from any kitten card
- [ ] Timestamp defaults to current date/time but is editable (for backdating a missed entry)
- [ ] Grams is the only unit shown
- [ ] Post-weight is optional (can log pre-weight only)
- [ ] Entry saves and immediately reflects in kitten weight history
- [ ] Form is completable one-handed on a phone

---

### 2.2 Weight History View
**Engineering requirements:**
- Per-kitten detail screen shows chronological log of all weight/feeding entries
- Each entry shows: timestamp, pre-weight, post-weight (if logged), feeding type, notes
- Show weight delta vs. previous entry (e.g. "+12g" in green, "-5g" in red, "—" if no change)
- Highlight entries where weight is flagged (no gain 24hr / loss 24hr)

**Acceptance criteria:**
- [ ] Weight history is visible per kitten with timestamps
- [ ] Delta indicator is color-coded (green = gain, red = loss, gray = no change)
- [ ] Flagged entries are visually distinct
- [ ] History scrolls smoothly on mobile

---

### 2.3 Weight Alert
**Engineering requirements:**
- On each new weight entry save, run check: compare current pre-weight to the pre-weight entry ~24 hours prior
- If no gain or weight loss over 24hr window: show in-app alert banner on the kitten card and detail screen
- Alert is dismissible per kitten
- Alert re-triggers if the condition persists on the next entry

**Acceptance criteria:**
- [ ] Alert appears on kitten card when no weight gain or weight loss detected over 24hr window
- [ ] Alert does NOT auto-email mentor — foster decides what to do
- [ ] Alert is dismissible
- [ ] Alert clears automatically when kitten resumes gaining weight
- [ ] Alert logic correctly handles sparse data (e.g. if no entry ~24hr ago, look for nearest prior entry within 36hr window)

---

## Phase 3 — Birth Alert & Email Flows
**Goal:** App generates and sends the two required mentor emails  
**Acceptance:** Both emails can be previewed and sent from the app

### 3.1 Email Infrastructure
**Engineering requirements:**
- Resend account + API key in environment variables
- Email sending via Next.js/Hono API route (never from client)
- React Email templates for each email type
- Mentor email stored in app settings (default: bbfostermentor@austinpetsalive.org)
- All sent emails logged to `email_logs` table

**Acceptance criteria:**
- [ ] Mentor email is configurable in settings
- [ ] API key is never exposed to the client
- [ ] Sent emails are logged with subject, body snapshot, and timestamp

---

### 3.2 Birth Alert Email
**Engineering requirements:**
- Triggered by tapping "Log Birth" and completing birth date entry
- Email template: simple notification that [Mom name] has given birth
- Preview screen: shows the rendered email before sending
- "Send" button calls API route → Resend → logs to `email_logs`

**Acceptance criteria:**
- [ ] Birth alert email is generated automatically after "Log Birth" is tapped
- [ ] Foster sees a preview before sending — no auto-send
- [ ] Email sends successfully and delivery is confirmed (no silent failures)
- [ ] Sent email is logged in the app

---

### 3.3 Kitten Summary Email
**Engineering requirements:**
- Triggered manually: "Send Kitten Summary" action (available after litter letter assigned + kittens named)
- Email template: structured list — each kitten's name, gender, color/markings, birth weight
- Preview screen with edit capability (foster can tweak before sending)
- Send via same API route → logs to `email_logs`

**Acceptance criteria:**
- [ ] Kitten summary email is only available after litter letter is assigned and kittens have names
- [ ] Email lists all kittens with name, gender, color/markings, birth weight
- [ ] Foster can preview and optionally edit text before sending
- [ ] Sent email logged in app

---

## Phase 4 — Medical Timeline
**Goal:** Auto-calculated milestone roadmap per litter  
**Acceptance:** Foster can see all upcoming due dates and mark them complete

### 4.1 Auto-Calculate Medical Milestones
**Engineering requirements:**
- On birth date set (or updated), calculate and insert/upsert `medical_events` for each kitten and mom:
  - Kittens: FVRCP booster series (every 2–3 weeks until 20 weeks), dewormer series (every 2 weeks from 2 weeks), wellness check at 4 weeks and 6 weeks, FeLV test at 6 weeks, rabies at 12 weeks
  - Mom: FVRCP booster (if born-in-care), wellness exam, spay scheduling reminder (must be ≥2 weeks separated from kittens)
- FVRCP booster windows shown as ranges (e.g. "due between Oct 14–21") not single dates
- Weight-gated milestones (spay/neuter, website eligibility) shown as "eligible when ≥680g" with live weight comparison

**Acceptance criteria:**
- [ ] All milestones auto-populate when birth date is set
- [ ] Milestones are per-animal (each kitten + mom has their own timeline)
- [ ] FVRCP boosters show as 2–3 week windows, not fixed dates
- [ ] Weight-gated milestones show current weight vs. threshold (e.g. "452g / 680g needed")
- [ ] Milestones recalculate if birth date is corrected

---

### 4.2 Timeline View
**Engineering requirements:**
- Scrollable timeline view sorted by due date across all animals in the litter
- Each milestone shows: animal name, event type, due date/window, status (upcoming / due soon / overdue / completed)
- "Due soon" = within 3 days
- Tapping a milestone: mark complete (records completed_date), add notes, or open scheduling link
- APA clinic quick-links: Park & Poke pre-registration URL, Wednesday walk-in info

**Acceptance criteria:**
- [ ] Timeline shows all animals' milestones in chronological order
- [ ] Color/icon coding: upcoming (gray), due soon (yellow), overdue (red), completed (green)
- [ ] Foster can mark any milestone complete with one tap
- [ ] APA clinic links are accessible directly from the milestone detail
- [ ] Completed milestones move to a collapsed "Done" section

---

## Phase 5 — Reports
**Goal:** App generates the Friday weight report and marketing materials reminder  
**Acceptance:** Foster can send the weekly report from the app in under 30 seconds

### 5.1 Friday Weight Report
**Engineering requirements:**
- "Weekly Report" screen in Reports tab
- Auto-generates email body: bullet list of each kitten name + most recent weight (g) + optional note per kitten
- Optional per-kitten note field (pre-filled from kitten notes if any)
- Preview screen → "Send" button → API route → Resend → logged
- Friday reminder: browser notification (requires notification permission) at a user-configurable time (default: Friday 9am)

**Acceptance criteria:**
- [ ] Report auto-populates with all active kittens and their latest logged weight
- [ ] Foster can add an optional note per kitten before sending
- [ ] Foster previews the full email before sending — no auto-send
- [ ] Email sends to configured mentor address and is logged
- [ ] Friday reminder notification fires at configured time
- [ ] If no weight logged for a kitten in the past 7 days, kitten is flagged in the preview with a warning

---

### 5.2 Marketing Materials Reminder
**Engineering requirements:**
- When any kitten reaches 6 weeks old (calculated from birth date): show "Marketing Materials Due" banner on dashboard
- Banner links to: APA Kitten Profile Form, APA Cat Profile Form (for mom)
- "Mark as submitted" action removes the banner and records completion in `medical_events`

**Acceptance criteria:**
- [ ] Banner appears at 6 weeks for each kitten approaching adoption eligibility
- [ ] Direct links to APA profile forms are correct and open in browser
- [ ] "Mark submitted" dismisses the banner and logs it
- [ ] Banner is visible on dashboard without needing to navigate to timeline

---

## Phase 6 — Settings & Polish
**Goal:** App is configurable and production-ready

### 6.1 Settings Screen
**Engineering requirements:**
- Mentor email (text input, validated as email format)
- Optional PIN protection toggle: when enabled, app requires 4-digit PIN on open/resume from background
- PIN stored in localStorage (not server — it's UX protection, not security)
- Friday report reminder time (time picker)

**Acceptance criteria:**
- [ ] Mentor email change is reflected in all future email sends immediately
- [ ] PIN can be enabled, set, and disabled
- [ ] PIN prompt appears on app open and after 5 minutes backgrounded
- [ ] Reminder time is configurable and persists across sessions

---

### 6.2 Archive & Record Retention
**Engineering requirements:**
- "Mark as Adopted" action per kitten: sets status to `adopted`, records date
- "Archive Foster" action: sets foster status to `archived`
- Archived fosters accessible in "Past Fosters" list (read-only)
- On archive: retain fosters, kittens, medical_events, email_logs. Delete weight_feeding_logs older than 90 days to keep storage lean.

**Acceptance criteria:**
- [ ] Adopted kittens are removed from active dashboard but visible in archived foster
- [ ] Archived fosters are accessible and show kitten profiles + medical history
- [ ] Weight/feeding logs purged on archive (after 90 days) — high-level data retained
- [ ] No data loss of kitten profiles, APA numbers, or medical milestones on archive

---

## Post-MVP Enhancements (Backlog)

| Priority | Feature |
|---|---|
| 1 | Weight graph per kitten (trend visualization) |
| 2 | Per-kitten notes: split care notes vs. personality/marketing notes |
| 3 | Feeding reminder timer for bottle baby fosters |
| 4 | Auto-send option for Friday report (user-configurable) |
| 5 | Calendar export for due dates (Google/Apple Calendar) |
| 6 | Offline support (service worker data sync) |
| 7 | Multi-user support + mentor read-only dashboard |
| 8 | Shelter staff access |
| 9 | ShelterLuv API integration (pull records + push data; requires APA API credentials) |
| 10 | Dog foster type |
| 11 | Differentiate care notes vs. personality/marketing notes |
| 12 | Multi-litter support |

---

## MVP Launch Checklist

- [ ] PWA installable on iOS and Android
- [ ] New foster flow (pregnant cat + bottle baby types)
- [ ] Kitten intake + litter letter assignment
- [ ] Weight/feeding log with timestamps and 24hr alert
- [ ] Birth alert email (preview + send)
- [ ] Kitten summary email (preview + send)
- [ ] Medical milestone timeline (auto-calculated, markable)
- [ ] APA clinic links on timeline
- [ ] Friday weight report email (preview + send + reminder)
- [ ] Marketing materials reminder with APA form links
- [ ] Per-kitten notes
- [ ] Settings: mentor email, optional PIN, reminder time
- [ ] Archive / adopt-out flow
- [ ] Deployed to Vercel, Supabase DB live
- [ ] Tested on iPhone and Android

---

## APA-Specific Reference Data (hardcoded in app)

**Mentor email:** bbfostermentor@austinpetsalive.org  
**Emergency (business hours):** 512-466-0720  
**Emergency (after hours):** 737-384-2994  
**Park & Poke:** Saturdays 9–11am, 1st & 3rd Sundays 2–4pm · 1156 W. Cesar Chavez  
**Wednesday walk-in:** Wednesdays 11am–4pm · 4942 US-290 (no registration needed)  
**Weight threshold:** 680g / 1.5 lb (spay/neuter eligibility, website eligibility)  
**Force feeding target:** 4% of body weight per feeding  
