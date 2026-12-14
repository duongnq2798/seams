from PIL import Image, ImageDraw, ImageFont
import os, sys
import pathlib
R=str(pathlib.Path(__file__).resolve().parents[3]); A=R+'/docs/marketplace/assets/'; O=R+'/docs/submission/devpost-images/'
os.makedirs(O, exist_ok=True)
W,H=1500,1000
B=ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf',52); T=ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf',30)
INK=(23,43,77); SUB=(68,84,111); BG=(247,248,249)
def card(src, title, sub, out):
    im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im)
    d.text((70,50),title,font=B,fill=INK); d.text((72,122),sub,font=T,fill=SUB)
    s=Image.open(A+src).convert('RGB'); box=(W-120,H-230)
    s.thumbnail(box, Image.LANCZOS)
    x=(W-s.width)//2; y=190+(H-230-s.height)//2
    d.rounded_rectangle((x-2,y-2,x+s.width+1,y+s.height+1),8,outline=(220,223,228),width=2)
    im.paste(s,(x,y)); im.save(O+out,optimize=True)
card('highlight-1-map.png','The seam map','Your team in the middle, the teams you share work with around it, who waits on whom.','2-map.png')
card('highlight-2-panel.png','Ask in one click','On the work item: its seams, who to ask and why, and a comment posted as you.','3-ask.png')
card('highlight-3-rovo.png','Rovo agent "Seams"','"What is my team waiting on from other teams?", answered from the Teamwork Graph.','4-rovo.png')
# thumbnail
im=Image.new('RGB',(W,H),(255,255,255)); d=ImageDraw.Draw(im)
d.rectangle((0,0,W,H),fill=BG)
logo=Image.open(A+'logo-512.png').convert('RGBA').resize((300,300),Image.LANCZOS)
im.paste(logo,(100,150),logo)
d.text((440,170),'Seams',font=ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf',140),fill=INK)
d.text((448,360),'Where your teams wait on each other',font=ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf',46),fill=SUB)
m=Image.open(A+'highlight-1-map.png').convert('RGB').crop((0,140,1840,800)); m.thumbnail((1300,470),Image.LANCZOS)
x=(W-m.width)//2; y=500
d.rounded_rectangle((x-2,y-2,x+m.width+1,y+m.height+1),10,outline=(220,223,228),width=2); im.paste(m,(x,y))
im.save(O+'1-thumbnail.png',optimize=True)
for f in sorted(os.listdir(O)): print(f, Image.open(O+f).size, os.path.getsize(O+f)//1024,'KB')
