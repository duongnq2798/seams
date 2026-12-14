"""Contact sheets of a render: one frame every STEP seconds, 4 across, timestamped, for a frame-by-frame look."""
import io, subprocess, sys
from PIL import Image, ImageDraw
src, out, STEP = sys.argv[1], sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 1.5
p = subprocess.run(['ffmpeg', '-v', 'quiet', '-i', src, '-vf', f'fps=1/{STEP},scale=480:270', '-f', 'image2pipe', '-vcodec', 'png', '-'], capture_output=True).stdout
ims, i = [], 0
while True:
    j = p.find(b'\x89PNG', i + 1)
    ims.append(Image.open(io.BytesIO(p[i:j if j > 0 else None])).convert('RGB'))
    if j < 0: break
    i = j
PER = 24
for page in range(0, len(ims), PER):
    chunk = ims[page:page + PER]
    sheet = Image.new('RGB', (4 * 484, ((len(chunk) + 3) // 4) * 290), 'black')
    for k, im in enumerate(chunk):
        x, y = (k % 4) * 484, (k // 4) * 290
        sheet.paste(im, (x, y + 18))
        ImageDraw.Draw(sheet).text((x + 4, y + 2), f'{(page + k) * STEP:.1f}s', fill='yellow')
    sheet.save(f'{out}-{page // PER + 1}.png')
print(len(ims), 'frames', (len(ims) + PER - 1) // PER, 'sheets')
