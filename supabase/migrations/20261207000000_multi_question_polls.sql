-- Multi-question polls (Google-Forms-style).
--
-- Questions ride announcements as jsonb (a flat SignupField[], the exact shape
-- events.signup_questions roles and forms.fields already use), and responses
-- land in poll_submissions as StoredResponse[] snapshots — the same model
-- event_signups.responses and form_submissions.responses use. The anonymous
-- one-vote-per-device rule carries over verbatim: voter_key is the sha256 of
-- the per-device cookie token, unique (announcement_id, voter_key) is the
-- dedup, and ip_hash remains a burst rate-limit signal only (the church
-- shares one Wi-Fi IP, so IP must never be used for dedup).
--
-- Two per-poll toggles:
--  * poll_collect_identity — when true the public form asks for name and
--    email/phone (like event signups); submissions store them. When false the
--    poll stays anonymous and the columns stay null.
--  * poll_show_results — when true voters see aggregate bars for choice/scale
--    questions after submitting (text answers never leave the server); when
--    false they just get a thank-you. Admins always see everything.
--
-- This REPLACES the single-question poll_options/poll_votes model. The one
-- existing poll is converted: its options become one required select question
-- (id 'choice'), each vote becomes a submission that snapshots the chosen
-- option's label and keeps its voter_key / ip_hash / created_at, so returning
-- devices still read as "already responded" and the old bars reproduce. Its
-- results email was already sent (poll_results_sent_at is set), so nothing
-- refires. Then the legacy tables are dropped — no readers remain.

alter table public.announcements
  add column poll_questions jsonb not null default '[]'::jsonb,
  add column poll_collect_identity boolean not null default false,
  add column poll_show_results boolean not null default true;

create table public.poll_submissions (
  id uuid primary key default gen_random_uuid(),
  announcement_id uuid not null references public.announcements (id) on delete cascade,
  voter_key text not null,
  ip_hash text,
  -- Filled only when the poll's "Ask for name & contact" toggle is on.
  name text,
  contact text,
  responses jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (announcement_id, voter_key)
);

create index poll_submissions_announcement_idx
  on public.poll_submissions (announcement_id, created_at);
-- Serves the per-IP burst rate limit (recent submissions on one poll from one IP).
create index poll_submissions_ip_recent_idx
  on public.poll_submissions (announcement_id, ip_hash, created_at);

-- Responses never leave the server: RLS on, zero policies, service-role only
-- (the same posture poll_votes had).
alter table public.poll_submissions enable row level security;

-- ── Data migration: each legacy poll becomes one required select question. ──
update public.announcements a
set poll_questions = jsonb_build_array(jsonb_build_object(
      'id', 'choice',
      'label', 'Your pick',
      'type', 'select',
      'required', true,
      'options', (select jsonb_agg(o.label order by o.position)
                  from public.poll_options o where o.announcement_id = a.id)))
where a.kind = 'poll'
  and exists (select 1 from public.poll_options o where o.announcement_id = a.id);

insert into public.poll_submissions (announcement_id, voter_key, ip_hash, responses, created_at)
select v.announcement_id, v.voter_key, v.ip_hash,
       jsonb_build_array(jsonb_build_object('id', 'choice', 'label', 'Your pick', 'value', o.label)),
       v.created_at
from public.poll_votes v
join public.poll_options o on o.id = v.option_id;

drop table public.poll_votes;
drop table public.poll_options;
