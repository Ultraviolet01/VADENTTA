#!/usr/bin/env python3
"""Write vendetta/sound/manifest.json listing the sound files present.
Run after adding or removing sounds:  python3 tools/sound_manifest.py"""
import json, pathlib
d = pathlib.Path(__file__).resolve().parent.parent / 'sound'
files = sorted(p.name for p in d.iterdir() if p.suffix.lower() in ('.mp3', '.ogg', '.wav'))
(d / 'manifest.json').write_text(json.dumps(files, indent=0) + '\n')
print(f'{len(files)} sound files listed in {d / "manifest.json"}')
