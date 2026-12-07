"""Generate Petal Crash sound effects locally. Requires ffmpeg."""

import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener


ROOT = Path(__file__).resolve().parents[1]
ENDPOINT = "https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128"
SOUNDS = {
    "won": (
        "round-won.mp3", 2,
        "A joyful, bright 2-second victory jingle for an enchanted water lily game. A tiny water flick "
        "on the first beat, then four quick, distinct ascending high crystal-bell notes in a playful major-key "
        "fanfare. The last note lands with a clear, happy major chord and a short shower of glassy sparkles. "
        "Crisp ringing attacks, sweet tone, clean finish. No voice, ambient bed, bass hit or backing track.",
    ),
    "lost": (
        "round-lost.mp3", 1.5,
        "Short magical game loss sound. Two descending muted bell notes followed by a soft low "
        "water drop. A brief sense of disappointment, like a water lily losing its glow. Gentle "
        "but clearly recognizable as defeat. 1.5 seconds. No voice, no background music.",
    ),
    "loss-ink": (
        "loss-ink.mp3", 1.7,
        "Polished fantasy game defeat sound. A short muted dark magical pulse, followed by a silky "
        "ink-spreading sound across flower petals. Then a soft reverse airy whoosh with fine magical "
        "particles as the flower dissolves, ending with a subtle low descending tonal fade. "
        "Elegant, clearly negative, and gentle. "
        "No water splash, no metallic ding, no bell, no buzzer, no voice, no melody, no long reverb.",
    ),
    "loss-wind": (
        "loss-wind.mp3", 3.35,
        "A single soft natural wind gust passing over a quiet enchanted pond, for a water lily game loss. "
        "Begins almost still, swells once with a delicate rustle of leaves and light petals peeling away, then "
        "falls to silence in the final half second. Slightly wistful, silky wide airy texture. No storm, "
        "no heavy whoosh, no splash, no music, no voice, no ambient bed. 3.35 seconds.",
    ),
    "loss-sink": (
        "loss-sink.mp3", 3.6,
        "Quiet close-up game Foley: a small water lily slowly spirals under a calm pond. Subtle descending "
        "watery swirl and a few soft irregular bubbles, then a tiny rounded low plop and a clean "
        "muffled underwater decay. Clearly a gentle loss cue. No huge splash, wind, music, harsh sounds or voice. 3.6 seconds.",
    ),
}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def read_api_key():
    env_file = ROOT / ".env"
    if env_file.is_file():
        entry = re.search(
            r"^[ \t]*(?:export[ \t]+)?ELEVENLABS_API_KEY[ \t]*=[ \t]*([^\r\n]*)",
            env_file.read_text(), re.MULTILINE,
        )
        if entry:
            value = entry.group(1).split("#", 1)[0].strip().strip("\"'").strip()
            if value and not any(char.isspace() for char in value):
                return value
    raise SystemExit(f"Set ELEVENLABS_API_KEY in {env_file}.")


def generate(result, duration, prompt, key, target, ffmpeg):
    request = Request(ENDPOINT, data=json.dumps({
        "text": prompt,
        "duration_seconds": duration,
        "model_id": "eleven_text_to_sound_v3",
        "loop": False,
    }).encode(), headers={"xi-api-key": key, "Content-Type": "application/json"}, method="POST")
    # Keep API errors and credentials out of subprocess arguments and error output.
    with tempfile.TemporaryDirectory(dir=target.parent) as tmp:
        raw = Path(tmp) / "raw.mp3"
        normalized = Path(tmp) / target.name
        try:
            with build_opener(NoRedirect()).open(request, timeout=90) as response:
                if response.headers.get_content_type() not in {"audio/mpeg", "application/octet-stream"}:
                    raise SystemExit(f"ElevenLabs did not return MP3 audio for {result}.")
                with raw.open("wb") as audio:
                    shutil.copyfileobj(response, audio)
        except HTTPError as error:
            reasons = {
                "invalid_api_key": "invalid API key",
                "missing_permissions": "missing Sound Effects permission",
                "quota_exceeded": "credit quota exceeded",
                "detected_unusual_activity": "account temporarily restricted",
            }
            reason = ""
            try:
                detail = json.loads(error.read(8192)).get("detail")
                if isinstance(detail, dict):
                    reason = reasons.get(detail.get("status") or detail.get("code"), "")
            except (ValueError, AttributeError):
                pass
            hint = f" ({reason})" if reason else ""
            raise SystemExit(f"ElevenLabs returned HTTP {error.code} for {result}{hint}.") from None
        except (URLError, OSError):
            raise SystemExit(f"Could not download the ElevenLabs sound for {result}.") from None

        process = subprocess.run([
            ffmpeg, "-nostdin", "-v", "error", "-i", str(raw), "-vn",
            "-af", "loudnorm=I=-20:TP=-2:LRA=7", "-ar", "44100",
            "-c:a", "libmp3lame", "-b:a", "128k", str(normalized),
        ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if process.returncode or not normalized.is_file() or not normalized.stat().st_size:
            raise SystemExit(f"Could not normalize the {result} sound with ffmpeg.")
        normalized.replace(target)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--regenerate", nargs="*", choices=tuple(SOUNDS), metavar="EFFECT",
        help="Replace the named effects. With no effect names, replace all effects.",
    )
    args = parser.parse_args()
    replace = SOUNDS if args.regenerate == [] else (args.regenerate or ())
    key = read_api_key()
    local_ffmpeg = ROOT / ".venv" / "bin" / "ffmpeg"
    ffmpeg = str(local_ffmpeg) if local_ffmpeg.is_file() else shutil.which("ffmpeg")
    if not ffmpeg:
        raise SystemExit("Install ffmpeg to normalize the audio before generating effects.")

    assets = ROOT / "assets"
    paths = {}
    with tempfile.TemporaryDirectory(dir=assets) as tmp:
        staging = Path(tmp)
        for result, (filename, duration, prompt) in SOUNDS.items():
            source = assets / filename
            if result in replace or not source.is_file() or not source.stat().st_size:
                source = staging / filename
                generate(result, duration, prompt, key, source, ffmpeg)
            revision = sha256(source.read_bytes()).hexdigest()[:12]
            paths[result] = f"./assets/{filename}?v={revision}"

        manifest = staging / "round-sounds.js"
        manifest.write_text(f"window.petalRoundSounds = {json.dumps(paths)};\n")
        for filename, _, _ in SOUNDS.values():
            replacement = staging / filename
            if replacement.is_file():
                replacement.replace(assets / filename)
        manifest.replace(assets / "round-sounds.js")
    print("Petal Crash audio is ready.")


if __name__ == "__main__":
    main()
