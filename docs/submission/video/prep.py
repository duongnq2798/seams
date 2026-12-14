"""Cut the live takes (CDP screencasts of the page only) into silent 1920x1080 scene clips for the Remotion edit.
Each segment: (take, start, end, speed, crop box). A 'hold' segment freezes the frame at start for end seconds."""
import json, os, subprocess, sys
S = os.path.dirname(os.path.abspath(__file__))
T = os.path.join(S, 'takes')
OUT = os.path.join(S, 'remotion', 'public', 'clips'); os.makedirs(OUT, exist_ok=True)
TMP = os.path.join(S, 'build'); os.makedirs(TMP, exist_ok=True)
FPS = 30
LEAD, TAIL = 0.5, 0.9
# Crop boxes in page pixels (x, y, w, h); y may be an ffmpeg expression of the segment's own time t, so the frame follows a scroll.
ADMIN = (330, 109, 1280, 720)     # admin page content, 1.5x, the page title kept clear of the LIVE badge
MAP = (340, 108, 1180, 664)       # the seam map and its pair panel, 1.63x
MAP_PAN = (340, "if(lt(t,13.1),108,if(lt(t,14.6),108+(t-13.1)/1.5*142,250))", 1180, 664)  # follows the scroll to the list and the Why path
PANEL = (330, 330, 980, 551)      # the Seams panel on SEAMA-1, 1.96x
PANEL_PAN = (330, "if(lt(t,0.5),330,if(lt(t,1.625),330-(t-0.5)/1.125*70,260))", 980, 551)  # follows the scroll to the Ask form
FORM = (330, 260, 980, 551)
ROVO = (1482, 56, 438, 960)       # the Rovo side panel
LIVE = {
    's03-demo': [('s03-demo', 0, 16, 1, ADMIN)],
    # The map sits still while the scene is named, so each later move lands on its words.
    's04-map': [('s04-map', 0, 'hold', 2.5, MAP), ('s04-map', 0, 25.5, 1, MAP_PAN)],
    's05-ask': [('s05-ask', 0.6, 7.0, 1.25, PANEL), ('s05-ask', 7.0, 19.0, 1.6, PANEL_PAN), ('s05-ask', 19.0, 21.0, 1, FORM),
                ('s05-ask', 21.0, 25.4, 4, FORM), ('s05-ask', 25.4, 30.4, 1, PANEL)],
    's06-rovo': [('s06-rovo', 0.3, 8.4, 3, ROVO), ('s06-rovo', 8.4, 18.9, 3, ROVO), ('s06-rovo', 18.9, 31.8, 6, ROVO),
                 ('s06-rovo', 31.8, 33.3, 1, ROVO), ('s06-rovo', 36.3, 38.0, 2, ROVO), ('s06-rovo', 38.0, 51.0, 8, ROVO),
                 ('s06-rovo', 51.0, 66.5, 1.5, ROVO)],
    's07-admin': [('s07-admin', 0, 14.1, 1, ADMIN)],
}
SIZE = {'s06-rovo': (474, 1040)}
def dur(p): return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p]).decode().strip())
def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode: sys.exit(r.stderr[-2000:])
meta = {}
only = sys.argv[1:]
for sid, segs in LIVE.items():
    if only and sid not in only: continue
    parts, marks, t = [], [], 0.0
    ow, oh = SIZE.get(sid, (1920, 1080))
    for i, (take, a, b, sp, (x, y, w, h)) in enumerate(segs):
        src = os.path.join(T, take + '.mp4')
        if b == 'hold':
            vf = f"trim={a}:{a + 1 / FPS},setpts=PTS-STARTPTS,crop={w}:{h}:{x}:'{y}',scale={ow}:{oh}:flags=lanczos,setsar=1,fps={FPS},tpad=stop_mode=clone:stop_duration={sp},trim=0:{sp}"
            length, speed = sp, 1
        else:
            vf = f"trim={a}:{b},setpts=(PTS-STARTPTS)/{sp},crop={w}:{h}:{x}:'{y}',scale={ow}:{oh}:flags=lanczos,setsar=1,fps={FPS}"
            length, speed = (b - a) / sp, sp
        out = os.path.join(TMP, f'{sid}-{i}.mp4')
        run(['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-i', src, '-vf', vf, '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', out])
        parts.append(out)
        marks.append({'from': round(t, 3), 'to': round(t + length, 3), 'speed': speed})
        t += length
    lst = os.path.join(TMP, f'{sid}-list.txt')
    open(lst, 'w').write(''.join(f"file '{p}'\n" for p in parts))
    raw = os.path.join(TMP, f'{sid}-raw.mp4')
    run(['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', raw])
    need = LEAD + dur(os.path.join(S, 'vo', sid + '.mp3')) + TAIL
    have = dur(raw); length = max(need, have); pad = max(0.0, need - have)
    final = os.path.join(OUT, f'{sid}.mp4')
    run(['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-i', raw, '-vf', f"tpad=stop_mode=clone:stop_duration={pad:.3f},trim=0:{length:.3f},setpts=PTS-STARTPTS",
         '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', '-r', str(FPS), final])
    meta[sid] = {'length': round(dur(final), 3), 'footage': round(have, 3), 'speeds': [m for m in marks if m['speed'] > 1]}
    print(sid, meta[sid]['length'], 'footage', round(have, 2), 'need', round(need, 2))
mp = os.path.join(S, 'remotion', 'public', 'clips.json')
old = json.load(open(mp)) if os.path.exists(mp) else {}
old.update(meta); json.dump(old, open(mp, 'w'), indent=1)
