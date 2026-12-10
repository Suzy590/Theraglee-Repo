-- Takes down 'Filing an Insurance Claim' at the owner's request: life admin with no
-- wellbeing angle, so off brand for Theraglee. No member had ticked or saved it.
-- Replaced by 'When You Keep Replaying a Conversation' so 2026-12-10 still has two.
-- Generated with: python3 tools/checklists_sql.py when-you-keep-replaying-a-conversation

delete from public.checklists where slug = 'filing-an-insurance-claim';

insert into public.checklists
  (slug, title, description, category, items, cadence, tags, min_level, published_at)
values
  ('when-you-keep-replaying-a-conversation', 'When You Keep Replaying a Conversation', 'Open this when a conversation from yesterday, or from years ago, keeps starting over in your head. It helps you take the heat out of the replay, test what was actually said, and give your attention back to today.', 'Replaying', '["Say to yourself that you are replaying again — Catching the loop is what gives you a choice about it.", "Count how many times you have run it — The number usually shows it stopped being useful a while ago.", "Write the words that were actually said — Memory edits a conversation toward whatever you fear most.", "Ask what the other person has done since — How they have been with you since is better evidence than the replay.", "Pick the one thing you would change — A single lesson is all a replay can honestly give you.", "Decide whether anything still needs saying — If it does, write it; if not, the loop has no job left.", "Give the replay ten minutes tomorrow instead — A time set aside takes the urgency out of right now.", "Move your body or change the room — The loop is a habit of stillness as much as of thinking."]'::jsonb, 'as needed', array['Thinking Traps', 'Self-Compassion', 'Worry']::text[], 1, '2026-12-10T16:00:00+00:00'::timestamptz)
on conflict (slug) do update set
  title        = excluded.title,
  description  = excluded.description,
  category     = excluded.category,
  items        = excluded.items,
  cadence      = excluded.cadence,
  tags         = excluded.tags,
  min_level    = excluded.min_level,
  published_at = excluded.published_at;
