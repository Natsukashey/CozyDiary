import {EditorState,Compartment,StateField,StateEffect} from "@codemirror/state"
import {EditorView,Decoration,keymap,placeholder} from "@codemirror/view"
import {history,historyKeymap,defaultKeymap,undo,redo} from "@codemirror/commands"

window.cozyEditor=function(state,sb,dirty,draw,refresh,phone){
 const $=id=>document.getElementById(id), ta=$("entry-body"), page=$("sb-page")
 const native=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value")
 const panel=document.createElement("div"), shell=document.createElement("div"), stage=document.createElement("div")
 panel.className="paper-controls"; shell.className="paper-scroll";stage.className="paper-stage"
 const tools=document.createElement("button")
 tools.type="button";tools.className="fmt-btn view-tools";tools.textContent=phone?"Aa":"Ansicht"
 tools.title="Schreibwerkzeuge und Ansicht";tools.setAttribute("aria-expanded","false")
 const bar=document.querySelector(phone?".journal-head":".fmt-group")
 if(phone) $("word-count").before(tools,$("btn-toggle-sb"))
 else bar.append(tools)
 tools.onclick=()=>tools.setAttribute("aria-expanded",String(bar.closest(".journal,.journal-card").classList.toggle("tools-visible")))
 page.before(panel,shell);shell.append(stage);stage.append(page)
 panel.innerHTML='<button data-act="undo" title="Rückgängig">↶</button><button data-act="redo" title="Wiederholen">↷</button><button data-act="mode">Lesen</button><button data-act="minus" aria-label="Verkleinern">−</button><button data-act="fit">100%</button><button data-act="plus" aria-label="Vergrößern">+</button><button data-act="style">Schrift übernehmen</button>'+(phone?'':'<button data-act="side">Seitenleiste</button><button data-act="focus">Fokus</button>')
 const spread=document.createElement("div"),leaf=document.createElement("div"),textPage=page.querySelector(".sb-text-content")
 spread.className="diary-spread";leaf.className="diary-leaf"
 shell.before(spread);spread.append(leaf,shell)
 const empty=document.createElement("button")
 empty.className="start-art";empty.type="button";empty.textContent="✧   Scrapbook gestalten"
 empty.onclick=()=>$(phone?"btn-toggle-sb":"btn-toggle-scrapbook").click()
 stage.append(empty)
 const anchor=document.createElement("button")
 anchor.type="button";anchor.className=$("btn-sb-layer").className;$("btn-sb-layer").after(anchor)
 const data=()=>state.entry?.scrapbook, selected=()=>data()?.items?.find(i=>i.id===sb.selId)
 const split=d=>!!d&&(d.layout||"").startsWith("spread/")
 const controls=k=>panel.querySelector('[data-act="'+k+'"]')
 let zoom=1,reading=false,scale=1,live=true,errors=[],lastEntry,view
 const editable=new Compartment(),redraw=StateEffect.define()
 function decorations(doc){
   const spans=[]
   const mark=(a,b,c)=>{if(b>a)spans.push((c?Decoration.mark({class:c}):Decoration.replace({})).range(a,b))}
   if(live)for(let i=1;i<=doc.lines;i++){
    const l=doc.line(i),prefix=/^(#{1,3} |>\s?)/.exec(l.text)
    if(prefix&&prefix[0].length<l.length){mark(l.from,l.from+prefix[0].length);mark(l.from+prefix[0].length,l.to,prefix[0][0]==="#"?"cd-heading":"cd-quote")}
    for(const m of l.text.matchAll(/(\*\*|\*|_)(?=\S)([^*_\n]*?\S)\1/g)){
     if(m[1]==="_"&&(/\w/.test(l.text[m.index-1]||"")||/\w/.test(l.text[m.index+m[0].length]||"")))continue
     const a=l.from+m.index,b=a+m[0].length,k=m[1].length
     if(b-a<=2*k)continue
     mark(a,a+k);mark(a+k,b-k,m[1]==="**"?"cd-bold":"cd-italic");mark(b-k,b)
    }
   }
   for(const [a,n] of errors)if(a>=0&&a+n<=doc.length)mark(a,a+n,"cd-error")
   return Decoration.set(spans,true)
 }
 const field=StateField.define({create:s=>decorations(s.doc),update(v,t){
   if(t.docChanged)errors=[]
   return t.docChanged||t.effects.some(e=>e.is(redraw))?decorations(t.newDoc):v
 },provide:f=>[EditorView.decorations.from(f),EditorView.atomicRanges.of(v=>v.state.field(f))]})
 const canEdit=()=> !ta.disabled&&!ta.readOnly&&!reading&&!sb.open&&!!state.unlocked
 const access=()=>[EditorView.editable.of(canEdit()),EditorState.readOnly.of(!canEdit())]
 function syncAccess(){if(view&&view.state.readOnly===canEdit())view.dispatch({effects:editable.reconfigure(access())})}
 function make(doc,pos=0){
  return EditorState.create({doc,selection:{anchor:Math.min(pos,doc.length)},extensions:[
   history(),keymap.of([...historyKeymap,...defaultKeymap]),editable.of(access()),field,EditorView.lineWrapping,
   EditorView.contentAttributes.of({lang:"de","aria-label":"Tagebucheintrag",spellcheck:phone?"true":"false"}),
   placeholder("Liebes Tagebuch …"),
   EditorView.updateListener.of(u=>{
    if(u.geometryChanged)queueMeasure()
    if(!u.docChanged)return
    for(const it of data()?.items||[])if(it.anchor!=null)it.anchor=u.changes.mapPos(Math.min(it.anchor,u.startState.doc.length),1)
    native.set.call(ta,u.state.doc.toString())
    ta.dispatchEvent(new Event("input",{bubbles:true}))
    queueMeasure()
   })
  ]})
 }
 const host=document.createElement("div")
 ta.after(host);host.className="cozy-write"
 view=new EditorView({parent:host,state:make(ta.value)})
 ta.style.setProperty("display","none","important")
 new MutationObserver(syncAccess).observe(ta,{attributes:true,attributeFilter:["readonly","disabled"]})
 const clamp=n=>Math.max(0,Math.min(n,view.state.doc.length))
 Object.defineProperties(ta,{
  value:{get:()=>native.get.call(ta),set(v){
    native.set.call(ta,v);const text=native.get.call(ta)
    const old=view.state.doc.toString(),same=lastEntry===(state.selectedDate||state.date)
    lastEntry=state.selectedDate||state.date
    if(!text||!same){reading=false;zoom=1;document.body.classList.remove("paper-focus");errors=[]}
    if(text&&same&&text===old)return
    const pos=same?view.state.selection.main.head:0
    errors=[];view.setState(make(text,pos));queueMeasure()
  }},
  selectionStart:{get:()=>view.state.selection.main.from},
  selectionEnd:{get:()=>view.state.selection.main.to}
 })
 ta.setSelectionRange=(a,b)=>view.dispatch({selection:{anchor:clamp(a),head:clamp(b)}})
 ta.setRangeText=(t,a,b)=>{if(canEdit())view.dispatch({changes:{from:a,to:b,insert:t},selection:{anchor:a+t.length},scrollIntoView:true})}
 ta.focus=()=>{syncAccess();view.focus()}
 view.contentDOM.addEventListener("contextmenu",e=>{
  if(phone)return
  let pos=view.posAtCoords({x:e.clientX,y:e.clientY})
  if(pos!=null&&errors.some(([a,n])=>pos>=a&&pos<=a+n))ta.setSelectionRange(pos,pos)
  if(!ta.dispatchEvent(new MouseEvent("contextmenu",{cancelable:true,clientX:e.clientX,clientY:e.clientY})))e.preventDefault()
 })
 function format(on,errs=[]){
  if(live===on&&!errors.length&&!errs.length)return
  if(live===on&&errors===errs)return
  live=on;errors=errs
  queueMicrotask(()=>view.dispatch({effects:redraw.of(null)}))
 }
 function style(){
  const s=document.body.dataset
  return [s.efont||"standard",s.font||"normal",s.line||"normal"].join("/")
 }
 function fit(){
  const d=data()
  if(!d||!d.items||!d.strokes)return
  if(!d.items.length&&!d.strokes.length&&!split(d)&&(!d.bg||d.bg==="default")&&(!d.pattern||d.pattern==="none"))d.layout="spread/"+(d.layout||style())
  const two=split(d)
  const [font,size,line]=(d.layout||"standard/normal/normal").replace(/^spread\//,"").split("/")
  const w=d.layout?540:420
  const holder=two?leaf:page
  if(textPage.parentElement!==holder)holder.insertBefore(textPage,two?null:$("sb-layer-over"))
  spread.classList.toggle("two",two);spread.classList.toggle("editing",sb.open)
  spread.classList.toggle("read-only",reading)
  if(two&&page.dataset.book!=="yes")page.style.minHeight="510px"
  page.dataset.book=two?"yes":"no"
  empty.hidden=!two||sb.open||!!(d.items.length||d.strokes.length)
  anchor.hidden=two
  leaf.style.setProperty("--face","Cozy"+({hand:"Hand",mono:"Mono",modern:"Modern",serif:"Serif"}[font]||"Standard"))
  leaf.style.setProperty("--sz",({compact:15,large:19,xlarge:21.5}[size]||16.5)+"px")
  leaf.style.setProperty("--leading",({tight:1.42,wide:1.98}[line]||1.65))
  leaf.style.setProperty("--mag",String(Math.min(zoom,1.7)))
  leaf.style.setProperty("--sb-s","1")
  page.dataset.font=font;page.dataset.size=size;page.dataset.spacing=line
  page.style.setProperty("--sb-s","1")
  page.style.width=w+"px"
  const avail=shell.clientWidth||w
  scale=Math.min(avail,phone?w:740)/w*zoom
  if(reading&&!two){scale=1;page.style.width=Math.min(avail,720)+"px"}
  stage.classList.toggle("reading",reading)
  stage.style.width=(page.offsetWidth*scale)+"px"
  stage.style.height=Math.ceil(page.offsetHeight*scale)+"px"
  page.style.transform="scale("+scale+")"
  controls("style").textContent=phone?"Aa":"Schrift übernehmen";controls("style").title="Schrift aus den Einstellungen übernehmen"
  controls("fit").textContent=Math.round(zoom*100)+"%"
  controls("mode").textContent=reading?"Schreiben":"Lesen"
  anchor.textContent=selected()?.anchor!=null?"Am Absatz ✓":"Am Absatz"
  syncAccess()
 }
 let next=0
 function queueMeasure(){
  if(!next)next=requestAnimationFrame(()=>{next=0;fit();if(!reading&&data()&&page.offsetWidth){position();draw()}})
 }
 function topAt(pos){
  const block=view.lineBlockAt(clamp(pos))
  return (view.documentTop-page.getBoundingClientRect().top)/scale+block.top/view.scaleY
 }
 function pin(it){
  if(!it)return
  const y=it.y*page.clientWidth/100
  const line=view.lineBlockAtHeight(Math.max(0,y-(view.documentTop-page.getBoundingClientRect().top)/scale)*view.scaleY)
  it.anchor=line.from;it.offset=Math.round((y-topAt(line.from))*100)/100
 }
 function position(){
  if(!page.offsetWidth||!data()||sb.touch||sb.action)return
  let bottom=0
  for(const it of data().items){
   const el=page.querySelector('[data-sb-id="'+CSS.escape(it.id)+'"]')
   if(!el)continue
   if(!split(data())&&it.anchor!=null){
    const y=Math.max(2,topAt(it.anchor)+(it.offset||0))
    el.style.top=y+"px"
   }
   bottom=Math.max(bottom,el.offsetTop+el.offsetHeight/2+8)
  }
  for(const st of data().strokes)for(const pt of st.pts)bottom=Math.max(bottom,pt[1]*page.clientWidth/100+6)
  page.style.minHeight=Math.ceil(Math.max(split(data())?510:430,bottom))+"px"
 }
 anchor.onclick=()=>{
  const it=selected();if(!it)return
  if(it.anchor!=null){const el=page.querySelector('[data-sb-id="'+CSS.escape(it.id)+'"]');if(el)it.y=el.offsetTop*100/page.clientWidth;delete it.anchor;delete it.offset}
  else pin(it)
  dirty(false);queueMeasure()
 }
 function moving(it){if(it?.anchor!=null)pin(it)}
 function layout(){
  if(sb.open)reading=false
  fit();queueMeasure()
 }
 panel.onclick=e=>{
  const k=e.target.dataset.act
  if(k==="undo"||k==="redo"){if(canEdit()){(k==="undo"?undo:redo)(view);view.focus()}return}
  if(k==="mode"&&!sb.open)reading=!reading
  if(k==="style"&&data()&&canEdit()){data().layout=(split(data())?"spread/":"")+style();dirty(false);refresh()}
  if(k==="side")document.body.classList.toggle("show-side")
  if(k==="focus")document.body.classList.toggle("paper-focus")
  if(k==="fit")zoom=1
  if(k==="plus"||k==="minus"){reading=false;zoom=Math.max(.6,Math.min(3,zoom+(k==="plus"?.1:-.1)))}
  layout()
 }
 let pinch
 const dist=e=>Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY)
 shell.addEventListener("touchstart",e=>{if(e.touches.length===2&&!sb.open&&!reading)pinch=zoom/Math.max(1,dist(e))},{passive:true})
 shell.addEventListener("touchmove",e=>{if(pinch&&e.touches.length===2){e.preventDefault();zoom=Math.max(.6,Math.min(3,dist(e)*pinch));fit()}},{passive:false})
 shell.addEventListener("touchend",()=>pinch=null)
 new ResizeObserver(queueMeasure).observe(page)
 new ResizeObserver(queueMeasure).observe(shell)
 document.fonts.ready.then(queueMeasure)
 document.addEventListener("keydown",e=>{if(e.key==="Escape")document.body.classList.remove("paper-focus")})
 function snapshot(s){
  const copy=JSON.parse(JSON.stringify(s))
  if(!split(s)&&!reading&&page.clientWidth)for(const it of copy.items)if(it.anchor!=null)it.y=Math.round((topAt(it.anchor)+(it.offset||0))*10000/page.clientWidth)/100
  return copy
 }
 return {snapshot,y:it=>it.anchor==null?it.y:100*(topAt(it.anchor)+(it.offset||0))/page.clientWidth,format,layout,queueMeasure,moving,view,selected,position}
}


