-- The two checklists published on 2026-12-13.
-- Generated with: python3 tools/checklists_sql.py --since 2026-12-13
-- An upsert on slug, so re-applying it is harmless and keeps every member's ticks.
insert into public.checklists
  (slug, title, description, category, items, cadence, tags, min_level, published_at)
values
  ('when-someone-has-not-replied', 'When Someone Has Not Replied', 'Open this when a message you sent has been read and not answered, and your head has started filling the silence in. It helps you check the story you are telling, decide whether to follow up, and get on with your day.', 'Being Left on Read', '["Write down the story you have built — On paper it reads as a guess rather than a fact.", "List three dull reasons for the silence — Busy, forgot and bad timing cover most of them.", "Reread what you actually sent — It is usually far less loaded than memory says.", "Set the hour you will follow up — A decision ends the checking without ending the matter.", "Put the phone out of reach until then — Checking is what keeps the loop fed.", "Send a short warm nudge, not a test — A friendly line gets answered; a loaded one gets avoided.", "Ask directly if it matters a lot — A plain question beats a week of reading tea leaves.", "Do one thing that needs both hands — Attention is easier to move than to switch off."]'::jsonb, 'as needed', array['Worry', 'Thinking Traps', 'Relationships']::text[], 1, '2026-12-13T16:00:00+00:00'::timestamptz),
  ('when-you-have-to-be-in-a-room-with-them', 'When You Have to Be in a Room With Them', 'Open this before a wedding, a funeral or a school pickup where someone you have fallen out with will be there too. It helps you plan the hours without a scene and without pretending that everything is fine.', 'Awkward Encounters', '["Decide your one goal for the day — Getting through it is a complete and respectable aim.", "Plan the greeting you will give — Three words decided beforehand beats freezing on the spot.", "Pick who you will stand near — A friendly anchor in the room does most of the work.", "Agree a signal with someone you trust — A way out you need not explain is worth having.", "Keep your hands busy with a drink — Something to hold takes the edge off standing there.", "Decide what you will not discuss today — A line drawn beforehand is one you can actually hold.", "Give yourself permission to leave early — An exit time removes most of the dread.", "Plan something kind for afterward — The hour after is as worth planning as the event."]'::jsonb, 'as needed', array['Social Anxiety', 'Boundaries', 'Emotion Regulation']::text[], 1, '2026-12-13T16:00:00+00:00'::timestamptz)
on conflict (slug) do update set
  title        = excluded.title,
  description  = excluded.description,
  category     = excluded.category,
  items        = excluded.items,
  cadence      = excluded.cadence,
  tags         = excluded.tags,
  min_level    = excluded.min_level,
  published_at = excluded.published_at;
