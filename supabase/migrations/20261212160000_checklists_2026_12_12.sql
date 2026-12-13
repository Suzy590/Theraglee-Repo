-- The two checklists published on 2026-12-12.
-- Generated with: python3 tools/checklists_sql.py --since 2026-12-12
-- An upsert on slug, so re-applying it is harmless and keeps every member's ticks.
insert into public.checklists
  (slug, title, description, category, items, cadence, tags, min_level, published_at)
values
  ('after-you-lose-your-temper-at-home', 'After You Lose Your Temper at Home', 'Open this in the quiet after you have shouted at someone you live with, when you feel awful and are not sure how to put it right. It helps you repair it properly without either excusing it or flogging yourself.', 'Losing Your Temper', '["Say sorry for the shouting, not for the rule — Children and partners need both halves of that sentence.", "Name what you did in one plain sentence — Vague regret is harder to accept than a clear admission.", "Let them tell you how it felt — Being heard is most of what repair actually is.", "Hold the explanation for later — Reasons land well tomorrow and sound like excuses today.", "Say what you will try instead next time — One specific change is worth more than a promise.", "Work out what you were short of — Usually sleep, food or time, and all three are fixable.", "Put it down by bedtime — Carrying it into the night turns one hour into a mood.", "Tell another adult what happened — Said out loud to someone kind, it stops growing."]'::jsonb, 'as needed', array['Anger', 'Self-Compassion', 'Family']::text[], 1, '2026-12-12T16:00:00+00:00'::timestamptz),
  ('when-you-said-yes-and-now-want-out', 'When You Said Yes and Now Want Out', 'Open this when you agreed to something, the day is getting closer and you are dreading it. It helps you decide whether to go or pull out, and gives you words for backing out that leave the friendship intact.', 'Backing Out', '["Ask whether you dread it or just resist it — Resistance usually passes by the day itself.", "Work out what it costs you to go — An honest price is what makes the choice decidable.", "Decide today rather than the night before — Late notice is the part people actually mind.", "Say you cannot make it, with no case built — One line is more believable than a paragraph.", "Offer the thing you can do instead — A smaller yes keeps the friendship where it was.", "Skip the apology marathon — Sorry once is respectful; four times asks them to reassure you.", "Leave the freed-up time unfilled — The space was the whole point of backing out.", "Notice how you feel an hour afterward — That is useful information for the next invitation."]'::jsonb, 'as needed', array['Boundaries', 'Assertiveness', 'Self-Compassion']::text[], 1, '2026-12-12T16:00:00+00:00'::timestamptz)
on conflict (slug) do update set
  title        = excluded.title,
  description  = excluded.description,
  category     = excluded.category,
  items        = excluded.items,
  cadence      = excluded.cadence,
  tags         = excluded.tags,
  min_level    = excluded.min_level,
  published_at = excluded.published_at;
