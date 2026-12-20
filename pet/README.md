# Pip 🐾 — the downloadable desktop pet

A small companion that lives at the bottom of your screen, wanders about, dozes
off, and watches your cursor while you work. Pip is what members download
from [/pet](https://theraglee.com/pet); every member account is free and has it.

There are two builds of the same pet, and they behave identically:

| | Source | Runs on | Download size |
|---|---|---|---|
| **Mac** | [`mac/`](mac) — Swift + AppKit, one file | macOS 12+ | 563 KB |
| **Windows** | [`windows/`](windows) — C# + SkiaSharp + Win32 | Windows 10/11, 64-bit | 8.9 MB |

The Mac build came first. The Windows build is a port of it, not a
reimagining: the drawing code, the palettes, the behavior odds and the state
machine were transcribed from `mac/pet.swift` so the two look and act the same.
[`mac/README.md`](mac/README.md) is the guide to what Pip actually does, and it
describes both.

## Shipping a new version

The files members download live in `site/downloads/`, and Vercel publishes them
with the rest of the site.

**Mac.** On a Mac with the Xcode command line tools:

```
cd pet/mac && ./build.sh
cp Pip.app.zip ../../site/downloads/Pip-mac.zip
```

`build.sh` compiles for Apple Silicon *and* Intel and welds the two into one
universal binary, so a single `Pip.app` runs on every Mac from the last decade.
It prints `lipo -info` so you can see both slices went in, and it ends by
running the check below on the zip it made.

Always ship what `build.sh` produces. Compiling `pet.swift` by hand and zipping
`Pip.app` with another tool is how a download ends up greeting members with
**"The application "Pip" can't be opened"** (see below). After copying the zip
into `site/downloads/`, check it:

```
node tests/pet-mac-zip/check.mjs
```

**Windows.** From anywhere with the .NET 8 SDK — including a Mac or Linux
machine, no Windows needed:

```
cd pet/windows/Pip
dotnet publish -c Release -r win-x64 --self-contained true \
  -p:PublishSingleFile=true \
  -p:IncludeNativeLibrariesForSelfExtract=true -p:DebugType=none -o out
rm -f ../../../site/downloads/Pip-windows.zip
zip -9 -j ../../../site/downloads/Pip-windows.zip out/Pip.exe
```

That produces one self-contained `Pip.exe` — nobody needs to install .NET.
`-j` keeps `Pip.exe` at the top of the zip rather than inside an `out/` folder.

The single-file bundle is deliberately **not** compressed
(`EnableCompressionInSingleFile` is left off). A compressed bundle is an
executable that unpacks itself in memory, which is exactly what antivirus and
browser download checks treat as a warning sign. The zip compresses the file
anyway, so the download is the same ~9 MB either way; only the unzipped
`Pip.exe` is larger (21 MB instead of 14 MB).

Without a Mac or Windows machine to hand, `dotnet-install.sh` from
<https://dot.net/v1/dotnet-install.sh> puts the SDK anywhere on Linux and the
publish above works as written.

Then update the sizes quoted on `site/pet.html`, which are shown to members
before they click.

## "The application "Pip" can't be opened"

Finder shows this one line, with no reason, when the bundle itself is fine but
the program inside it cannot be started. `node tests/pet-mac-zip/check.mjs`
tells the causes apart, and `build.sh` avoids all three:

- **The program is not marked executable.** `Pip.app/Contents/MacOS/Pip` has
  to carry the Unix execute bit, and a zip only keeps it when it was made by a
  tool that records Unix permissions (`ditto`, as in `build.sh`, or `zip -r`).
  A zip made by Finder's *Compress*, a browser, or a Windows or Python zipper
  drops it, and the app silently refuses to open on every Mac.
- **The program was built for a newer macOS than the bundle promises.**
  `swiftc` run without a `-target` compiles for the macOS of the Mac it runs
  on, so a build on macOS 26 only opens on macOS 26, even though `Info.plist`
  says 12. `build.sh` passes `-target arm64-apple-macos12` and
  `-target x86_64-apple-macos12`.
- **There is no Intel slice.** An Apple Silicon-only binary will not open on
  an Intel Mac. `build.sh` builds both and welds them with `lipo`.

The fix for all three is the same: on a Mac, run `pet/mac/build.sh`, copy
`Pip.app.zip` to `site/downloads/Pip-mac.zip`, run the check, and commit.

## Neither build is signed

Both are ad-hoc signed, so the first launch is met with a warning: Gatekeeper on
macOS ("cannot check it for malicious software"), SmartScreen on Windows
("Windows protected your PC"). Nothing is wrong with the app — the warning is
what an operating system says about a small program it has not seen before.
`site/pet.html` walks members through it in three steps on each platform.

Making the warnings go away entirely means paying for certificates: an Apple
Developer account (~$99/year) to notarize the Mac build, and a code-signing
certificate for the Windows one. Worth doing if downloads stall on that step.

## When the browser blocks the download

Chrome sometimes stops the zip itself with **"Suspicious download blocked"**,
before the operating system ever sees it. That verdict comes from Google Safe
Browsing, which looks at the file inside the zip and at how often that exact
file has been downloaded anywhere. An unsigned app that few people have
fetched yet reads as "uncommon", and every rebuild is a brand-new file that
starts from zero again. The member can still get it: the download bubble's menu
offers **Download suspicious file**, and `site/pet.html` says so under the
download buttons.

What the repo does to keep the warning rare:

- `site/vercel.json` serves `/downloads/` as `application/zip` with
  `Content-Disposition: attachment`, so no browser sniffs or rewrites it.
- `Pip.csproj` fills in the file details Windows shows under Properties →
  Details (product, company, description, version). A blank version block is
  one of SmartScreen's heuristics.
- The Windows bundle is not self-compressed (above).
- The download URLs never change, so what reputation they earn is kept.
- Rebuild only when the pet actually changed, since each new file starts over.

The only thing that makes the warning go away for good is the code signing
above: a notarized Mac app and an Authenticode-signed `Pip.exe` are what both
Safe Browsing and SmartScreen treat as known-good from the first download. If
the block keeps happening with a signed build, the next step is to register
`theraglee.com` in Google Search Console and request a review under
**Security issues**.

## Checking a change without a Mac or a PC

`windows/RenderCheck` builds the pet's drawing and behavior for the machine
you're on, so both can be exercised without the real thing:

```
cd pet/windows/RenderCheck
dotnet run -- ./out          # contact sheets, share card, GIF, icon
dotnet run -- --sim 45       # 45 minutes of simulated desktop time
```

The contact sheets show every pose side by side, which is the quickest way to
see whether a drawing change did what you meant. `--sim` runs the behavior
engine headlessly and fails if the pet wanders off screen, sinks through the
floor, produces an unusable frame, piles up particles, or forgets a saved
choice.
