/* Tablatura animada (protótipo): mostra uma tablatura que rola no tempo da música e um braço de instrumento que acende as notas.
   Lê arquivos Guitar Pro (.gp3 .gp4 .gp5 .gpx .gp), MusicXML e alphaTex com a biblioteca alphaTab (MPL-2.0), servida junto com o app. */
(function(){
'use strict';
var DEMO='\\title "Exemplo: riff em Lá menor"\n\\artist "Rehearsal Notebook"\n\\tempo 100\n\\ts 4 4\n.\n\\track "Guitarra"\n\\staff{tabs}\n\\tuning E4 B3 G3 D3 A2 E2\n\\instrument 30\n'+
  ':8 5.6 8.6 5.5 7.5 5.4 7.4 | 5.3 7.3 5.2 8.2 5.1 8.1 | 8.1 5.1 8.2 5.2 7.3 5.3 | 7.4 5.4 7.5 5.5 8.6 5.6 | :2 5.6 5.5 | :4 (5.6 7.5 7.4) r (5.6 7.5 7.4) r |';
var NOTES=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
var st={api:null,el:null,score:null,track:null,speed:1,metro:false,count:false,loop:false,ready:false,dots:{},nStr:6,maxFret:12,name:'',cur:null};
function $(s){return st.el&&st.el.querySelector(s)}
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function css(){
  if(document.getElementById('tv-css'))return;
  var s=document.createElement('style');s.id='tv-css';
  s.textContent='#tabview{position:fixed;inset:0;z-index:50;display:flex;flex-direction:column;background:#0b0a10;color:#f0eef6;padding-top:env(safe-area-inset-top,0px)}'+
  '#tabview[hidden]{display:none}'+
  '.tv-top{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px}.tv-top b{font-size:17px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
  '.tv-bar{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:8px;padding:0 14px 8px}'+
  '.tv-bar .btn,.tv-ctl .btn,.tv-ctl .chip{justify-content:center;text-align:center}'+
  '.tv-neck{padding:4px 10px 6px}.tv-neck svg{width:100%;height:auto;display:block}'+
  '.tv-info{padding:0 14px 6px;color:#a9a6b8;font-size:13px;min-height:18px}'+
  '.tv-score{flex:1;min-height:120px;overflow:auto;-webkit-overflow-scrolling:touch;position:relative;margin:0 8px;border-top:1px solid #26233a;padding:6px 4px;background:#0f0d16;border-radius:12px}'+
  '.tv-ctl{display:flex;flex-direction:column;gap:8px;padding:10px 14px calc(12px + env(safe-area-inset-bottom,0px));border-top:1px solid #26233a;background:#0b0a10}'+
  '.tv-row{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:8px}.tv-row .btn,.tv-row .chip{min-height:46px;font-size:15px}'+
  '.tv-lbl{font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#a9a6b8}'+
  '.tv-load{padding:20px;text-align:center;color:#a9a6b8}'+
  '#tabview .at-cursor-bar{background:rgba(255,200,60,.16)}#tabview .at-cursor-beat{background:#ffb020;width:3px}'+
  '#tabview .at-highlight *{fill:#ffb020;stroke:#ffb020}#tabview .at-selection div{background:rgba(255,176,32,.2)}'+
  '.tv-dot{opacity:0;transition:opacity .08s}.tv-dot.on{opacity:1}.tv-dot.nx{opacity:.45}'+
  '.tv-neck .wood{fill:#2a1d14}.tv-neck .fr{stroke:#8c8a96}.tv-neck .nut{stroke:#e8e3d4;stroke-width:6}.tv-neck .sg{stroke:#cfcad8}'+
  '.tv-neck text{fill:#a9a6b8;font:600 17px system-ui,sans-serif}.tv-neck .dn text{fill:#14101a;font:800 17px system-ui,sans-serif;text-anchor:middle}'+
  '.tv-neck .mk{fill:#5b5470}';
  document.head.appendChild(s);
}
function loadLib(){
  return new Promise(function(res,rej){
    if(window.alphaTab)return res();
    var s=document.createElement('script');s.src='alphatab/alphaTab.min.js';s.onload=res;s.onerror=function(){rej(new Error('lib'))};document.head.appendChild(s);
  });
}
function midiName(m){return NOTES[((m%12)+12)%12]}
function trackStaff(t){return t&&t.staves&&t.staves[0]}
function isStringed(t){var s=trackStaff(t);return !!(s&&s.isStringed&&s.tuning&&s.tuning.length)}
function scanMaxFret(t){
  var mx=0;
  (t.staves||[]).forEach(function(sf){(sf.bars||[]).forEach(function(b){(b.voices||[]).forEach(function(v){(v.beats||[]).forEach(function(bt){(bt.notes||[]).forEach(function(n){if(n.fret>mx)mx=n.fret})})})})});
  return mx;
}
/* desenho do braço: corda de cima = mais aguda, como na tablatura */
function buildNeck(track){
  var sf=trackStaff(track),tun=(sf&&sf.tuning)||[64,59,55,50,45,40],n=tun.length;
  st.nStr=n;st.maxFret=Math.max(12,Math.min(24,scanMaxFret(track)+1));st.dots={};
  var W=1000,L=64,R=18,fw=(W-L-R)/st.maxFret,top=26,gap=Math.min(36,200/(n-1||1)),H=top+gap*(n-1)+54;
  var g='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Braço do instrumento"><rect class="wood" x="'+L+'" y="'+(top-14)+'" width="'+(W-L-R)+'" height="'+(gap*(n-1)+28)+'" rx="6"/>';
  for(var k=1;k<=st.maxFret;k++){var x=L+fw*k;g+='<line class="fr" x1="'+x+'" y1="'+(top-14)+'" x2="'+x+'" y2="'+(top+gap*(n-1)+14)+'" stroke-width="2"/>'}
  g+='<line class="nut" x1="'+L+'" y1="'+(top-14)+'" x2="'+L+'" y2="'+(top+gap*(n-1)+14)+'"/>';
  [3,5,7,9,15,17,19,21].forEach(function(m){if(m<=st.maxFret)g+='<circle class="mk" cx="'+(L+fw*(m-.5))+'" cy="'+(top+gap*(n-1)+30)+'" r="5"/>'});
  if(12<=st.maxFret)g+='<circle class="mk" cx="'+(L+fw*11.5-9)+'" cy="'+(top+gap*(n-1)+30)+'" r="5"/><circle class="mk" cx="'+(L+fw*11.5+9)+'" cy="'+(top+gap*(n-1)+30)+'" r="5"/>';
  for(var i=0;i<n;i++){
    var y=top+gap*i;
    g+='<line class="sg" x1="'+(L-18)+'" y1="'+y+'" x2="'+(W-R)+'" y2="'+y+'" stroke-width="'+(1.2+i*(2.6/Math.max(1,n-1)))+'"/><text x="4" y="'+(y+6)+'">'+midiName(tun[i])+'</text>';
  }
  /* pontos: um por corda e casa, criados na hora */
  g+='<g id="tv-dots"></g></svg>';
  var box=$('.tv-neck');if(box){box.innerHTML=g;box._geo={L:L,fw:fw,top:top,gap:gap}}
}
function dotFor(strIdx,fret){
  var box=$('.tv-neck'),g=box&&box.querySelector('#tv-dots');if(!g||!box._geo)return null;
  var k=strIdx+':'+fret;if(st.dots[k])return st.dots[k];
  var geo=box._geo,cx=fret===0?geo.L-30:geo.L+geo.fw*(fret-.5),cy=geo.top+geo.gap*strIdx;
  var ns='http://www.w3.org/2000/svg',el=document.createElementNS(ns,'g');el.setAttribute('class','tv-dot dn');
  var c=document.createElementNS(ns,'circle');c.setAttribute('cx',cx);c.setAttribute('cy',cy);c.setAttribute('r',Math.min(17,geo.gap*0.46));c.setAttribute('fill','#ffb020');
  var t=document.createElementNS(ns,'text');t.setAttribute('x',cx);t.setAttribute('y',cy+6);t.textContent=String(fret);
  el.appendChild(c);el.appendChild(t);g.appendChild(el);st.dots[k]=el;return el;
}
function light(beat){
  Object.keys(st.dots).forEach(function(k){st.dots[k].setAttribute('class','tv-dot dn')});
  if(!beat)return;
  var mark=function(b,cls){if(!b||!b.notes)return;b.notes.forEach(function(n){
    if(n.fret==null||n.fret<0||n.fret>st.maxFret)return;
    var d=dotFor(st.nStr-n.string,n.fret);if(d&&d.getAttribute('class').indexOf(' on')<0)d.setAttribute('class','tv-dot dn '+cls)})};
  mark(beat.nextBeat,'nx');mark(beat,'on');
}
function setInfo(t){var e=$('.tv-info');if(e)e.textContent=t||''}
function syncButtons(){
  var go=$('[data-tv="go"]');if(go){go.disabled=!st.ready;go.textContent=st.playing?'⏸ Pausar':'▶ Tocar'}
  st.el.querySelectorAll('[data-tv-speed]').forEach(function(b){b.setAttribute('aria-pressed',String(+b.dataset.tvSpeed===st.speed))});
  [['metro',st.metro],['count',st.count],['loop',st.loop]].forEach(function(p){var b=$('[data-tv="'+p[0]+'"]');if(b)b.setAttribute('aria-pressed',String(!!p[1]))});
}
function pickTrack(tr){
  st.track=tr;buildNeck(tr);light(null);
  try{st.api.renderTracks([tr])}catch(e){}
  var sc=st.score,chips='';
  if(sc&&sc.tracks.length>1)chips=sc.tracks.map(function(t,i){return '<button type="button" class="chip" data-tv-track="'+i+'" aria-pressed="'+(t===tr)+'">'+esc(t.name||('Faixa '+(i+1)))+'</button>'}).join('');
  var row=$('.tv-tracks');if(row){row.innerHTML=chips;row.hidden=!chips}
}
function onScore(score){
  st.score=score;st.ready=false;
  var tr=null;for(var i=0;i<score.tracks.length;i++){if(isStringed(score.tracks[i])){tr=score.tracks[i];break}}
  var title=(score.title||st.name||'Tablatura')+(score.artist?' · '+score.artist:'');
  var tt=$('.tv-top b');if(tt)tt.textContent=title;
  if(!tr){setInfo('Este arquivo não tem uma faixa de instrumento de cordas.');var s0=score.tracks[0];if(s0){pickTrack(s0)}return}
  pickTrack(tr);setInfo('Carregando o som…');
}
function bind(){
  var api=st.api;
  api.scoreLoaded.on(onScore);
  api.soundFontLoad.on(function(e){if(!st.ready&&e&&e.total)setInfo('Carregando o som… '+Math.round(e.loaded/e.total*100)+'%')});
  api.playerReady.on(function(){st.ready=true;setInfo(st.track?'Toque em Tocar. Toque numa nota da tablatura para começar dali.':'');syncButtons()});
  api.soundFontLoadFailed&&api.soundFontLoadFailed.on(function(){setInfo('Não foi possível carregar o som. A tablatura continua visível.')});
  api.playerStateChanged.on(function(e){st.playing=e.state===1;syncButtons()});
  api.playedBeatChanged.on(function(b){light(b)});
  api.error&&api.error.on(function(e){setInfo('Não foi possível abrir este arquivo.');console.error(e)});
}
function build(){
  css();
  var el=document.getElementById('tabview');
  if(!el){el=document.createElement('div');el.id='tabview';document.body.appendChild(el)}
  st.el=el;el.hidden=false;
  el.innerHTML='<div class="tv-top"><b>Tablatura</b><button type="button" class="btn small" data-tv="close">Fechar</button></div>'+
    '<div class="tv-bar"><button type="button" class="btn small" data-tv="demo">Exemplo</button><button type="button" class="btn small" data-tv="file">Abrir arquivo</button></div>'+
    '<div class="tv-neck"></div><div class="tv-info"></div><div class="tv-tracks tv-row" hidden style="padding:0 14px 8px"></div>'+
    '<div class="tv-score" id="tv-score"><div class="tv-load">Preparando…</div></div>'+
    '<div class="tv-ctl"><div class="tv-row"><button type="button" class="btn primary" data-tv="go" disabled>▶ Tocar</button><button type="button" class="btn" data-tv="stop">⏹ Parar</button></div>'+
    '<div class="tv-lbl">Velocidade</div><div class="tv-row">'+[50,75,100].map(function(v){return '<button type="button" class="chip" data-tv-speed="'+v/100+'" aria-pressed="'+(v===100)+'">'+v+'%</button>'}).join('')+'</div>'+
    '<div class="tv-row"><button type="button" class="chip" data-tv="metro" aria-pressed="false">Metrônomo</button><button type="button" class="chip" data-tv="count" aria-pressed="false">Contagem</button><button type="button" class="chip" data-tv="loop" aria-pressed="false">Repetir</button></div></div>';
  el.onclick=onClick;
}
function onClick(e){
  var t=e.target.closest&&e.target.closest('[data-tv],[data-tv-speed],[data-tv-track]');if(!t)return;
  var api=st.api;
  if(t.dataset.tv==='close'){close();return}
  if(t.dataset.tv==='demo'){loadText(DEMO,'Exemplo');return}
  if(t.dataset.tv==='file'){pickFile();return}
  if(!api)return;
  if(t.dataset.tvSpeed){st.speed=+t.dataset.tvSpeed;api.playbackSpeed=st.speed;syncButtons();return}
  if(t.dataset.tvTrack!=null){var tr=st.score&&st.score.tracks[+t.dataset.tvTrack];if(tr)pickTrack(tr);return}
  if(t.dataset.tv==='go'){api.playPause();return}
  if(t.dataset.tv==='stop'){api.stop();light(null);return}
  if(t.dataset.tv==='metro'){st.metro=!st.metro;api.metronomeVolume=st.metro?1:0;syncButtons();return}
  if(t.dataset.tv==='count'){st.count=!st.count;api.countInVolume=st.count?1:0;syncButtons();return}
  if(t.dataset.tv==='loop'){st.loop=!st.loop;api.isLooping=st.loop;syncButtons();return}
}
function pickFile(){
  var i=document.createElement('input');i.type='file';i.accept='.gp3,.gp4,.gp5,.gpx,.gp,.musicxml,.mxl,.xml,.atex,.tex';
  i.onchange=function(){var f=i.files&&i.files[0];if(!f)return;f.arrayBuffer().then(function(b){loadBuf(b,f.name)})};i.click();
}
function create(){
  if(st.api){try{st.api.destroy()}catch(e){}st.api=null}
  var host=$('#tv-score');host.innerHTML='';
  var at=window.alphaTab,res={staffLineColor:'#6d6a80',barSeparatorColor:'#8a86a0',barNumberColor:'#a9a6b8',mainGlyphColor:'#f0eef6',secondaryGlyphColor:'#a9a6b8',scoreInfoColor:'#f0eef6'};
  var c=new at.Settings();
  var abs=function(p){return new URL(p,location.href).href};c.core.fontDirectory=abs('alphatab/font/');c.core.scriptFile=abs('alphatab/alphaTab.min.js');
  c.display.layoutMode=at.LayoutMode.Page;c.display.staveProfile=at.StaveProfile.Tab;c.display.scale=0.95;
  Object.keys(res).forEach(function(k){c.display.resources[k]=at.model.Color.fromJson(res[k])});
  c.player.enablePlayer=true;c.player.soundFont=abs('alphatab/sonivox.sf3');c.player.scrollElement=host;c.player.scrollMode=at.ScrollMode.Continuous;c.player.enableCursor=true;c.player.enableUserInteraction=true;
  st.api=new at.AlphaTabApi(host,c);
  st.ready=false;st.playing=false;bind();
  st.api.playbackSpeed=st.speed;st.api.metronomeVolume=st.metro?1:0;st.api.countInVolume=st.count?1:0;st.api.isLooping=st.loop;
}
function loadText(tex,name){st.name=name||'';setInfo('Abrindo…');ensure().then(function(){st.api.tex(tex)}).catch(fail)}
function loadBuf(buf,name){st.name=String(name||'').replace(/\.[^.]+$/,'');setInfo('Abrindo…');ensure().then(function(){
  if(/\.(atex|tex)$/i.test(name||'')){st.api.tex(new TextDecoder().decode(buf))}else st.api.load(new Uint8Array(buf))}).catch(fail)}
function fail(){setInfo('Não foi possível abrir a tablatura agora.')}
function ensure(){return loadLib().then(function(){create()})}
function close(){
  if(st.api){try{st.api.destroy()}catch(e){}st.api=null}
  if(st.el){st.el.hidden=true;st.el.innerHTML=''}
  st.score=null;st.track=null;
}
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&st.el&&!st.el.hidden)close()});
window.CE_TAB={
  open:function(o){o=o||{};build();if(o.buf)loadBuf(o.buf,o.name||'');else loadText(DEMO,'Exemplo')},
  close:close,
  isTabFile:function(n){return /\.(gp3|gp4|gp5|gpx|gp|musicxml|mxl|atex)$/i.test(String(n||''))}
};
})();
