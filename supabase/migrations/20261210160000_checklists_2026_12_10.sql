-- The two checklists published on 2026-12-10.
-- Generated with: python3 tools/checklists_sql.py --since 2026-12-10
-- An upsert on slug, so re-applying it is harmless and keeps every member's ticks.
insert into public.checklists
  (slug, title, description, category, items, cadence, tags, min_level, published_at)
values
  ('filing-an-insurance-claim', 'Filing an Insurance Claim', 'Open this in the days after a break-in, a leak or a crash, when you have a claim to file and no idea where to start. It covers what to photograph, who to call first, and how to keep a slow claim moving.', 'Insurance', '["Photograph everything before you clean up — Pictures taken now are the evidence you cannot recreate later.", "Find your policy number and coverage limits — Knowing what you are owed shapes every call that follows.", "Call the insurer before you call a contractor — Most policies need the claim opened before any repair.", "Keep the damaged items until they say otherwise — Throwing things out early is the most common claim-killer.", "Write down the claim number and your adjuster — One reference number saves you re-explaining every time.", "Ask what the deadline for documents is — Claims stall on paperwork nobody told you to send.", "Get your own repair estimate too — A second number is what makes a low offer negotiable.", "Follow up every week in writing — A short email leaves a trail a phone call never does."]'::jsonb, 'as needed', array['Money', 'Stress', 'Assertiveness']::text[], 1, '2026-12-10T16:00:00+00:00'::timestamptz),
  ('sleeping-next-to-someone-else', 'Sleeping Next to Someone Else', 'Open this when sharing a bed is costing one or both of you sleep, through snoring, different hours or a tug of war over the blankets. It sets out the small fixes and the one conversation that usually settles it.', 'Sharing a Bed', '["Get two separate blankets instead of one — The simplest fix there is, and it ends most of the trouble.", "Agree a lights-out time you both accept — Different bedtimes are fine once they are expected.", "Keep earplugs and an eye mask by the bed — Your own kit means you are not waiting to be fixed.", "Raise it in daylight, never at two in the morning — Nobody negotiates well while furious and half asleep.", "Say what you need, not what they do wrong — Snoring is not a choice, so blame has nowhere to go.", "Ask them to mention loud snoring to a doctor — That is a question for a doctor rather than for the two of you.", "Try separate rooms on the worst nights — A night apart is a practical choice, not a verdict on anything.", "Say thank you for the change that helped — Noticing it out loud makes the next fix easy to ask for."]'::jsonb, 'as needed', array['Sleep', 'Relationships', 'Communication']::text[], 1, '2026-12-10T16:00:00+00:00'::timestamptz)
on conflict (slug) do update set
  title        = excluded.title,
  description  = excluded.description,
  category     = excluded.category,
  items        = excluded.items,
  cadence      = excluded.cadence,
  tags         = excluded.tags,
  min_level    = excluded.min_level,
  published_at = excluded.published_at;
