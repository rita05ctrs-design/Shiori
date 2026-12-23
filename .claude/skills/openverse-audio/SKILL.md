---
name: openverse-audio
description: Find and download free, openly licensed sound effects and music from Openverse. Use when a video or app needs a real recorded sound (whoosh, click, impact, ambience, foley) or royalty-free music.
---

# Openverse audio

Run `openverse.py` from this skill's folder with Python 3.

1. Search in English: `python3 openverse.py search "whoosh" --max-seconds 5`. The default licence is CC0 (no credit needed).
2. Download: `python3 openverse.py get ID some/folder`. A credit line is added to `CREDITS.md` in that folder.
3. Check the sound before using it: `earshot --help` lists the listening commands. Never claim to have heard a file.
4. For a video, use the folder as a sound library for the `real-sfx` skill.

If you widen `--license` (`by`, `by-sa`), the credit must appear where the work is published. Never use `nc` licences
in an advert.

The network must allow `api.openverse.org` and the host that serves each file (mostly `cdn.freesound.org`).
