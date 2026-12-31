// Landscapes share a horizon. Narrow screens frame the focal point, never stretch it.
window.cozyLandscape=function(canvas,id,night){
 const ctx=canvas.getContext('2d'),W=canvas.width,H=canvas.height
 let seed=341,rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const scale=H/300,w=W/scale,left=720-w*.68,right=left+w,mid=720
 ctx.setTransform(scale,0,0,scale,-left*scale,0)
 const c=(a,b)=>night?b:a
 const rect=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
 const oval=(x,y,r,s,color)=>{ctx.beginPath();ctx.ellipse(x,y,r,s,0,0,7);ctx.fillStyle=color;ctx.fill()}
 const circle=(x,y,r,color)=>oval(x,y,r,r,color)
 function poly(color,...p){ctx.fillStyle=color;ctx.beginPath();for(let i=0;i<p.length;i+=2)ctx.lineTo(p[i],p[i+1]);ctx.closePath();ctx.fill()}
 function stroke(color,width,...p){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();for(let i=0;i<p.length;i+=2)ctx.lineTo(p[i],p[i+1]);ctx.stroke()}
 function grad(y,h,...colors){const g=ctx.createLinearGradient(0,y,0,y+h);colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g}
 function glow(x,y,r,color){const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');circle(x,y,r,g)}
 const winter=id==='snow',pink=id==='sakura',space=id==='orbit',rain=id==='rain',lava=id==='ember',magic=id==='magic'
 const sky={
 camp:['#758eb3','#ffa671','#ffe49f','#101333','#514d89','#ec8b79'],
 town:['#78b8cf','#ffc5a2','#ffecb6','#201b49','#85538d','#ffac76'],
 snow:['#8cb9d9','#f6c6d9','#fff1d2','#071932','#145473','#49bdba'],
 magic:['#8986d4','#efbaf1','#ffedc1','#130e32','#482781','#59acbc'],
 ember:['#b05a51','#ffac67','#fff0ad','#1d112b','#7e3043','#ff6f32'],
 rain:['#5c8990','#b3c5bf','#ffdfb6','#0c192c','#295063','#bc8590'],
 sakura:['#83b4d7','#ffd3e0','#fff3ca','#211740','#8b4386','#ff958e'],
 orbit:['#5954a2','#c998ca','#f5d5c9','#080c24','#27215a','#885399']
 }[id]
 const [a,b,d]=sky.slice(night?3:0)
 rect(left,0,w,300,grad(0,207,a,b,d))
 if(winter&&night||space){
  ctx.save();ctx.globalCompositeOperation='screen'
  for(let i=0;i<300;i++){
   let x=left+w*i/300,y=78+30*Math.sin(x/79)+14*Math.cos(x/37)
   rect(x,y-108,w/300+1,120,grad(y-108,120,'#13293400',space?'#ee72ff38':'#4dffbb77','#53ffdd00'))
  }ctx.restore()
 }
 if(night||space)for(let i=0;i<w*.53;i++){let x=left+rand()*w,y=rand()*164,r=rand();circle(x,y,r*.92,'#fffae6bd');if(r>.966)glow(x,y,5,'#fffada99')}
 if(!rain&&!space){
  glow(600,91,92,'#ffce848a');circle(600,91,night?15:23,c('#fff0ae','#fff9da'))
  if(!night)for(let i=0;i<28;i++)oval(left+rand()*w,46+rand()*88,18+rand()*66,rand()*3,'#fff5ce4c')
 }
 const far=c('#9585a0','#393860'),near=winter?c('#7294ac','#16344f'):pink?c('#976a8c','#431e49'):lava?c('#994438','#421927'):c('#517477','#202c48')
 function range(y,amp,color){
  let p=[left-5,305];for(let x=left-5;x<right+10;x+=4)p.push(x,y+amp*(Math.sin(x/55)+.41*Math.cos(x/18)+.16*Math.sin(x/8)+rand()*.16))
  poly(color,...p,right+10,305)
 }
 function pine(x,y,h,col){
  rect(x-h*.018,y-h,h*.036,h,col)
  for(let k=0;k<8;k++){let t=y-h+k*h*.099,l=h*(.055+k*.022);poly(col,x,t-h*.05,x-l,t+h*.22,x-l*.26,t+h*.18,x,t+h*.23,x+l,t+h*.21)
  if(winter)poly(c('#f6f7ff','#72accc'),x,t-h*.05,x-l*.8,t+h*.164,x,t+h*.12,x+l*.66,t+h*.13)}
 }
 function cottage(x,y,s,roof){
  ctx.save();ctx.translate(x,y);ctx.scale(s,s)
  rect(-31,-39,64,39,c('#ce8959','#643a43'));rect(-24,-61,7,23,'#583948')
  poly(c('#fbd59a','#945254'),-32,-38,0,-66,32,-38)
  stroke('#553443',5,-37,-34,0,-66,37,-34)
  stroke(roof,7,-39,-36,0,-69,39,-36)
  rect(-6,-24,12,24,'#4e3540')
  for(let [u,v] of [[-21,-21],[20,-21],[0,-43]]){
   glow(u,v,22,'#ff9b4688');rect(u-6,v-7,12,14,'#613c40');rect(u-5,v-6,10,12,'#ffe294');rect(u-.7,v-7,1.4,14,'#a56234');rect(u-5,v,10,1,'#a56234')
  }ctx.restore()
 }
 if(!space){
  range(145,26,far)
  if(pink||winter||lava){
   let x=lava?665:648,y=lava?95:69
   poly(near,x-169,178,x-22,y,x+13,y,x+160,178)
   poly(lava?'#ff8d38':'#fff3eb',x-22,y,x+13,y,x+65,y+36,x+15,y+19,x+9,y+29,x-17,y+14,x-69,y+26)
   if(lava){glow(x,y,78,'#ff7135cc');stroke('#ffcd57',3,x,y,x-17,120,x-11,126,x-54,169)}
  }
  range(180,17,near)
  if(!rain&&!lava)for(let x=left;x<right;x+=4)pine(x,197,12+rand()*30,near)
  rect(left,194,w,106,grad(194,106,lava?'#fc7b38':b,near,a))
  for(let i=0;i<w;i++){let x=left+rand()*w,y=195+rand()*88;rect(x,y,rand()*23,.3+rand(),Math.abs(x-600)<rand()*74?'#fff5bc88':'#eeeeff28')}
 }
 if(space){
  ctx.save();ctx.translate(711,126);ctx.rotate(-.28)
  glow(0,0,144,'#78bbff99')
  for(let i=110;i<160;i+=2){ctx.beginPath();ctx.ellipse(0,0,i,i*.21,0,0,7);ctx.strokeStyle=i>130&&i<136?'#dfd2ff11':'#f9d5ff77';ctx.lineWidth=1;ctx.stroke()}
  circle(0,0,76,grad(-76,152,'#fff6d8','#e5a5af','#8b6ab4','#332258','#191d45'))
  ctx.save();ctx.clip();for(let i=0;i<48;i++)rect(-80,rand()*144-72,160,rand()*3,'#ffeece29');ctx.restore()
  for(let i=110;i<160;i+=2){ctx.beginPath();ctx.ellipse(0,0,i,i*.21,0,0,Math.PI);ctx.strokeStyle='#ffecd8a8';ctx.stroke()}
  ctx.restore();circle(553,76,14,'#e1e3ff');circle(557,78,11,'#74669f')
  for(let x=left;x<right;x+=320)if(Math.abs(x-720)>180)stroke('#191e37',16,x,0,x-45,258)
 }
 if(id==='camp'||winter||id==='town'||pink){
  const land=winter?c('#eef2ff','#6590ae'):c('#465449','#191d36')
  poly(land,520,246,635,196,741,187,852,175,right+10,151,right+10,300,464,300)
  for(let x of [552,834,866,812,624,888])pine(x,216,54+rand()*103,near)
  if(id==='camp'){
   poly('#e7914d',708,207,751,128,802,211);poly('#934337',751,128,789,209,830,199,787,139)
   poly('#562735',727,207,751,150,762,207);glow(748,199,32,'#ff9a4380')
   let line=[];for(let i=0;i<=24;i++){let x=554+i*11,y=81+Math.sin(i*Math.PI/24)*30;line.push(x,y);if(!(i%2)){glow(x,y+4,11,'#ffcb64ab');circle(x,y+4,2.4,'#ffea97')}}
   stroke('#3a283b',1,...line);glow(681,205,64,'#ff7b32df')
   for(let i=-1;i<=1;i++)poly('#ff932c',664+i*8,216,679+i*12,161+Math.abs(i)*19,687+i*8,214)
   poly('#fff29a',675,213,682,182,690,214);stroke('#4e313a',6,657,222,704,212);stroke('#4e313a',6,662,212,700,224)
  }
  if(winter)cottage(727,203,1.32,'#edf6ff')
  if(id==='town'){
   for(let i=0;i<7;i++)cottage(584+43*i,189+Math.cos(i)*8,.66,i%2?'#86404a':'#5b4350')
   rect(720,92,24,80,'#c68660');poly('#574860',714,94,732,45,750,94);circle(732,109,8,'#ffde8a');stroke('#714653',1,732,103,732,109,737,109)
   for(let i=0;i<4;i++)cottage(620+i*62,216,.91,'#804354')
  }
  if(pink){
   for(let i=0;i<4;i++){let y=175-i*24,r=56-i*8;rect(724-r*.6,y,r*1.2,25,'#ad4642')
    for(let k=-1;k<=1;k++)rect(721+k*r*.38,y+5,7,12,'#ffe18c')
    poly('#382643',724-r,y-6,724,y-24,724+r,y-6,724+r+6,y-12,724+r,y+2,724-r,y+2,718-r,y-12)}
   stroke('#46263e',3,724,92,724,58)
   for(let j=0;j<2;j++){let x=j?835:553;stroke('#462c45',9,x,220,x-10,134,x+9,88)
    for(let i=0;i<140;i++)circle(x+rand()*100-50,106+rand()*45,rand()*12+3,[c('#f3a5bb','#983c6e'),'#d86f97','#ffccda'][i%3])}
  }
  if(pink||id==='town'){
   const col=pink?'#bd3346':'#836064'
   for(let i=0;i<20;i++){let x=518+i*9,y=232-Math.sin(i*Math.PI/20)*28;rect(x,y,10,8,col);if(i%2===0)rect(x,y-14,3,18,col);rect(x,y-14,10,3,col)}
  }
 }
 if(magic){
  for(let [x,y,s] of [[549,142,.41],[871,162,.55],[721,161,1]]){
   ctx.save();ctx.translate(x,y);ctx.scale(s,s)
   poly('#3c325e',-84,0,84,0,41,38,28,30,7,77,-19,43,-35,54)
   for(let u of [-48,-18,8,35,53]){let h=48+rand()*44;rect(u-10,-h,20,h,'#ae86b3');poly('#563d91',u-15,-h,u,-h-36,u+15,-h)
    for(let k=10;k<h;k+=14)rect(u-2,-h+k,4,8,'#ffe4a3');glow(u,-h-37,10,'#ffe8aeac')}
   oval(0,0,87,9,'#469898');for(let u of [-50,34])rect(u,0,10,131,grad(0,131,'#c8fff7','#96edff00'))
   ctx.restore()
  }
 }
 if(lava){
  range(207,16,'#412638')
  for(let i=0;i<2;i++){let path=[627,173,700,195,663,207,803,226,600,263,856,304];stroke(i?'#ffdf78':'#f65a21',i?3:12,...path)}
  poly('#2c1f31',705,208,777,176,right,168,right,249);cottage(784,186,.81,'#55253b')
  glow(716,230,62,'#ff551f66')
 }
 if(rain||space){
  if(rain)for(let x=left;x<right;x+=31){let y=101+rand()*80;rect(x,y,32,158,rand()>.5?'#30445b':'#516475');for(let k=y+8;k<244;k+=13)for(let j=4;j<29;j+=9)if(rand()>.46)rect(x+j,k,5,7,'#ffd491');if(rand()>.5)glow(x,y+50,28,'#ffaf6266')}
  rect(left,237,w,63,'#302435');rect(left,233,w,6,'#a06559')
  if(rain){rect(628,0,10,235,'#30283a');rect(left,64,w,7,'#30283a')}
  for(let i=0;i<3;i++)rect(729-i*3,223-i*11,70,10,['#bd6650','#9981a7','#deaa6e'][i])
  circle(683,213,12,'#efa37a');circle(683,213,8,'#493044');rect(683,200,35,32,'#ffcca1');oval(700,200,18,4,'#7c483c')
  for(let i=0;i<9;i++){let x=558+rand()*68,y=139+rand()*56;stroke('#344a45',3,587,209,x,y);oval(x,y,9,16,i%2?'#49715b':'#759772')}
  rect(564,195,45,38,'#b36557')
  stroke('#372935',5,836,229,836,116,793,97,777,115);glow(777,134,69,'#ffb95cab');circle(777,133,11,'#ffe7a5');poly('#c57445',749,134,765,110,788,110,804,134)
 }else{
  range(277,13,c('#333345','#12142a'))
  for(let i=0;i<22;i++){let x=left+rand()*w;if(Math.abs(x-700)>210)pine(x,290,50+rand()*195,c('#283849','#13182b'))}
 }
 // Fine paper grain softens flat fills without filtering the text or the live canvas.
 for(let i=0;i<Math.floor(w*13);i++){
  let x=left+rand()*w,y=rand()*300
  rect(x,y,.6,.6,i%2?'#ffffff19':'#230e2719')
 }
 rect(left,0,w,300,grad(225,75,'#160d2400',night?'#110e23ba':'#281b3544'))
 return {scale,left,w}
}

;
window.Worlds=(()=>{
const $=id=>document.getElementById(id),phone=!!$('screen-app'),host=phone?$('screen-app'):document.querySelector('.workspace')
const designs={
 camp:['Campfire','Lagerfeuer','242336','46303c','ffc07e','fff2e1','90401b'],
 town:['Little Haven','Dorf im Tal','302038','513346','fda49b','fff1dd','963c46'],
 snow:['Winter Cottage','Schneehütte','13283d','233e54','94dfec','edf6ff','186484'],
 magic:['Elderglow','Himmelsburg','1f1b3d','3b2b58','dbc0ff','f5edff','734597'],
 ember:['Emberfall','Tal der Glut','241b26','462931','ff9962','ffead5','992f19'],
 rain:['Rainy Window','Regenfenster','102830','243e46','94d3c4','e7f2ef','20685d'],
 sakura:['Sakura Valley','Kirschblüten','301e36','4e2c47','ffb0ca','fff0f4','9b3260'],
 orbit:['Beyond Earth','Raumstation','13162f','292952','afc3ff','efefff','4e49a1']
}
const grid=document.querySelector(phone?'.themes':'.theme-picker-grid')
const box=document.createElement('section');box.className='world-picker'
box.innerHTML='<div class="world-grid"></div><div class="world-options"></div>'
grid.before(box)
const opts=box.lastChild
function option(key,label,values){
 let row=document.createElement('label');row.textContent=label
 let input=document.createElement('select');input.id='world-'+key
 for(const [k,v] of Object.entries(values))input.add(new Option(v,k))
 row.append(input);opts.append(row);return input
}
const light=option('light','Licht',{auto:'Auto · 7–19 Uhr hell',light:'Hell',dark:'Dunkel'})
const motion=option('motion','Animation',{off:'Aus',soft:'Dezent',live:'Lebendig'})
const power=document.createElement('input');power.type='range';power.min=0;power.max=100;power.id='world-power'
let row=document.createElement('label');row.innerHTML='Landschaft <output></output>';row.append(power);opts.append(row)
const page=option('page','Papierfarbe',{auto:'Passend zur Welt',cream:'Creme',ice:'Eisblau',rose:'Rosé',ink:'Mitternacht'})
const sound=option('sound','Atmosphäre',{off:'Aus',rain:'Regen',fire:'Kaminfeuer',wind:'Waldwind'})
const volume=document.createElement('input');volume.type='range';volume.min=0;volume.max=100;volume.value=25;volume.id='world-volume'
let vr=document.createElement('label');vr.textContent='Lautstärke';vr.append(volume);opts.append(vr)
const note=document.createElement('div')
note.innerHTML='<label class="world-sharing"><input type="checkbox" id="world-share"> Design mit gekoppelten Geräten teilen</label><small>Auf beiden Geräten aktivieren und entsperren. Die letzte Designänderung gilt. Ton bleibt lokal.</small><h4>Weitere Designs</h4>'
box.append(note)
const share=$('world-share')
let previewsDark=true,state,save,config,active='',dark,frame=0,last=0,scene='',map,particles=[],ac,gain,loop,noise
const art=document.createElement('div');art.className='land-art';art.innerHTML='<canvas></canvas><canvas></canvas>';host.prepend(art)
const bg=art.firstChild,fx=art.lastChild
const valid=id=>Object.hasOwn(designs,id)
for(const [id,[name,desc]] of Object.entries(designs)){
 let b=document.createElement('button');b.type='button';b.dataset.world=id
 b.innerHTML='<canvas width="360" height="168"></canvas><b>'+name+'</b><small>'+desc+'</small>'
 box.firstChild.append(b);cozyLandscape(b.firstChild,id,true);b.onclick=()=>save({scene:id})
}
const nowDark=()=>new Date().getHours()<7||new Date().getHours()>=19
function unpack(s){
 let [id,theme,mode,movement,intensity,paper]=(typeof s.worldConfig==='string'?s.worldConfig:'').split('|')
 return [s.scene||id||'abendrot',s.theme||theme||'cream_pastel',mode||'auto',movement||(matchMedia('(prefers-reduced-motion: reduce)').matches?'off':'soft'),intensity||'100',paper||'auto']
}
function changes(o,s){
 if('scene' in o||'theme' in o||'worldConfig' in o||o.worldShare){
  const cfg=unpack({...s,...o});o.worldConfig=o.worldConfig||cfg.join('|')
  o.worldStamp=Math.max(Date.now(),Number(s.worldStamp||0)+1)
 }
 return o
}
function remote(s,o){
 if(!s.worldShare||!o?.worldConfig||o.worldStamp<=Number(s.worldStamp||0))return false
 let [scene,theme]=o.worldConfig.split('|')
 Object.assign(s,{scene,theme,worldConfig:o.worldConfig,worldStamp:o.worldStamp});return true
}
function commit(){save({worldConfig:[config[0],config[1],light.value,motion.value,power.value,page.value].join('|')})}
for(let el of [light,motion,power,page])el.onchange=commit
power.oninput=()=>{art.style.opacity=power.value/100;row.firstElementChild.textContent=power.value+' %'}
share.onchange=()=>save({worldShare:share.checked})
function toggle(){if(!valid(scene))return false;light.value=dark?'light':'dark';commit();return true}
function apply(s,fn,st){
 save=fn;state=st;config=unpack(s);scene=config[0];dark=config[2]==='auto'?nowDark():config[2]==='dark'
 const body=document.body,yes=valid(scene)
 share.checked=!!s.worldShare;light.value=config[2];motion.value=config[3];power.value=config[4];page.value=config[5]
 for(let el of [light,motion,power,page])el.parentElement.hidden=!yes
 for(let b of box.firstChild.children)b.setAttribute('aria-pressed',String(b.dataset.world===scene))
 const key=config.join('|')+dark
 if(yes){body.dataset.theme=dark?'sakura_dusk':'cream_pastel';$('scene-toggle').textContent=dark?'☀':'☾'}
 $('scene-toggle').title=yes?'Licht wechseln · Automatik in den Einstellungen':'Abendrot oder Nacht'
 $('scene-toggle').setAttribute('aria-label',$('scene-toggle').title)
 if(active===key)return
 if(dark!==previewsDark){
  previewsDark=dark
  for(const b of box.firstChild.children)cozyLandscape(b.firstChild,b.dataset.world,dark)
 }
 active=key;art.hidden=!yes;body.toggleAttribute('data-world',yes)
 if(!yes){cancelAnimationFrame(frame);return}
 const [name,desc,base,card,accent,pale,strong]=designs[scene]
 const bgc='#'+(dark?base:pale),panel=dark?'#'+card:'#fffdfb',accentColor='#'+(dark?accent:strong)
 const paper={cream:'#fff2d9',ice:'#e5f2fa',rose:'#ffebef',ink:'#22253e'}[page.value]||panel
 const paperDark=page.value==='ink'||page.value==='auto'&&dark
 const vars={'bg-app':bgc,'bg-card':panel,'bg-topbar':panel,'bg-input':dark?bgc:'#ffffff','bg-soft':dark?'#ffffff13':bgc,'bg-journal':paper,'bg-sidebar':bgc,'bg-highlight':panel,'bg-todo':panel,'text-main':dark?'#fff5ed':'#'+base,'text-muted':dark?'#e1d9e3':'#594e5a','accent':dark?accentColor:'#'+strong,'accent-strong':accentColor,'accent-soft':accentColor+'25','border':dark?'#ffffff2c':'#2517352a','entry-ink':dark?'#fff4ea':'#282238','paper-color':paperDark?'#fff4e9':'#2f2632','paper-accent':'#'+(paperDark?accent:strong),'paper-line':paperDark?'#ffffff22':'#22103320'}
 body.dataset.paperTone=paperDark?'dark':'light'
 for(let [k,v] of Object.entries(vars))body.style.setProperty('--world-'+k,v)
 power.oninput();render()
}
function render(){
 cancelAnimationFrame(frame)
 if(!valid(scene)||!art.clientWidth)return
 let ratio=Math.min(2,devicePixelRatio),W=Math.round(art.clientWidth*ratio),H=Math.round(art.clientHeight*ratio)
 if(!W||!H)return
 bg.width=fx.width=W;bg.height=fx.height=H;map=cozyLandscape(bg,scene,dark)
 particles=Array.from({length:motion.value==='live'?85:32},()=>[Math.random(),Math.random(),Math.random(),Math.random()*6])
 if(motion.value!=='off'&&+power.value&& !document.hidden)frame=requestAnimationFrame(animate)
}
function animate(t){
 if(document.hidden||!valid(scene)||!map)return
 frame=requestAnimationFrame(animate)
 if(t-last<(motion.value==='live'?38:70))return
 last=t
 const today=$('view-today')
 if(!state?.unlocked||!host.offsetWidth||!today.offsetWidth||(phone?today.parentElement:today).scrollTop>art.clientHeight)return
 const g=fx.getContext('2d'),{scale,left,w}=map
 g.setTransform(scale,0,0,scale,-left*scale,0);g.clearRect(left,0,w,300)
 let speed=t*.001*(motion.value==='live'?1.5:1)
 for(let [a,b,r,f] of particles){
  let x=left+a*w,y=(b*300+speed*(9+r*15))%300,alpha=.3+.65*Math.abs(Math.sin(f+speed))
  g.fillStyle='#fff9ea';g.globalAlpha=alpha
  if(scene==='rain'){y=(b*300+speed*(70+r*80))%300;g.fillStyle='#c1eaff';g.fillRect(x,y,.8,4+r*14);continue}
  if(scene==='orbit'){x=left+(a*w+speed*3)%w;y=b*230}
  if(scene==='snow'||scene==='sakura')x+=Math.sin(f+speed*.7)*13
  if(scene==='magic'){x+=Math.sin(speed+f)*9;y=180+b*88+Math.cos(speed+f)*15;g.fillStyle='#b8ffbd'}
  if(scene==='sakura')g.fillStyle='#ffb6cc'
  if(scene==='camp'||scene==='ember'||scene==='town'){
   let u=(b+speed*(.1+r*.22))%1
   if(scene==='town'){x=666+Math.floor(a*3)*62+Math.sin(u*6)*6;y=160-u*78;g.globalAlpha=.085*(1-u);g.beginPath();g.arc(x,y,3+u*12,0,7);g.fill();continue}
   x=(scene==='camp'?681:630+a*155)+(a-.5)*29+Math.sin(u*6)*10;y=207-u*98;g.fillStyle='#ffbf5b';g.globalAlpha=(1-u)*alpha
  }
  g.beginPath();g.ellipse(x,y,scene==='sakura'?3.4:r*1.6+.4,r*1.5+.45,f+speed,0,7);g.fill()
 }
 g.globalAlpha=1
 if(scene==='camp'||scene==='ember'){
  const x=scene==='camp'?681:670,y=scene==='camp'?195:202
  const halo=g.createRadialGradient(x,y,0,x,y,60+Math.sin(speed*6)*6)
  halo.addColorStop(0,'#ffb32688');halo.addColorStop(1,'#ff682000')
  g.globalAlpha=.7+.18*Math.sin(speed*9)+.12*Math.cos(speed*13)
  g.fillStyle=halo;g.fillRect(x-70,y-70,140,140);g.globalAlpha=1
 }
}
new ResizeObserver(render).observe(art)
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(frame);stop()}else if(valid(scene))render()})
function stop(){
 clearInterval(loop);if(ac)ac.close().catch(()=>{});ac=null;sound.value='off'
}
volume.oninput=()=>{if(ac)gain.gain.setTargetAtTime(volume.value*.002,ac.currentTime,.05)}
sound.onchange=async()=>{
 const kind=sound.value;stop();if(kind==='off')return
 sound.value=kind
 try{
  ac=new AudioContext();await ac.resume()
  if(!ac||sound.value!==kind)return
  gain=ac.createGain();gain.gain.value=0;gain.connect(ac.destination);volume.oninput()
  let src=ac.createBufferSource(),filter=ac.createBiquadFilter(),buf=ac.createBuffer(1,ac.sampleRate*9,ac.sampleRate),data=buf.getChannelData(0)
  for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
  src.buffer=buf;src.loop=true;src.connect(filter);filter.connect(gain);filter.type='lowpass';filter.frequency.value={rain:4700,wind:470,fire:260}[kind];src.start()
  loop=setInterval(()=>{
   if(!ac)return
   if(kind==='wind')filter.frequency.setTargetAtTime(240+Math.random()*650,ac.currentTime,.8)
   if(kind==='fire'&&Math.random()<.54){
    let pop=ac.createBufferSource(),env=ac.createGain();pop.buffer=buf;pop.connect(env);env.connect(gain);env.gain.value=.1+Math.random()*.54;env.gain.exponentialRampToValueAtTime(.001,ac.currentTime+.05);pop.start(0,Math.random()*5,.06)
   }
  },kind==='fire'?140:1300)
 }catch(e){stop();vr.firstChild.nodeValue='Ton nicht verfügbar'}
}
setInterval(()=>{if(!state?.unlocked){if(ac)stop();return}
 if(config[2]==='auto'&&nowDark()!==dark)apply(state.settings,save,state)
},1000)
return {apply,toggle,changes,remote,stop}
})()
