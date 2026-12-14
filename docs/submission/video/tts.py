"""Narration per scene with ElevenLabs, with character timestamps for captions. The key comes from ELEVENLABS_API_KEY."""
import base64, json, os, pathlib, sys, urllib.request
S = pathlib.Path(__file__).parent
KEY = os.environ['ELEVENLABS_API_KEY']
VOICE = 'XrExE9yKIg1WjnnlVkGX'  # Matilda, as in Earshot's video
only = sys.argv[1:]
(S / 'vo').mkdir(exist_ok=True)
for s in json.loads((S / 'narration.json').read_text(encoding='utf-8')):
    if only and s['id'] not in only:
        continue
    body = json.dumps({'text': s['text'], 'model_id': 'eleven_multilingual_v2',
                       'voice_settings': {'stability': 0.5, 'similarity_boost': 0.78, 'style': 0.15, 'use_speaker_boost': True}}).encode()
    req = urllib.request.Request(f'https://api.elevenlabs.io/v1/text-to-speech/{VOICE}/with-timestamps?output_format=mp3_44100_192',
                                 data=body, headers={'xi-api-key': KEY, 'Content-Type': 'application/json'})
    d = json.load(urllib.request.urlopen(req, timeout=120))
    (S / 'vo' / f"{s['id']}.mp3").write_bytes(base64.b64decode(d['audio_base64']))
    (S / 'vo' / f"{s['id']}.json").write_text(json.dumps(d['alignment']), encoding='utf-8')
    print(s['id'], 'ok')
