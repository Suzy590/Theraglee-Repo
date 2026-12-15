# TikTok reel: "Pay nothing until a client finds you" (for therapists)

A vertical reel (9:16, about 28 seconds) aimed at licensed therapists and
psychiatrists who are tired of paying a directory every month for a listing
that just sits there. Nobody is on camera and nobody speaks: every message is
carried by the words on screen, over screen recordings of the practice
dashboard and simple motion graphics, with a music track underneath. Every
claim below is true of the site today.

## Facts the reel rests on (do not change these in the edit)

- Founding therapists pay **nothing until the first member who matches their
  practice appears on their dashboard**. Only then does billing begin, at
  **$20 a month, locked in** for as long as the membership stays active.
  Standard membership is $29 a month or $290 a year.
- A **match** is a real member who switched on Theraglee Match Mode and whose
  pseudonymous profile fits the therapist's listing. It is not a promise that
  the member books a session, so the reel never says "your first client" or
  "guaranteed booking". It says "first match".
- Cancel before the first match and you are never charged. Cancel any time
  after, from the Membership tab.
- Founding spots: the first 150 therapists whose memberships go live, or anyone
  who joins by December 31, 2026, whichever comes first. (Both numbers live on
  the admin screen; check them before filming.)
- Members come to you: Match Mode puts members who asked to be contacted on
  your dashboard, with a pseudonym, age range, topics and the first three
  digits of their zip. Never a name or an exact address.
- **I'm full**: one switch pauses Match Mode (no new members are shown) and
  marks the directory listing "Full · not accepting new clients". The listing
  stays up, conversations stay open, and the membership and its clinician
  library carry on. Flip it back and the marker comes off.

## The reel, frame by frame

Seven frames, each about 4 seconds. Every frame has a **headline** (large,
serif) and one or two **small lines** under it (smaller, sans) that finish
the thought, so the reel reads on its own with the sound off. What plays
behind the text is in *italics*: screen recordings or simple motion graphics,
never a face.

| Headline | Small lines under it | Behind the text |
| --- | --- | --- |
| **$30/mo. Every month. Zero clients.** | How much have you paid a directory for a listing nobody clicked? | *A receipt-style counter ticking up: $30, $60, $90 … $360.* |
| **$0 until your first match** | Theraglee charges you nothing until a member who fits your practice shows up on your dashboard. | *The counter snaps back to $0. This is the cover frame.* |
| **Pseudonymous profiles of people wanting therapy land in your inbox** | Members who asked to be contacted. Pseudonymous until they reply. You message them. They decide. | *Screen recording: Match Mode cards sliding onto the dashboard, "Quiet Harbor 27 · 25–34 · anxiety and sleep · video · 303xx", with a soft notification ding.* |
| **Then $20/mo, locked in** | Locked in price for founding members. | *The $0 becomes $20 with a small padlock.* |
| **Cancel anytime** | Right from your dashboard. No questions asked. | *Screen recording: the Membership tab and its Manage membership button.* |
| **Full? Pause new clients.** | Flip "I'm full." New matches pause and your listing says so. Flip it back when you have room. | *Screen recording: the switch flipping on, then the directory card showing "Full · not accepting new clients".* |
| **theraglee.com/for-therapists** | Founding spots: the first 150 therapists, or anyone who joins by Dec 31, 2026. Link in bio. | *End card: the address, a QR code to the page, the Theraglee mark.* |

Reading time is what sets the pace. A headline plus one small line is about
20 words, which takes a viewer 3 to 4 seconds. Hold frame 3 and frame 6 a
beat longer than the rest; they carry the most words.

## If you do want a voice, without recording one

The reel stands on its own, but TikTok can read the words aloud for free:

- In the TikTok editor, tap a text box, then **Text-to-speech**, and pick a
  voice ("Jessie" suits this tone). It reads exactly what the box says, so the
  headline and small lines become the voiceover with nothing recorded.
