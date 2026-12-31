from pathlib import Path
import subprocess,shutil,json
root=Path('../..')
dirs=[root/'app/ui',root/'android/app/src/main/assets/www']
modules=next(p/'node_modules' for p in (Path.cwd(),*Path.cwd().parents) if (p/'node_modules/esbuild').is_dir())
subprocess.run(['node',str(modules/'esbuild/bin/esbuild'),'editor.js' ,'--bundle','--target=chrome90','--minify','--outfile=../../app/ui/editor.js'],check=True)
fonts={'Nunito':'Standard','Lora':'Serif','Kalam':'Hand','Roboto-Mono':'Mono','Inter':'Modern'}
css='';files=[]
for f,name in fonts.items():
 variable=name not in ('Hand','Mono')
 path=modules/('@fontsource-variable' if variable else '@fontsource')/f.lower()
 fn=path/'files'/(f.lower()+'-latin-'+('wght' if variable else '400')+'-normal.woff2')
 files.append(fn)
 css+='@font-face{font-family:Cozy'+name+';font-weight:'+('100 900' if variable else '400')+';src:url("'+fn.name+'") format("woff2");font-display:block}\n'
licenses='Sticker: Twemoji by Twitter and other contributors, CC BY 4.0, https://creativecommons.org/licenses/by/4.0/ · https://github.com/jdecked/twemoji · SVG optimization via @twemoji/svg.\n\n'
for p in json.loads(Path('package-lock.json').read_text())['packages']:
 if p and not any(k in p for k in ['esbuild','playwright']):
  for f in (modules.parent/p).glob('LICENSE*'):
   licenses+=p+'\n'+f.read_text(encoding="utf-8")+'\n\n'
bundle=(dirs[0]/'editor.js').read_text(encoding='utf-8')
for ui in dirs:
 for f in files:shutil.copy2(f,ui/f.name)
 (ui/'editor.js').write_text(bundle+'\nwindow.cozyStickers='+Path('icons.json').read_text(encoding='utf-8')+';\n',encoding='utf-8')
 shutil.copy2('icons.json',ui/'stickers.json')
 (ui/'paper.css').write_text(css+Path('paper.css').read_text(encoding='utf-8'),encoding='utf-8')
 (ui/'THIRD_PARTY.txt').write_text(licenses,encoding='utf-8')
src=root/'tools/editor'
src.mkdir(exist_ok=True)
if src.resolve()!=Path.cwd():
 for f in ['editor.js','paper.css','package.json','package-lock.json','bundle.py','icons.json']:shutil.copy2(f,src/f)

