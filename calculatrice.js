/* Calculatrice verte « collège » commune aux activités du site (reprise de Cap sur le Brevet).
   Fichier fabriqué par outils/calculatrice_build.py : ne pas modifier à la main.
   Utilisation : Calculatrice.ouvrir(), Calculatrice.fermer(), Calculatrice.basculer(), Calculatrice.sync() ;
   Calculatrice.autorisee = () => booléen (où elle est permise) ; Calculatrice.fab = true pour afficher son bouton flottant. */
(function () {
  "use strict";
  if (window.Calculatrice) return;
  const API = window.Calculatrice = { autorisee: null, fab: false };
  const hote = document.createElement("div");
  hote.id = "calc-site";
  const R = hote.attachShadow({ mode: "open" });
  const $ = q => R.querySelector(q);
  const CHAMPS = 'input:not([type]),input[type=text],input[type=number],input[type=search],input[inputmode],textarea';
  let minuteur = 0;
  function toast(m) { const t = $("#cs-toast"); if (!t) return; t.textContent = m; t.hidden = false; clearTimeout(minuteur); minuteur = setTimeout(() => { t.hidden = true; }, 3200); }
/* ===== V2.5.2 : calculatrice scientifique =====
   Évaluation sécurisée : analyseur récursif (nombres, + − × ÷, ^, %, parenthèses, fonctions) – aucune exécution dynamique de code.
   Affichage uniquement là où elle est autorisée (voir calcAllowed) : jamais dans les automatismes ni en partie 1 du brevet blanc. */
const CALC={open:false,ex:'',pos:0,res:null,err:'',deg:true,sec:false,ans:0,done:false,target:null,fm:'dec',hist:[],hi:0,cat:false,guide:false};
class CalcErr extends Error{}
const calcFn={'sin':'sin','cos':'cos','tan':'tan','sin⁻¹':'asin','cos⁻¹':'acos','tan⁻¹':'atan','ln':'ln','log':'log','√':'sqrt','∛':'cbrt'};
function calcClean(v){if(!isFinite(v))return v;if(Math.abs(v)<1e-12)return 0;return parseFloat(v.toPrecision(12))}
function calcEval(src,deg,ans){
 const s=String(src),tk=[],re=/\s*(?:(\d+(?:[.,]\d*)?|[.,]\d+)|(sin⁻¹|cos⁻¹|tan⁻¹|sin|cos|tan|ln|log|√|∛|Ans|π|e)|([+\-−×÷*\/^%()⁄]))/y;
 let p=0;while(p<s.length){if(!s.slice(p).trim())break;re.lastIndex=p;const m=re.exec(s);if(!m)throw new CalcErr('Erreur de syntaxe');p=re.lastIndex;
  if(m[1]!==undefined)tk.push({t:'n',v:parseFloat(m[1].replace(',','.'))});else if(m[2]!==undefined){const w=m[2];tk.push(calcFn[w]?{t:'f',v:calcFn[w]}:{t:'c',v:w=='π'?Math.PI:w=='e'?Math.E:ans})}else tk.push({t:'o',v:m[3]})}
 let i=0;const pk=()=>tk[i],isO=c=>pk()&&pk().t=='o'&&pk().v==c;
 const toRad=x=>deg?x*Math.PI/180:x,fromRad=x=>deg?x*180/Math.PI:x;
 const fn=(f,x)=>{switch(f){
  case'sin':return Math.sin(toRad(x));
  case'cos':return Math.cos(toRad(x));
  case'tan':{const d=deg?((x%180)+180)%180:((x%Math.PI)+Math.PI)%Math.PI;if(deg?d===90:Math.abs(d-Math.PI/2)<1e-12)throw new CalcErr('Erreur : tan indéfinie');return Math.tan(toRad(x))}
  case'asin':if(x<-1||x>1)throw new CalcErr('Erreur : valeur hors domaine');return fromRad(Math.asin(x));
  case'acos':if(x<-1||x>1)throw new CalcErr('Erreur : valeur hors domaine');return fromRad(Math.acos(x));
  case'atan':return fromRad(Math.atan(x));
  case'ln':if(x<=0)throw new CalcErr('Erreur : ln impossible');return Math.log(x);
  case'log':if(x<=0)throw new CalcErr('Erreur : log impossible');return Math.log10(x);
  case'sqrt':if(x<0)throw new CalcErr('Erreur : racine d’un nombre négatif');return Math.sqrt(x);
  case'cbrt':return Math.cbrt(x)}};
 const starts=t=>t&&(t.t=='n'||t.t=='f'||t.t=='c'||(t.t=='o'&&t.v=='('));
 function expr(){let v=term();for(;;){if(isO('+')){i++;v+=term()}else if(isO('−')||isO('-')){i++;v-=term()}else return v}}
 function term(){let v=unary();for(;;){const t=pk();if(t&&t.t=='o'&&(t.v=='×'||t.v=='*')){i++;v*=unary()}
   else if(t&&t.t=='o'&&(t.v=='÷'||t.v=='/')){i++;const d=unary();if(d===0)throw new CalcErr('Division par 0');v/=d}
   else if(starts(t)){if(t.t=='n'&&tk[i-1]&&tk[i-1].t=='n')throw new CalcErr('Erreur de syntaxe');v*=unary()}/* multiplication implicite : 2π, 3(4+1), (1+2)(3+4) */
   else return v}}
 function unary(){if(isO('−')||isO('-')){i++;return -unary()}if(isO('+')){i++;return unary()}return frac()}
 /* fraction a⁄b : lie plus fort que × et ÷ (comme une fraction écrite en hauteur) */
 function frac(){let v=power();while(isO('⁄')){i++;const d=power();if(d===0)throw new CalcErr('Division par 0');v/=d}return v}
 function power(){let b=post();if(isO('^')){i++;const e=unary();if(b===0&&e<0)throw new CalcErr('Division par 0');const r=Math.pow(b,e);if(isNaN(r))throw new CalcErr('Erreur de calcul');return r}return b}
 function post(){let v=prim();while(isO('%')){i++;v/=100}return v}
 function prim(){const t=pk();if(!t)throw new CalcErr('Calcul incomplet');
  if(t.t=='n'){i++;return t.v}
  if(t.t=='c'){i++;return t.v}
  if(t.t=='f'){i++;if(!isO('('))throw new CalcErr('Erreur de syntaxe');i++;const x=expr();if(isO(')'))i++;else if(i<tk.length)throw new CalcErr('Erreur de syntaxe');return fn(t.v,x)}
  if(t.t=='o'&&t.v=='('){i++;const x=expr();if(isO(')'))i++;else if(i<tk.length)throw new CalcErr('Erreur de syntaxe');return x}
  throw new CalcErr('Erreur de syntaxe')}
 if(!tk.length)throw new CalcErr('Calcul incomplet');
 const r=expr();if(i<tk.length)throw new CalcErr('Erreur de syntaxe');
 if(!isFinite(r)||isNaN(r))throw new CalcErr(Math.abs(r)===Infinity?'Nombre trop grand':'Erreur de calcul');
 return calcClean(r)}
const SUPD={'0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹','-':'⁻'};
function calcFmt(v){if(v===0)return'0';const a=Math.abs(v);if(a>=1e12||a<1e-9){const [m,e]=v.toExponential(9).split('e');return parseFloat(m).toString().replace('.',',')+'×10'+String(parseInt(e,10)).split('').map(c=>SUPD[c]||c).join('')}return String(parseFloat(v.toPrecision(12))).replace('.',',')}
/* fraction irréductible d'un résultat (dénominateur ≤ 9 999), sinon null */
function calcFrac(v){if(!isFinite(v)||Number.isInteger(v))return null;const s=v<0?-1:1,x=Math.abs(v);let h0=0,h1=1,k0=1,k1=0,b=x;for(let n=0;n<25;n++){const a=Math.floor(b),h2=a*h1+h0,k2=a*k1+k0;h0=h1;h1=h2;k0=k1;k1=k2;if(k1>9999)return null;if(Math.abs(x-h1/k1)<=1e-10*Math.max(1,x))return{n:s*h1,d:k1};const f=b-a;if(f<1e-13)return null;b=1/f}return null}
/* touches : g=1 fonctions (6 colonnes), g=2 pavé numérique (5 colonnes) */
const CK_KEYS=[
 {g:1,l:'2nde',a:'sec',c:'k2',al:'Deuxième fonction'},{g:1,l:'DEG',a:'deg',c:'k2',al:'Degrés ou radians'},{g:1,l:'◀',a:'left',c:'kp',al:'Curseur à gauche'},{g:1,l:'▲',a:'up',c:'kp',al:'Calcul précédent'},{g:1,l:'▼',a:'down',c:'kp',al:'Calcul suivant'},{g:1,l:'▶',a:'right',c:'kp',al:'Curseur à droite'},
 {g:1,l:'≡',a:'cat',c:'k2',al:'Catalogue des fonctions'},{g:1,l:'S⇔D',a:'sd',c:'k2',al:'Fraction ou décimal'},{g:1,l:'a⁄b',v:'⁄',c:'kf',al:'Fraction'},{g:1,l:'x²',l2:'x³',v:'^2',v2:'^3',c:'kf',al:'au carré',al2:'au cube'},{g:1,l:'xʸ',v:'^',c:'kf',al:'puissance'},{g:1,l:'1/x',v:'^(−1)',c:'kf',al:'inverse'},
 {g:1,l:'sin',l2:'sin⁻¹',v:'sin(',v2:'sin⁻¹(',c:'kf'},{g:1,l:'cos',l2:'cos⁻¹',v:'cos(',v2:'cos⁻¹(',c:'kf'},{g:1,l:'tan',l2:'tan⁻¹',v:'tan(',v2:'tan⁻¹(',c:'kf'},{g:1,l:'ln',l2:'eˣ',v:'ln(',v2:'e^(',c:'kf'},{g:1,l:'log',l2:'10ˣ',v:'log(',v2:'10^(',c:'kf'},{g:1,l:'√',l2:'∛',v:'√(',v2:'∛(',c:'kf',al:'racine carrée',al2:'racine cubique'},
 {g:1,l:'(',v:'(',c:'kf'},{g:1,l:')',v:')',c:'kf'},{g:1,l:'π',v:'π',c:'kf'},{g:1,l:'e',v:'e',c:'kf'},{g:1,l:'%',v:'%',c:'kf',al:'pourcentage'},{g:1,l:'Ans',v:'Ans',c:'kf',al:'dernier résultat'},
 {g:2,l:'7',v:'7',c:'kn'},{g:2,l:'8',v:'8',c:'kn'},{g:2,l:'9',v:'9',c:'kn'},{g:2,l:'DEL',a:'del',c:'kc',al:'Effacer le signe avant le curseur'},{g:2,l:'AC',a:'ac',c:'kc',al:'Tout effacer'},
 {g:2,l:'4',v:'4',c:'kn'},{g:2,l:'5',v:'5',c:'kn'},{g:2,l:'6',v:'6',c:'kn'},{g:2,l:'×',v:'×',c:'kop',al:'multiplié par'},{g:2,l:'÷',v:'÷',c:'kop',al:'divisé par'},
 {g:2,l:'1',v:'1',c:'kn'},{g:2,l:'2',v:'2',c:'kn'},{g:2,l:'3',v:'3',c:'kn'},{g:2,l:'+',v:'+',c:'kop',al:'plus'},{g:2,l:'−',v:'−',c:'kop',al:'moins'},
 {g:2,l:'0',v:'0',c:'kn'},{g:2,l:',',v:',',c:'kn',al:'virgule'},{g:2,l:'(−)',v:'−',c:'kn',al:'nombre négatif'},{g:2,l:'=',a:'eq',c:'keq wide',al:'égal'}];
/* catalogue : toutes les fonctions, avec une courte explication */
const CALC_CAT=[['Trigonométrie',[['sin','sin(','sinus d’un angle'],['cos','cos(','cosinus d’un angle'],['tan','tan(','tangente d’un angle'],['sin⁻¹','sin⁻¹(','angle dont le sinus est donné'],['cos⁻¹','cos⁻¹(','angle dont le cosinus est donné'],['tan⁻¹','tan⁻¹(','angle dont la tangente est donnée']]],
 ['Puissances et racines',[['x²','^2','carré'],['x³','^3','cube'],['xʸ','^','puissance'],['1/x','^(−1)','inverse'],['√','√(','racine carrée'],['∛','∛(','racine cubique'],['eˣ','e^(','exponentielle'],['10ˣ','10^(','puissance de 10']]],
 ['Logarithmes',[['ln','ln(','logarithme népérien'],['log','log(','logarithme décimal']]],
 ['Constantes et outils',[['π','π','3,14159…'],['e','e','2,71828…'],['Ans','Ans','dernier résultat'],['%','%','divise par 100'],['a⁄b','⁄','fraction']]]];
function calcAllowed(){return typeof API.autorisee==='function'?!!API.autorisee():true}
function calcSync(){const ok=calcAllowed();if(!ok)CALC.open=false;const p=$('#calc'),f=$('#calcFab');if(!p||!f)return;p.hidden=!(ok&&CALC.open);f.hidden=!(API.fab&&ok&&!CALC.open);document.body.classList.toggle('calc-site-open',ok&&CALC.open);if(ok&&CALC.open)calcDraw()}
const calcSeen=()=>{try{return localStorage.getItem('calc_site_guide')==='1'}catch(e){return true}};
function calcToggle(o){if(!calcAllowed())return;CALC.open=o===undefined?!CALC.open:!!o;if(!CALC.open){CALC.cat=false;CALC.guide=false}else if(!calcSeen())CALC.guide=true;calcSync()}
function calcGuide(o){CALC.guide=!!o;if(!o){try{localStorage.setItem('calc_site_guide','1')}catch(e){}}calcDraw()}
const CALC_TOK=/(sin⁻¹\(|cos⁻¹\(|tan⁻¹\(|sin\(|cos\(|tan\(|ln\(|log\(|√\(|∛\(|e\^\(|10\^\(|Ans|[\s\S])$/,CALC_TOK_F=/^(sin⁻¹\(|cos⁻¹\(|tan⁻¹\(|sin\(|cos\(|tan\(|ln\(|log\(|√\(|∛\(|e\^\(|10\^\(|Ans|[\s\S])/;
function calcKeyHtml(x,i){const lab=CALC.sec&&x.l2?x.l2:(x.a=='deg'?(CALC.deg?'DEG':'RAD'):x.l),al=(CALC.sec&&x.al2)||x.al||'',on=(x.a=='sec'&&CALC.sec)?' on':'';return`<button type="button" class="ck ${x.c}${on}" onmousedown="event.preventDefault()" onclick="CalcSite.calcKey(${i})" ${al?`aria-label="${al}"`:''} ${x.a=='sec'?`aria-pressed="${CALC.sec}"`:''}>${lab}</button>`}
function calcKeysDraw(){const k1=$('#calcKeys'),k2=$('#calcKeys2');if(!k1||!k2)return;k1.innerHTML=CK_KEYS.map((x,i)=>x.g==1?calcKeyHtml(x,i):'').join('');k2.innerHTML=CK_KEYS.map((x,i)=>x.g==2?calcKeyHtml(x,i):'').join('')}
const calcEsc=t=>t.replace(/&/g,'&amp;').replace(/</g,'&lt;');
function calcFracHtml(f){return(f.n<0?'−':'')+`<span class="cfr"><i>${Math.abs(f.n)}</i><i>${f.d}</i></span>`}
function calcDraw(){const e=$('#calcEx'),r=$('#calcRes'),m=$('#calcMode'),c=$('#calcCopy');if(!e)return;
 e.innerHTML=CALC.done?(calcEsc(CALC.ex)||' '):(calcEsc(CALC.ex.slice(0,CALC.pos))+'<span class="calc-caret" aria-hidden="true"></span>'+calcEsc(CALC.ex.slice(CALC.pos)));
 const fr=CALC.done&&CALC.res!==null&&CALC.fm=='frac'?calcFrac(CALC.res):null;
 if(CALC.err)r.textContent=CALC.err;else if(CALC.done&&CALC.res!==null)r.innerHTML='= '+(fr?calcFracHtml(fr):calcEsc(calcFmt(CALC.res)));else r.textContent='0';
 r.classList.toggle('bad',!!CALC.err);r.classList.toggle('muted',!CALC.err&&!CALC.done);
 m.textContent=CALC.deg?'DEG':'RAD';$('#calcInd').textContent=(CALC.sec?'2nde ':'')+(fr?'FRAC':'');c.disabled=!(CALC.done&&CALC.res!==null&&!CALC.err);calcKeysDraw();calcCatDraw()}
function calcCatDraw(){const o=$('#calcCat');if(!o)return;o.hidden=!(CALC.cat||CALC.guide);if(!(CALC.cat||CALC.guide)){o.innerHTML='';return}
 if(CALC.guide){o.setAttribute('aria-label','Mode d’emploi');o.innerHTML='<div class="cat-h"><b>Mode d’emploi en 3 étapes</b></div><ol class="cgl"><li><b>Calculer :</b> tape ton calcul puis <b>=</b>. Avec <b>◀ ▶</b> tu corriges au milieu du calcul ; avec <b>▲ ▼</b> tu retrouves tes calculs précédents.</li><li><b>Fractions :</b> la touche <b>a⁄b</b> écrit une fraction (1 a⁄b 2 + 1 a⁄b 3). <b>S⇔D</b> passe de la fraction au décimal, et inversement.</li><li><b>Toutes les fonctions :</b> la touche <b>≡</b> ouvre le catalogue. <b>2nde</b> donne sin⁻¹, cos⁻¹, tan⁻¹, x³, ∛, eˣ et 10ˣ. <b>DEG/RAD</b> change l’unité des angles.</li></ol><button type="button" class="btn c" onclick="CalcSite.calcGuide(false)">J’ai compris</button>';o.setAttribute('role','dialog');return}
 o.setAttribute('aria-label','Catalogue des fonctions');
 o.innerHTML='<div class="cat-h"><b>Catalogue</b><button type="button" class="calc-x" onclick="CalcSite.calcCatToggle(false)" aria-label="Fermer le catalogue">✕</button></div>'+CALC_CAT.map(g=>`<div class="cat-g">${g[0]}</div><div class="cat-l">${g[1].map(x=>`<button type="button" class="cat-b" onmousedown="event.preventDefault()" onclick="CalcSite.calcCatPick(${JSON.stringify(x[1]).replace(/"/g,'&quot;')})"><b>${x[0]}</b><small>${x[2]}</small></button>`).join('')}</div>`).join('')}
function calcCatToggle(o){CALC.cat=o===undefined?!CALC.cat:!!o;calcDraw()}
function calcCatPick(t){calcIns(t);CALC.cat=false;calcDraw()}
function calcIns(t){CALC.err='';const cont=/^(\^|%|×|÷|\+|−|⁄)/.test(t);if(CALC.done){CALC.done=false;CALC.ex=cont?'Ans':'';CALC.pos=CALC.ex.length;CALC.hi=CALC.hist.length}if(CALC.ex.length>150){toast('Calcul trop long : appuie sur AC.');return}
 CALC.pos=Math.max(0,Math.min(CALC.pos,CALC.ex.length));CALC.ex=CALC.ex.slice(0,CALC.pos)+t+CALC.ex.slice(CALC.pos);CALC.pos+=t.length}
function calcDel(){CALC.err='';if(CALC.done){CALC.done=false;CALC.pos=CALC.ex.length}const b=CALC.ex.slice(0,CALC.pos),m=CALC_TOK.exec(b);if(!m)return;CALC.ex=b.slice(0,b.length-m[0].length)+CALC.ex.slice(CALC.pos);CALC.pos-=m[0].length}
function calcEdit(){if(CALC.done){CALC.done=false;CALC.pos=CALC.ex.length}CALC.err=''}
function calcMove(d){calcEdit();if(d<0){const m=CALC_TOK.exec(CALC.ex.slice(0,CALC.pos));if(m)CALC.pos-=m[0].length}else{const m=CALC_TOK_F.exec(CALC.ex.slice(CALC.pos));if(m)CALC.pos+=m[0].length}}
function calcHist(d){const n=CALC.hist.length;if(!n)return;let h=CALC.hi+d;if(h<0)h=0;if(h>n)h=n;CALC.hi=h;CALC.err='';CALC.done=false;CALC.res=null;CALC.ex=h==n?'':CALC.hist[h];CALC.pos=CALC.ex.length}
function calcEq(){if(!CALC.ex.trim())return;try{const v=calcEval(CALC.ex,CALC.deg,CALC.ans);CALC.res=v;CALC.ans=v;CALC.done=true;CALC.err='';CALC.fm=/⁄/.test(CALC.ex)&&calcFrac(v)?'frac':'dec';if(CALC.hist[CALC.hist.length-1]!==CALC.ex){CALC.hist.push(CALC.ex);if(CALC.hist.length>20)CALC.hist.shift()}CALC.hi=CALC.hist.length}catch(e){CALC.res=null;CALC.done=false;CALC.err=e instanceof CalcErr?e.message:'Erreur de calcul'}}
function calcSD(){if(!(CALC.done&&CALC.res!==null)){toast('Fais d’abord un calcul avec =.');return}if(CALC.fm=='frac'){CALC.fm='dec';return}if(calcFrac(CALC.res))CALC.fm='frac';else toast('Ce résultat ne s’écrit pas avec une fraction simple.')}
function calcKey(i){const k=CK_KEYS[i];if(!k||!calcAllowed())return;
 if(k.a=='sec'){CALC.sec=!CALC.sec}else if(k.a=='deg'){CALC.deg=!CALC.deg}else if(k.a=='ac'){CALC.ex='';CALC.pos=0;CALC.res=null;CALC.err='';CALC.done=false;CALC.sec=false;CALC.hi=CALC.hist.length}else if(k.a=='del')calcDel();else if(k.a=='eq')calcEq();
 else if(k.a=='left')calcMove(-1);else if(k.a=='right')calcMove(1);else if(k.a=='up')calcHist(-1);else if(k.a=='down')calcHist(1);else if(k.a=='sd')calcSD();else if(k.a=='cat'){CALC.cat=!CALC.cat}
 else{calcIns(CALC.sec&&k.v2?k.v2:k.v);if(CALC.sec&&k.v2)CALC.sec=false}
 calcDraw()}
/* Recopie le résultat dans le champ de réponse (le dernier champ sélectionné, ou le seul champ disponible) sans valider l’exercice */
function calcCopy(){if(!(CALC.done&&CALC.res!==null&&!CALC.err))return;
 let el=CALC.target;if(!el||!document.body.contains(el)||el.disabled||el.readOnly||!el.offsetParent)el=null;
 const c=[...document.querySelectorAll(CHAMPS)].filter(x=>!x.disabled&&!x.readOnly&&x.offsetParent);
 if(!el){if(c.length===1)el=c[0];else if(!c.length){toast('Il n’y a pas de champ de réponse à remplir pour le moment.');return}else{toast('Touche d’abord le champ de réponse, puis recopie le résultat.');return}}
 const v=String(CALC.res).replace('.',',');const set=Object.getOwnPropertyDescriptor(el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set;set.call(el,v);
 el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));el.focus();toast('Résultat recopié : vérifie, puis valide toi-même ta réponse.')}
document.addEventListener('focusin',e=>{const t=e.target;if(t&&t.matches&&t.matches(CHAMPS))CALC.target=t});

/* Calculatrice déplaçable (souris et tactile), sans déclencher de touche */
(function(){let d=null;const el=()=>R.getElementById('calc');
 R.addEventListener('pointerdown',e=>{const g=e.target.closest&&e.target.closest('.calc-grip');if(!g)return;const c=el(),r=c.getBoundingClientRect();c.style.right='auto';c.style.bottom='auto';c.style.height='auto';c.style.maxHeight='calc(100vh - 12px)';c.style.left=r.left+'px';c.style.top=r.top+'px';d={dx:e.clientX-r.left,dy:e.clientY-r.top,id:e.pointerId};try{g.setPointerCapture(e.pointerId)}catch(_){}e.preventDefault()});
 document.addEventListener('pointermove',e=>{if(!d||e.pointerId!==d.id)return;const c=el(),w=c.offsetWidth;c.style.left=Math.max(-(w-90),Math.min(innerWidth-90,e.clientX-d.dx))+'px';c.style.top=Math.max(0,Math.min(innerHeight-60,e.clientY-d.dy))+'px'});
 ['pointerup','pointercancel'].forEach(t=>document.addEventListener(t,()=>{d=null}));
 window.addEventListener('resize',()=>{const c=el();if(!c||!c.style.left)return;c.style.left=Math.max(-(c.offsetWidth-90),Math.min(innerWidth-90,parseFloat(c.style.left)||0))+'px';c.style.top=Math.max(0,Math.min(innerHeight-60,parseFloat(c.style.top)||0))+'px'})})();
function calcReset(){const c=R.getElementById('calc');if(c)['left','top','right','bottom','height','maxHeight'].forEach(p=>c.style[p]='')}



  R.innerHTML = `<style>.calc-fab{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:30;min-height:52px;padding:10px 20px;border:0;border-radius:99px;background:#23324d;color:#fff;font:700 1rem inherit;font-family:inherit;cursor:pointer;box-shadow:0 8px 20px rgba(35,50,77,.3)}
.calc{position:fixed;z-index:31;right:0;top:0;bottom:0;width:340px;max-width:100%;box-sizing:border-box;overflow-y:auto;padding:12px 12px calc(12px + env(safe-area-inset-bottom,0px));background:#f5f8ff;color:#23324d;border-left:1px solid #cbd7ea;box-shadow:-8px 0 24px rgba(35,50,77,.14)}
.calc[hidden],.calc-fab[hidden]{display:none}
.calc-head{display:flex;align-items:center;gap:8px;margin-bottom:8px}
.calc-head b{flex:1}
.calc-mode{padding:2px 10px;border-radius:99px;background:#e5f1ff;font-size:.8rem;font-weight:800}
.calc-x{min-width:44px;min-height:44px;border:0;border-radius:12px;background:#edf2fa;color:#23324d;font-size:1.1rem;cursor:pointer}
.calc-screen{background:#fff;border:2px solid #23324d;border-radius:14px;padding:8px 12px;min-height:76px;text-align:right;overflow:hidden}
.calc-ex{font-size:1rem;color:#435674;word-break:break-all;min-height:1.4em}
.calc-res{font-size:1.7rem;font-weight:800;word-break:break-all}
.calc-res.muted{color:#9ca6b4}
.calc-res.bad{color:#c0341f;font-size:1.1rem}
.calc-keys{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin:10px 0}
.ck{min-height:46px;padding:4px 2px;border:0;border-radius:12px;font:700 1rem inherit;font-family:inherit;cursor:pointer;background:#edf2fa;color:#23324d;box-shadow:0 2px 0 rgba(35,50,77,.15)}
.ck:active{transform:translateY(1px)}
.ck.kn{background:#fff;border:1px solid #cbd7ea}
.ck.kop{background:#477bd1;color:#fff}
.ck.kf{background:#e5f1ff}
.ck.kc{background:#ef8d78;color:#fff}
.ck.k2{background:#dfe6f3;font-size:.85rem}
.ck.k2.on{background:#fff0c9;color:#73551f;box-shadow:inset 0 0 0 2px #d59b3f}
.ck.keq{background:#23324d;color:#fff}
.calc-copy{width:100%}
.calc-copy:disabled{opacity:.45;cursor:default}
.calc-help{display:block;margin-top:6px;color:#5a7380}
.calc-grip{flex:1;touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none;padding:8px 6px;border-radius:10px;background:#edf2fa;color:#23324d;font-size:.78rem;font-weight:800;text-align:center}
.calc-grip:active{cursor:grabbing}
.calc{background:#4a4a4c;color:#f2f2f2;border-left:0;box-shadow:-8px 0 24px rgba(0,0,0,.3)}
.calc-head b{letter-spacing:1.5px;font-size:.85rem}
.calc-mode{background:#f0a23a;color:#2b2b2b}
.calc-x,.calc-grip{background:#2e2e30;color:#f2f2f2}
.calc-screen{background:#dfe5d8;border:4px solid #202022;border-radius:10px;font-family:Consolas,Menlo,"Courier New",monospace;color:#1c1f1a;box-shadow:inset 0 0 0 2px #b8c0b0}
.calc-ex{color:#3a3f36}
.calc-res.muted{color:#8a9285}
.calc-res.bad{color:#9c2a1a}
.ck{background:#2e2e30;color:#f2f2f2;border-radius:14px;box-shadow:0 3px 0 #161618}
.ck.kn{background:#2e2e30;border:0;color:#fff;font-size:1.1rem}
.ck.kop{background:#2e2e30;color:#fff;font-size:1.2rem}
.ck.kf,.ck.k2,.ck.kc{background:#2e2e30;color:#f0a23a}
.ck.k2.on{background:#f0a23a;color:#2b2b2b;box-shadow:0 3px 0 #161618}
.ck.keq{background:#f0a23a;color:#2b2b2b}
.calc-help{color:#d4d4d6}
.calc-fab{background:#2e2e30;color:#f0a23a;border:2px solid #f0a23a}
@media(max-width:699px){.calc{border-top:0}}
@media(min-width:700px){.calc{bottom:auto;height:auto;max-height:100vh;border-radius:0 0 0 18px}}
#calc.calc{background:linear-gradient(180deg,#1f7a63,#165a49);color:#f3f8f5;border:0;box-shadow:-8px 0 24px rgba(0,0,0,.32);font-family:inherit}
#calc .calc-head b{letter-spacing:.5px;font-size:.9rem;color:#fff}
#calc .calc-x,#calc .calc-grip{background:#0f3f33;color:#e9f6f0}
#calc .calc-screen{position:relative;background:#d8e4cf;border:4px solid #0e2b24;border-radius:10px;font-family:Consolas,Menlo,"Courier New",monospace;color:#16201a;box-shadow:inset 0 0 0 2px #b4c4a8;padding:4px 12px 8px;min-height:92px}
#calc .calc-st{display:flex;justify-content:space-between;font-size:.7rem;font-weight:800;color:#33493c;min-height:1.1em}
#calc .calc-mode{background:none;color:#33493c;padding:0;border-radius:0;font-size:.7rem}
#calc .calc-ex{text-align:left;color:#26352c;font-size:1.05rem;min-height:1.5em;word-break:break-all}
#calc .calc-res{font-size:1.7rem;font-weight:800;text-align:right}
#calc .calc-res.muted{color:#8da08a}
#calc .calc-res.bad{color:#9c2a1a;font-size:1.05rem}
.calc-caret{display:inline-block;width:2px;height:1.1em;margin:0 -1px;vertical-align:text-bottom;background:#16201a;animation:ccb 1s steps(2,start) infinite}
@media(prefers-reduced-motion:reduce){.calc-caret{animation:none}}
.cfr{display:inline-flex;flex-direction:column;align-items:center;vertical-align:middle;margin:0 3px;font-size:.9em;line-height:1.1}
.cfr i{font-style:normal;padding:0 3px}
.cfr i:first-child{border-bottom:2px solid currentColor}
#calc .calc-keys{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px;margin:10px 0 6px}
#calc .calc-keys.n5{grid-template-columns:repeat(5,minmax(0,1fr));margin-top:6px}
#calc .ck{min-height:42px;padding:2px;border:0;border-radius:11px;font:700 .98rem inherit;font-family:inherit;cursor:pointer;box-shadow:0 3px 0 rgba(0,0,0,.35);background:#2d4a42;color:#eaf7f1}
#calc .ck:active{transform:translateY(2px);box-shadow:0 1px 0 rgba(0,0,0,.35)}
#calc .ck.kf{background:#2d4a42;color:#eaf7f1;font-size:.9rem}
#calc .ck.k2{background:#e9b949;color:#2b2208;font-size:.82rem}
#calc .ck.k2.on{background:#fff;color:#7a4a00;box-shadow:inset 0 0 0 3px #e9b949,0 3px 0 rgba(0,0,0,.35)}
#calc .ck.kp{background:#0f3f33;color:#fff}
#calc .ck.kn{background:#f4f1e4;color:#14231d;font-size:1.15rem;box-shadow:0 3px 0 #9aa08f}
#calc .ck.kop{background:#cfe2d9;color:#14231d;font-size:1.2rem;box-shadow:0 3px 0 #86a597}
#calc .ck.kc{background:#e2764f;color:#fff}
#calc .ck.keq{background:#f2a33a;color:#2b2208;font-size:1.3rem}
#calc .ck.wide{grid-column:span 2}
#calc .calc-help{color:#d6efe5;font-size:.75rem}
#calc .calc-copy{background:#0f3f33;color:#fff;box-shadow:none}
.calc-cat{position:absolute;left:8px;right:8px;top:54px;bottom:8px;overflow:auto;z-index:3;background:#f4f8f5;color:#14231d;border:3px solid #0e2b24;border-radius:12px;padding:8px}
.calc-cat[hidden]{display:none}
.calc{position:fixed}
.cat-h{display:flex;justify-content:space-between;align-items:center;margin-bottom:4px}
.calc-cat .calc-x{background:#e9efe9;color:#14231d}
.cat-g{font-weight:800;font-size:.8rem;color:#165a49;margin:8px 0 4px}
.cat-l{display:grid;grid-template-columns:repeat(2,1fr);gap:6px}
.cat-b{display:flex;flex-direction:column;align-items:flex-start;text-align:left;border:1px solid #b6c9bd;border-radius:10px;background:#fff;color:#14231d;padding:6px 8px;min-height:44px;cursor:pointer;font-family:inherit}
.cat-b small{color:#476055;font-size:.7rem}
#calcFab.calc-fab{background:#1f7a63;color:#fff;border:2px solid #0e2b24}
@media(max-width:699px){#calc.calc{border-top:0}#calc .ck{min-height:38px}.calc-cat{top:44px}}
.cgl{padding-left:20px;font-size:.88rem;line-height:1.4}
.cgl li{margin:8px 0}
@keyframes ccb{50%{opacity:0}}
:host{all:initial;font-family:'Poppins',system-ui,-apple-system,'Segoe UI',sans-serif;font-size:16px;line-height:1.35}
#calc.calc{z-index:2147481000;font-size:16px}
.calc-fab{z-index:2147481000}
.btn{min-height:44px;padding:10px 16px;border-radius:13px;border:0;font:700 1rem inherit;font-family:inherit;cursor:pointer}
.btn.c{background:#ef8d78;color:#fff}
b{font-weight:800}
button{font-family:inherit}
#cs-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147481001;background:#14231d;color:#fff;padding:10px 16px;border-radius:12px;font-size:.9rem;max-width:min(520px,90vw);box-shadow:0 6px 20px rgba(0,0,0,.25)}
#cs-toast[hidden]{display:none}
</style><aside id="calc" class="calc" hidden aria-label="Calculatrice scientifique"><div class="calc-head"><b>🧮 Calculatrice</b><span class="calc-grip" role="button" tabindex="0" aria-label="Déplacer la calculatrice" title="Glisse pour déplacer">⠿ Déplacer</span><button type="button" class="calc-x" onclick="CalcSite.calcReset()" aria-label="Replacer la calculatrice" title="Replacer">⌖</button><button type="button" class="calc-x" onclick="CalcSite.calcGuide(true)" aria-label="Mode d’emploi" title="Mode d’emploi">?</button><button type="button" class="calc-x" onclick="CalcSite.calcToggle(false)" aria-label="Fermer la calculatrice">✕</button></div><div class="calc-screen"><div class="calc-st"><span class="calc-mode" id="calcMode">DEG</span><span id="calcInd" class="calc-ind"></span></div><div class="calc-ex" id="calcEx"> </div><div class="calc-res muted" id="calcRes" aria-live="polite">0</div></div><div class="calc-keys" id="calcKeys"></div><div class="calc-keys n5" id="calcKeys2"></div><div class="calc-cat" id="calcCat" hidden role="dialog" aria-label="Catalogue des fonctions"></div><button type="button" class="btn c calc-copy" id="calcCopy" onclick="CalcSite.calcCopy()" disabled>Recopier le résultat dans ma réponse</button><small class="calc-help">Le « % » divise par 100 : pour 20 % de 150, tape 150 × 20 %. Touche ≡ : catalogue des fonctions.</small></aside><button type="button" id="calcFab" class="calc-fab" onclick="CalcSite.calcToggle(true)" hidden>🧮 Calculatrice</button><div id="cs-toast" role="status" aria-live="polite" hidden></div>`;
  const pose = () => { if (!hote.isConnected) document.body.appendChild(hote); calcSync(); };
  if (document.body) pose(); else document.addEventListener("DOMContentLoaded", pose);
  const st = document.createElement("style");
  st.textContent = "@media(min-width:700px){body.calc-site-open{padding-right:340px!important}}@media print{#calc-site{display:none!important}}";
  (document.head || document.documentElement).appendChild(st);
  window.CalcSite = { calcKey, calcToggle, calcReset, calcGuide, calcCatToggle, calcCatPick, calcCopy };
  Object.assign(API, {
    ouvrir() { calcToggle(true); },
    fermer() { CALC.open = false; CALC.cat = false; CALC.guide = false; calcSync(); },
    basculer() { calcToggle(!CALC.open); },
    sync: calcSync,
    estOuverte: () => !!CALC.open,
  });
})();
