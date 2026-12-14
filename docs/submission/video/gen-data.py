"""Build remotion/src/data.json: scene lengths, sped-up spans and caption chunks from the ElevenLabs alignment."""
import json, os, subprocess
S = os.path.dirname(os.path.abspath(__file__))
P = os.path.join(S, 'remotion', 'public')
LEAD, TAIL = 0.5, 0.9
def dur(p): return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p]).decode().strip())
clips = json.load(open(os.path.join(P, 'clips.json')))
LABEL = {'s03-demo': 'Admin page: the demo', 's04-map': 'Seam map', 's05-ask': 'Seams panel on a work item',
         's06-rovo': 'Rovo agent: Seams', 's07-admin': 'Admin page'}
def words(al):
    out, cur, st = [], '', None
    for ch, a, b in zip(al['characters'], al['character_start_times_seconds'], al['character_end_times_seconds']):
        if ch.isspace():
            if cur: out.append((cur, st, prev_end)); cur = ''
            continue
        if not cur: st = a
        cur += ch; prev_end = b
    if cur: out.append((cur, st, prev_end))
    return out
def chunks(ws, maxc=46):
    res, line = [], []
    for w in ws:
        trial = ' '.join(x[0] for x in line + [w])
        if line and (len(trial) > maxc or line[-1][0][-1] in '.?!:'):
            res.append(line); line = [w]
        else:
            line.append(w)
    if line: res.append(line)
    return [{'text': ' '.join(x[0] for x in l), 'start': round(l[0][1] + LEAD, 3), 'end': round(l[-1][2] + LEAD, 3)} for l in res]
scenes = []
for s in json.load(open(os.path.join(P, 'narration.json'), encoding='utf-8')):
    sid = s['id']; vo = dur(os.path.join(P, 'vo', sid + '.mp3'))
    al = json.load(open(os.path.join(P, 'vo', sid + '.json'), encoding='utf-8'))
    live = sid in clips
    length = clips[sid]['length'] if live else LEAD + vo + (3.2 if sid == 's08-close' else TAIL)  # the close card holds the name and link
    scenes.append({'id': sid, 'kind': 'live' if live else 'card', 'seconds': round(length, 3), 'vo': round(vo, 3),
                   'label': LABEL.get(sid, ''), 'speeds': clips[sid]['speeds'] if live else [], 'captions': chunks(words(al))})
json.dump({'lead': LEAD, 'scenes': scenes}, open(os.path.join(S, 'remotion', 'src', 'data.json'), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
print(round(sum(x['seconds'] for x in scenes), 2), [(x['id'], x['seconds']) for x in scenes])
