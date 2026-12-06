-- Add Outreach to the shared audience taxonomy (Youth / Sisterhood /
-- Brotherhood / Marriage / Music / Outreach / General) for community outreach
-- and evangelism — caroling, service projects, community days. Same constraint
-- swap as 20261103000100_music_ministry.sql: categories are text + check (not
-- enums) precisely so this never needs an enum migration.
--
-- Also adds events.announce: events are synthesized into the public
-- Announcements feed at read time (lib/announcements.ts), so until now the
-- only way to hide an event's announcement card was to unpublish the whole
-- event. announce = false keeps the event on /events and its signup page but
-- drops the auto-generated announcement card (e.g. when a manual announcement
-- already covers it).

alter table public.events
  drop constraint events_category_check;
alter table public.events
  add constraint events_category_check
  check (category in ('Youth', 'Sisterhood', 'Brotherhood', 'Marriage', 'Music', 'Outreach', 'General'));

alter table public.announcements
  drop constraint announcements_category_check;
alter table public.announcements
  add constraint announcements_category_check
  check (category in ('Youth', 'Sisterhood', 'Brotherhood', 'Marriage', 'Music', 'Outreach', 'General'));

alter table public.prayer_requests
  drop constraint prayer_requests_ministry_check;
alter table public.prayer_requests
  add constraint prayer_requests_ministry_check
  check (ministry in ('Youth', 'Sisterhood', 'Brotherhood', 'Marriage', 'Music', 'Outreach', 'General'));

alter table public.feedback
  drop constraint feedback_ministry_check;
alter table public.feedback
  add constraint feedback_ministry_check
  check (ministry in ('Youth', 'Sisterhood', 'Brotherhood', 'Marriage', 'Music', 'Outreach', 'General'));

alter table public.events
  add column announce boolean not null default true;
