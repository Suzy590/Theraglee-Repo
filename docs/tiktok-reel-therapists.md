# TikTok reel: "Pay nothing until a client finds you" (for therapists)

A 32-second vertical reel (9:16) aimed at licensed therapists and psychiatrists
who are tired of paying a directory every month for a listing that just sits
there. Filmed by one person on a phone, talking to camera, with big on-screen
captions. Every claim below is true of the site today except the one marked
**NEW IDEA**, which is a proposal for the owner to decide on.

## Facts the reel rests on (do not change these in the edit)

- Founding therapists pay **nothing until the first member who matches their
  practice appears on their dashboard**. Only then does billing begin, at
  **$20 a month, locked in** for as long as the membership stays active.
  Standard membership is $29 a month or $290 a year.
- A **match** is a real member who switched on Theraglee Match Mode and whose
  pseudonymous profile fits the therapist's listing. It is not a promise that
  the member books a session, so the reel never says "your first client" or
  "guaranteed booking". It says "first match".
- The therapist is **emailed before the first charge**, a week ahead.
- Cancel before the first match and you are never charged.
- Founding spots: the first 150 therapists whose memberships go live, or anyone
  who joins by December 31, 2026, whichever comes first. (Both numbers live on
  the admin screen; check them before filming.)
- License is verified against the state board before a listing goes live.
- Members come to you: Match Mode puts members who asked to be contacted on
  your dashboard, with a pseudonym, age range, topics and the first three
  digits of their zip. Never a name or an exact address.
- A protected Theraglee phone number forwards to your real one and counts
  every call.
- No per-session fee, ever (Headway announced $9.99 per session in Oct 2026).
- Member data is never sold, never used for ads, never used to train AI.

## The reel, shot by shot

Total length: about 32 seconds. Talk a little faster than feels natural.
Captions on every line (most people watch muted).

| Time | What's on screen | You say (voiceover or to camera) | On-screen text |
| --- | --- | --- | --- |
| 0:00–0:03 | Close on you, phone held up, deadpan. Hard cut in, no intro. | "Therapists. How much have you paid Psychology Today for a listing nobody clicked?" | **$30/mo. Every month. Zero clients.** |
| 0:03–0:07 | Quick cut. You, holding up a hand like "stop." | "What if a directory charged you nothing until a client actually found you?" | **$0 until your first match** |
| 0:07–0:12 | Screen recording of the Theraglee practice dashboard, Match Mode cards sliding in (the pseudonym cards: "Quiet Harbor 27 · 25–34 · anxiety and sleep · video · 303xx"). | "Theraglee flips it. Members tell us they want a therapist. Ones who fit your practice show up on your dashboard. You message them. They decide." | **They come to you** |
| 0:12–0:17 | Back to you. Hold up two fingers, then a 0. | "You pay nothing until the first one lands. Then twenty bucks a month. Locked in. Forever." | **Then $20/mo, locked in** |
| 0:17–0:21 | Phone screen: the "Billing starts <date>" email, blurred details. | "And we email you a week before the first charge. Cancel before that, you paid nothing. Zero surprise charges." | **Heads up a week before. Cancel = $0** |
| 0:21–0:26 | Fast cuts: a "License verified" badge, a phone ringing with a Theraglee number, a "No per-session fee" stamp. | "Every license is checked against the state board. You get a private phone number that forwards to yours. And no per-session fee. Ever. Looking at you, Headway." | **Verified · Private number · $0 per session** |
| 0:26–0:30 | **NEW IDEA.** A toggle on screen labeled "I'm full" flipping on, the listing graying out, the bill showing "$0 this month." | "And when your caseload is full? Flip 'I'm full.' Your listing pauses, and so does your bill. Nobody else does that." | **Full? Pause the listing. Pause the bill.** |
| 0:30–0:32 | You, pointing down. | "Founding spots are limited. Link in bio. Theraglee dot com slash for therapists." | **theraglee.com/for-therapists** |

## The NEW IDEA, in plain words

**"I'm full" mode: pause your listing and your bill in one tap.**

The biggest resentment therapists have about directories is paying while
they are turning clients away. Every competitor on the comparison page keeps
charging a full therapist. Theraglee could let a therapist flip one switch on
the practice dashboard:

- The listing hides from the directory and from Match Mode, so no new members
  are shown to them and they are shown to no new members.
- Stripe pauses the subscription (Stripe supports pausing a subscription, so
  no refund logic is needed). A founding therapist keeps the locked-in $20
  rate when they come back.
- Conversations already under way stay open, so a member who replied is not
  cut off.
- Flip it back and everything resumes the same day.

Why it sells: it is a sentence anyone can repeat ("you only pay when you're
taking clients"), it is honest, and it costs Theraglee nothing while the
therapist is not getting value anyway. It also fits the founding promise
exactly: you pay for a listing that is working, not for one that exists.

**This is not built yet.** If the owner wants it, it is a Stripe pause plus a
`paused` flag on the listing that `match_fits()` and the directory honor.
Until then, cut shot 7 from the reel (the video still runs 28 seconds and the
rest stays true), or re-shoot it as "Coming soon."

## Caption (paste under the video)

> You pay $0 until the first client who fits your practice shows up on your
> dashboard. Then $20/month, locked in for good. License-verified listings,
> a private phone number, no per-session fees, and members who asked to be
> contacted come to you. Founding spots are limited (first 150 or by Dec 31,
> 2026). 🔗 theraglee.com/for-therapists

## Hashtags

#therapistsoftiktok #privatepractice #therapistlife #psychologytoday
#privatepracticetips #therapistmarketing #lcsw #lmft #lpc #psychiatry
#mentalhealthprofessionals #theraglee

## Filming notes for one person and a phone

- Film vertical, 9:16, at 1080x1920 or higher. Hold the phone at eye level,
  face toward a window for light.
- Record each line as its own clip. Cut the pause off the front and back of
  every clip; that is what makes it feel fast.
- Captions: TikTok's auto-captions are fine for the spoken words. Add the bold
  on-screen text in the right column as a separate big text layer, white with
  a dark outline, centered in the upper third so the caption bar doesn't cover
  it.
- Screen recordings: record the practice dashboard on a phone in portrait with
  a test account, so the Match Mode cards show pseudonyms only. Never show a
  real member's card.
- Sound: a trending low-key beat under the voice, volume low. The talking is
  the point.
- Cover frame: shot 2, you with the "stop" hand, text "$0 until your first
  match."
- First three seconds decide everything. Do not open with "Hi, I'm..." or the
  logo.

## Three alternate openers to test

Post the same video three times over three weeks with a different first clip
and see which one gets the most sign-ups through the bio link:

1. "I paid a therapist directory $360 last year. It sent me one email."
2. "Headway now charges therapists $9.99 per session. Forever. Here's the
   opposite of that."
3. "POV: a directory that doesn't charge you until a client actually appears."
