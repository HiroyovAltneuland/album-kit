"""Optional local renderer. Inputs are a validated Album Kit plan and local media."""
import argparse,json,math,os,pathlib,re,subprocess,sys

def main():
 parser=argparse.ArgumentParser();parser.add_argument('--check',action='store_true');parser.add_argument('--plan');parser.add_argument('--root');parser.add_argument('--output');parser.add_argument('--storyboard',action='store_true');args=parser.parse_args()
 from PIL import Image,ImageDraw,ImageFont,ImageOps
 import imageio_ffmpeg,qrcode
 ffmpeg=imageio_ffmpeg.get_ffmpeg_exe()
 candidates=[os.environ.get('ALBUM_TRAILER_FONT',''),'C:/Windows/Fonts/YuGothM.ttc','C:/Windows/Fonts/msgothic.ttc','/System/Library/Fonts/ヒラギノ角ゴシック W3.ttc','/System/Library/Fonts/ヒラギノ角ゴシック W4.ttc','/System/Library/Fonts/ヒラギノ明朝 ProN.ttc','/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf']
 font_path=next((p for p in candidates if p and pathlib.Path(p).is_file()),None)
 if not font_path:raise ValueError('日本語フォントが見つかりません。ALBUM_TRAILER_FONTにフォントファイルを指定してください')
 if args.check:
  subprocess.run([ffmpeg,'-version'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
  print(json.dumps({'ready':True,'font':pathlib.Path(font_path).name}));return
 plan=json.loads(pathlib.Path(args.plan).read_text(encoding='utf8'));root=pathlib.Path(args.root).resolve();out=pathlib.Path(args.output).resolve();out.mkdir(parents=True,exist_ok=True)
 def asset(value):
  p=(root/value).resolve()
  if not p.is_relative_to(root) or not p.is_file():raise ValueError('素材が見つからないか、作品フォルダ外です: '+value)
  return p
 serif_candidates=['C:/Windows/Fonts/yumin.ttf','/System/Library/Fonts/ヒラギノ明朝 ProN.ttc']
 display_path=next((p for p in serif_candidates if pathlib.Path(p).is_file()),font_path) if plan.get('font','mincho')=='mincho' and not os.environ.get('ALBUM_TRAILER_FONT') else font_path
 def font(size,display=False):return ImageFont.truetype(display_path if display else font_path,size)
 def wrap(text,face,width):
  result=[]
  for paragraph in text.split('\n'):
   line=''
   for char in paragraph:
    if line and face.getlength(line+char)>width:result.append(line);line=''
    line+=char
   result.append(line)
  return result
 def fit_text(draw,text,xy,width,height,size=58,fill='#f6f7ef',display=False):
  while True:
   face=font(size,display);lines=wrap(text,face,width);leading=round(size*1.55)
   if len(lines)*leading<=height or size<=22:break
   size-=2
  if len(lines)*leading>height:raise ValueError('文字が多すぎます。紹介文や作品名を短くしてください')
  for i,line in enumerate(lines):draw.text((xy[0],xy[1]+i*leading),line,font=face,fill=fill)
 def rgba_image(value):return ImageOps.exif_transpose(Image.open(asset(value))).convert('RGBA')
 scenes=plan['scenes'];width,height=plan['width'],plan['height'];fps=plan['fps'];duration=plan['duration']
 backgrounds=[];overlays=[]
 for scene in scenes:
  backgrounds.append(ImageOps.fit(rgba_image(scene['image']).convert('RGB'),(2040,1148),method=Image.Resampling.LANCZOS))
  layer=Image.new('RGBA',(1920,1080));draw=ImageDraw.Draw(layer)
  for y in range(1080):draw.line((0,y,1920,y),fill=(7,23,29,int(230*max(0,(y/1080-.22)/.78)**1.2)))
  if scene['ending']:
   draw.rectangle((0,0,1920,1080),fill=(7,23,29,210))
   cover=ImageOps.contain(rgba_image(plan.get('endCover') or scene['image']),(650,650),method=Image.Resampling.LANCZOS);layer.alpha_composite(cover,(100+(650-cover.width)//2,185+(650-cover.height)//2));draw=ImageDraw.Draw(layer)
   fit_text(draw,plan['catalogNumber'],(842,125),900,65,40,fill='#bce9df')
   draw.text((842,218),'SCENARIO ALBUM',font=font(27),fill='#bce9df')
   fit_text(draw,plan['title'],(835,300),950,245 if plan.get('subtitle') else 335,80,display=True)
   if plan.get('subtitle'):fit_text(draw,plan['subtitle'],(842,570),950,70,30,fill='#c3d8d6')
   draw.line((842,647,1500,647),fill='#81b7b3',width=2)
   fit_text(draw,plan['brand'],(842,680),690,95,30)
   draw.text((842,790),'全'+str(plan.get('trackCount',len(plan['music'])))+'曲',font=font(38),fill='#f6f7ef')
   fit_text(draw,plan['url'],(842,868),690,100,32,fill='#bce9df')
   qr=None
   if plan.get('showQR'):
    if plan.get('qrImage'):qr=rgba_image(plan['qrImage'])
    elif plan['url']:qr=qrcode.make(plan['url']).convert('RGBA')
   if qr:
    box=Image.new('RGBA',(246,246),'white');qr=ImageOps.contain(qr,(246,246),method=Image.Resampling.NEAREST);box.alpha_composite(qr,((246-qr.width)//2,(246-qr.height)//2));layer.alpha_composite(box,(1578,744))
  else:
   if scene.get('kicker'):fit_text(draw,scene['kicker'],(94,560),1650,60,30,fill='#bce9df')
   draw.line((94,626,166,626),fill='#bce9df',width=3)
   fit_text(draw,scene['text'],(90,665),1650,345,display=True)
   if plan.get('caption'):fit_text(draw,plan['caption'],(88,50),1740,60,24,fill='#e6efeb')
  if plan.get('logo'):
   logo=ImageOps.contain(rgba_image(plan['logo']),(240,120),method=Image.Resampling.LANCZOS);logo.putalpha(logo.getchannel('A').point(lambda a:round(a*.32)))
   layer.alpha_composite(logo,(1578,555) if scene['ending'] else (1584,912))
  overlays.append(layer)
 def scene_frame(i,t):
  s=scenes[i];p=max(0,min(1,(t-s['start'])/(s['end']-s['start'])));im=backgrounds[i];scale=1+.035*p;cw=int(1920/scale);ch=int(1080/scale);x=(im.width-cw)//2+int((p-.5)*18);y=(im.height-ch)//2
  frame=im.crop((x,y,x+cw,y+ch)).resize((1920,1080),Image.Resampling.BICUBIC).convert('RGBA');frame.alpha_composite(overlays[i]);return frame.convert('RGB')
 def frame_at(t):
  i=max(i for i,s in enumerate(scenes) if s['start']<=t);frame=scene_frame(i,t);fade=min(.6,(scenes[i]['end']-scenes[i]['start'])/3)
  if i and t<scenes[i]['start']+fade:frame=Image.blend(scene_frame(i-1,t),frame,(t-scenes[i]['start'])/fade)
  if t<.5:frame=Image.blend(Image.new('RGB',(1920,1080)),frame,t/.5)
  if t>duration-.7:frame=Image.blend(frame,Image.new('RGB',(1920,1080)),min(1,(t-duration+.7)/.7))
  return frame.resize((width,height),Image.Resampling.LANCZOS) if width!=1920 else frame
 sheet=Image.new('RGB',(1280,360*math.ceil(len(scenes)/2)),'#10252c')
 for i,s in enumerate(scenes):
  still=frame_at(s['start']+(s['end']-s['start'])/2);still.save(out/f'scene-{i+1:02d}.jpg',quality=92);sheet.paste(still.resize((640,360)),((i%2)*640,(i//2)*360))
 sheet.save(out/'storyboard.jpg',quality=92)
 if args.storyboard:print(json.dumps({'progress':100,'message':'絵コンテを生成しました'}),flush=True);return
 def run(command):
  result=subprocess.run(command,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
  if result.returncode:raise ValueError(result.stderr.decode('utf8',errors='replace')[-3000:])
 music=plan['music'];sound=out/'soundtrack.wav';inputs=[];filters=[]
 for i,m in enumerate(music):
  file=asset(m['file']);probe=subprocess.run([ffmpeg,'-hide_banner','-i',str(file)],capture_output=True);info=probe.stderr.decode('utf8',errors='replace');match=re.search(r'Duration: (\d+):(\d+):([\d.]+)',info)
  if not match:raise ValueError('音源の長さを取得できません: '+m['file'])
  available=int(match[1])*3600+int(match[2])*60+float(match[3])
  if m['start']+m['duration']>available+.05:raise ValueError('音源の使用区間が長さを超えています。開始位置を前にするか動画を短くしてください: '+m['file'])
  inputs+=['-ss',str(m['start']),'-t',str(m['duration']),'-i',str(file)]
  filters.append(f'[{i}:a]asetpts=PTS-STARTPTS,loudnorm=I=-16:TP=-2:LRA=9,aresample=48000[a{i}]')
 if music:
  last='a0'
  for i in range(1,len(music)):
   target='mix'+str(i);filters.append(f'[{last}][a{i}]acrossfade=d={plan["crossfade"]}:c1=tri:c2=tri[{target}]');last=target
  filters.append(f'[{last}]afade=t=in:d=0.5,afade=t=out:st={max(0,duration-2)}:d=2,alimiter=limit=0.89[a]')
  run([ffmpeg,'-y','-v','warning']+inputs+['-filter_complex',';'.join(filters),'-map','[a]','-t',str(duration),'-c:a','pcm_s16le',str(sound)])
 else:run([ffmpeg,'-y','-v','error','-f','lavfi','-i','anullsrc=r=48000:cl=stereo','-t',str(duration),str(sound)])
 command=[ffmpeg,'-y','-v','warning','-f','rawvideo','-pix_fmt','rgb24','-s',f'{width}x{height}','-r',str(fps),'-i','pipe:0','-i',str(sound),'-map','0:v','-map','1:a','-c:v','libx264','-preset','fast','-crf','19','-pix_fmt','yuv420p','-c:a','aac','-b:a','256k','-t',str(duration),'-movflags','+faststart',str(out/'trailer.mp4')]
 with (out/'encoder.log').open('w',encoding='utf8') as log:
  child=subprocess.Popen(command,stdin=subprocess.PIPE,stderr=log)
  try:
   total=round(duration*fps)
   for n in range(total):
    child.stdin.write(frame_at(n/fps).tobytes())
    if n%(fps*2)==0:print(json.dumps({'progress':round(n/total*99),'message':f'{n/fps:.0f} / {duration:g}秒'}),flush=True)
  except BaseException:
   child.kill();raise
  finally:child.stdin.close();child.wait()
  if child.returncode:raise ValueError((out/'encoder.log').read_text(encoding='utf8')[-3000:])
 print(json.dumps({'progress':100,'message':'動画を生成しました'}),flush=True)

if __name__=='__main__':
 try:main()
 except Exception as error:print(str(error),file=sys.stderr);sys.exit(1)
