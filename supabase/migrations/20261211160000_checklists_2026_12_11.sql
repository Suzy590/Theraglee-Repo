-- The two checklists published on 2026-12-11.
-- Generated with: python3 tools/checklists_sql.py --since 2026-12-11
-- An upsert on slug, so re-applying it is harmless and keeps every member's ticks.
insert into public.checklists
  (slug, title, description, category, items, cadence, tags, min_level, published_at)
values
  ('when-you-feel-you-do-not-belong-here', 'When You Feel You Do Not Belong Here', 'Open this on the day a new job, a promotion or a room full of experts has you certain someone made a mistake letting you in. It helps you check that story against what is actually true.', 'Feeling Like a Fraud', '["Write the sentence your head is using — On paper it reads like a claim, and claims can be checked.", "List what you were actually hired to do — The job description is a better witness than the feeling.", "Name the skill you are not pretending about — There is always one, and finding it steadies the rest.", "Ask what a colleague would have to prove — You are holding yourself to a bar nobody else is held to.", "Keep a folder of things that went well — The good evidence vanishes unless you save it on purpose.", "Say one thing you do not know out loud — Admitting a gap is what experienced people actually do.", "Ask someone senior how their first year felt — Nearly everyone has a version of this they never mention.", "Do the next task rather than audit yourself — Competence is built doing the work, not reviewing the file."]'::jsonb, 'as needed', array['Self-Esteem', 'Thinking Traps', 'Self-Compassion']::text[], 1, '2026-12-11T16:00:00+00:00'::timestamptz),
  ('when-someone-apologizes-and-you-are-still-hurt', 'When Someone Apologizes and You Are Still Hurt', 'Open this when someone has said sorry and you are expected to be fine now, but you are not. It helps you take the apology in without pretending, say what would actually repair things, and give yourself time.', 'Receiving an Apology', '["Say thank you without saying it is fine — Those are two different sentences and only one is true.", "Ask for time before you answer properly — An apology does not come with a deadline attached.", "Check whether they named the actual harm — A sorry that skips what happened tends not to hold.", "Say what would make the difference now — Most people want to repair it and do not know how.", "Separate forgiving from carrying on as before — You can accept an apology and still want things changed.", "Notice if the apology asks you to comfort them — That is a second job, and it is not yours today.", "Watch what changes over the next month — What they do afterward is the part that counts.", "Tell one other person how it landed — Saying it outside the situation helps you find your own answer."]'::jsonb, 'as needed', array['Relationships', 'Emotion Regulation', 'Boundaries']::text[], 1, '2026-12-11T16:00:00+00:00'::timestamptz)
on conflict (slug) do update set
  title        = excluded.title,
  description  = excluded.description,
  category     = excluded.category,
  items        = excluded.items,
  cadence      = excluded.cadence,
  tags         = excluded.tags,
  min_level    = excluded.min_level,
  published_at = excluded.published_at;