- CapCut (TikTok's free editor) does the same under **Text → Text to speech**,
  with more voices, and exports straight to TikTok.
- Either way, keep the on-screen text. Most viewers watch with the sound off,
  and the text is what they read.

## Without you on camera: what carries it

- **Screen recordings are the star.** Record the practice dashboard on a phone
  in portrait with a test account so the Match Mode cards show pseudonyms
  only, never a real member. Three clips: a card arriving, the Membership tab,
  the "I'm full" switch flipping. Slow each to about 80 percent speed.
- **Kinetic text.** Headline in the upper third, white with a dark outline;
  small lines just under it in a lighter weight. The key words (**$0**,
  **$20**, **Full?**) in Theraglee's lime green. Let each headline land on a
  beat of the music.
- **Music, not silence.** A calm, steady track from TikTok's commercial
  library (search "lo-fi" or "minimal piano"). A trending sound helps reach,
  but check it is cleared for business accounts.
- **Small sounds.** A soft notification ding when the match card lands, a
  click when the switch flips. They make screen recordings feel alive.
- **The receipt counter** in frames 1 and 2 gives the hook a visual: the money
  piling up, then snapping to $0.
- **A hand, not a face.** If you want something human, a hand holding a phone
  with the dashboard on it (your own hand, or stock) works without showing
  anyone.
- **End card with a QR code** to theraglee.com/for-therapists, so a therapist
  watching on a laptop can scan it.

## Building the video file

The reel is rendered from the repo, so a change to the words above can be
rebuilt in a few minutes. `tools/therapist-reel/reel.html` draws the seven
frames as a 1080x1920 page using the site's own stylesheet (so the mock
dashboard pieces look like the real thing); `render.mjs` photographs it
thirty times a second with Playwright and `sfx.py` synthesizes the small
sounds (the receipt ticking, the match ding, the switch click), so the file
carries no licensed audio. Music is added in TikTok from its own library.

```bash
python3 tools/therapist-reel/sfx.py reel-out/sfx.wav
node tools/therapist-reel/render.mjs reel-out
```

`reel-out/theraglee-therapist-reel.mp4` is the video (30 seconds, H.264,
AAC) and `reel-out/cover.png` the cover frame. The QR code on the end card
is `tools/therapist-reel/qr.png`, supplied by the owner; swap the image to
change it. The scene times live in both
`reel.html` (`SCENES`) and `sfx.py` (`S`); change them together. Nothing in
the page animates on its own: `window.seek(t)` lays out every element for
second `t`, which is what makes each frame deterministic.

## Caption (paste under the video)

> You pay $0 until the first client who fits your practice shows up on your
> dashboard. Then $20/month, locked in for good. Pseudonymous profiles of
> people who asked to be contacted land in your inbox. Cancel anytime. Full?
> Flip "I'm full" and new matches pause while your listing says so. Founding
> spots are limited (first 150 or by Dec 31, 2026). 🔗 theraglee.com/for-therapists

## Hashtags

#therapistsoftiktok #privatepractice #therapistlife #psychologytoday
#privatepracticetips #therapistmarketing #lcsw #lmft #lpc #psychiatry
#mentalhealthprofessionals #theraglee

## Editing notes

- 1080x1920 or higher. About 4 seconds a frame; the whole reel under 30
  seconds.
- Cover frame: frame 2, "$0 until your first match."
- The first three seconds decide everything. No logo first, no intro.
- Keep all text inside the middle 80 percent of the screen so TikTok's own
  buttons and caption never cover it.
- Put the headline and the small lines on separate text layers so each can
  land a beat apart.

## Three alternate openers to test

Post the same video three times over three weeks with a different first frame
and see which one gets the most sign-ups through the bio link:

1. "I paid a therapist directory $360 last year. It sent me one email."
2. "Headway now charges therapists $9.99 per session. Forever. Here's the
   opposite of that."
3. "POV: a directory that doesn't charge you until a client actually appears."
