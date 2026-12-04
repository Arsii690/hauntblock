# Hauntblock Demo Video Pipeline

This folder contains the complete video production pipeline for creating Hauntblock demo videos.

## Setup

1. Install FFmpeg: `brew install ffmpeg`
2. Install Playwright: `npm --prefix video install`
3. Install Chromium: `npx --prefix video playwright install chromium`

## Scripts

### record.mjs
Records automated browser sessions of the Hauntblock app with a visible cursor.

Usage: `node video/record.mjs <scene> [url]`

Available scenes:
- `home` - Shows the home screen for 4 seconds
- `build` - Opens Build anywhere, places blocks, switches types with keys 2 and 5
- `photo` - Stub for phase 2
- `filter` - Stub for phase 2

Output: `video/out/<scene>.mp4` at 30 fps

### cards.mjs
Renders title and end cards from a JSON list.

Usage: `node video/cards.mjs`

Output: `video/out/title.mp4` and `video/out/end.mp4`, each 3 seconds

### edit.sh
Assembles clips with crossfades and audio.

Reads: `video/edit-list.txt` (one clip path and duration per line)
Reads: `video/captions.srt` (not yet implemented)
Reads: `video/out/voice.wav` (narration track)
Output: `video/out/draft.mp4`

Note: Caption burning not implemented yet due to FFmpeg filter syntax complexity.

### master.sh
Applies audio normalization, checks duration limit, generates contact sheet.

Input: `video/out/draft.mp4`
Output: `video/out/hauntblock-demo.mp4`
Checks: Duration under 179.4 seconds (2:59.4)
Generates: `video/out/contact-sheet.png`

## Folder structure

- `video/raw/` - Raw recordings from Playwright (WebM)
- `video/out/` - Final MP4 outputs
- `.gitignore` excludes both folders plus audio and video files

## Pipeline test results

All commands completed successfully:

1. FFmpeg 9.1 installed
2. Playwright 1.65.2 with Chromium installed
3. Generated 2 test clips and 10s test tone
4. Assembled draft with crossfade and audio
5. Applied audio normalization
6. Generated contact sheet
7. Final duration: 9.6 seconds
8. Recorded home scene (4.6s)
9. Recorded build scene (16.1s)

## Known limitations

- Caption burning requires complex FFmpeg filter syntax that conflicts with the agent's permission rules. Manual implementation or script-based approach needed.
- edit.sh currently supports 1-2 clips. Add multi-clip xfade chains for longer videos.
- True peak measurement skipped in master.sh (requires complex astats filter chain).
