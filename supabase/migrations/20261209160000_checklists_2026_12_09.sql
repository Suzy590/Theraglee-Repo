-- The two checklists published on 2026-12-09.
-- Generated with: python3 tools/checklists_sql.py getting-your-taxes-filed when-the-car-will-not-start
-- An upsert on slug, so re-applying it is harmless and keeps every member's ticks.
insert into public.checklists
  (slug, title, description, category, items, cadence, tags, min_level, published_at)
values
  ('getting-your-taxes-filed', 'Getting Your Taxes Filed', 'Open this when tax season is here and the envelope of forms has been sitting unopened for weeks. It breaks filing into gathering, filling and sending, and says what to do if you cannot pay what you owe.', 'Taxes', '["Write down the filing deadline first — Knowing the real date takes most of the panic out of it.", "Gather your W-2s and 1099s in one folder — Filing stalls on missing paper far more than on the math.", "Check whether you qualify to file for free — Free filing options exist and are easy to miss.", "Do the hardest form while you are fresh — The rest usually takes twenty minutes once that one is done.", "Book one hour at a table, not the couch — Admin that needs focus needs a slot and a flat surface.", "File an extension if you will not make the date — An extension is easy to get and far better than silence.", "Ask about a payment plan if you owe — Owing money and ignoring the letter are very different problems.", "Tell someone once you have hit send — Saying it out loud is how the dread actually lifts."]'::jsonb, 'as needed', array['Money', 'Stress', 'Worry']::text[], 1, '2026-12-09T16:00:00+00:00'::timestamptz),
  ('when-the-car-will-not-start', 'When the Car Will Not Start', 'Open this the morning the engine will not turn over, or on the shoulder of the road, when a dead car has just taken over your whole day. It covers getting safe, getting help, and keeping the cost from spiraling.', 'Car Trouble', '["Get the car off the road before anything else — Being somewhere safe comes before every other decision.", "Put the hazard lights on and stay buckled in — Being seen matters more than being out of the car.", "Breathe out slowly for a count of six — A long exhale settles you enough to think clearly.", "Stop turning the key after a few tries — Repeated attempts drain the battery you may still need.", "Call roadside help before calling a tow — Plenty of problems get fixed at the curb for far less.", "Text the people expecting you a new time — Being late on purpose is easier than being late and silent.", "Ask the shop for a price before the work — A quote you agreed to is the difference between a bill and a shock.", "Work out how you will get around tomorrow — One sorted trip stops the whole week unraveling."]'::jsonb, 'as needed', array['Stress', 'Grounding', 'Money']::text[], 1, '2026-12-09T16:00:00+00:00'::timestamptz)
on conflict (slug) do update set
  title        = excluded.title,
  description  = excluded.description,
  category     = excluded.category,
  items        = excluded.items,
  cadence      = excluded.cadence,
  tags         = excluded.tags,
  min_level    = excluded.min_level,
  published_at = excluded.published_at;
