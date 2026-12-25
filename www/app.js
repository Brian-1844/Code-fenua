/* Code Fenua : écrans, quiz, progression et mise à jour. */
const VERSION = '1.0.0', DEPOT = 'Brian-1844/code-fenua';
const URL_BANQUE = `https://raw.githubusercontent.com/${DEPOT}/main/www/data/banque.json`;
const $ = s => document.querySelector(s), vueEl = $('#vue'), ileEl = $('#ile');
const h = t => String(t===undefined||t===null?'':t).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mem = { lire(k,d) { try { const v = localStorage.getItem('cf-'+k); return v ? JSON.parse(v) : d; } catch(e) { return d; } }, ecrire(k,v) { try { localStorage.setItem('cf-'+k, JSON.stringify(v)); return true; } catch(e) { return false; } } };
let prog = mem.lire('prog', {}), reg = Object.assign({grand:false,nuit:false,humour:true,auto:true}, mem.lire('reg', {})), examens = mem.lire('examens', []);
let BQ, PAN = {}, ecran = 'route', quiz = null, minuteur = 0, dernierTexte = '';
const JOUR = 864e5, natif = !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
const melange = a => { a = a.slice(); for (let i=a.length-1;i>0;i--) { const j = Math.floor(Math.random()*(i+1)); [a[i],a[j]] = [a[j],a[i]]; } return a; };
const srcPan = id => PAN[id] ? 'data:image/svg+xml,'+encodeURIComponent(PAN[id].svg) : '';
const imgPan = (id, alt) => `<img src="${srcPan(id)}" alt="${h(alt===undefined?(PAN[id]||{}).n:alt)}">`;
const IC = {route:'<path d="M9 3 5 21M15 3l4 18M12 4v3M12 11v3M12 18v3"/>',examen:'<path d="M5 3h14v18H5zM9 9l2 2 4-4M9 16h6"/>',panneaux:'<path d="M12 3 21 12l-9 9-9-9zM12 8v5M12 16v.1"/>',simuler:'<path d="M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v3M17 16v3"/>',loupe:'<circle cx="10.500" cy="10.500" r="6.500"/><path d="m15.500 15.500 5 5"/>',reglages:'<path d="M4 7h10M18 7h2M4 17h2M10 17h10M16 4v6M8 14v6"/>',retour:'<path d="M15 5 8 12l7 7"/>',son:'<path d="M4 9v6h4l5 4V5L8 9zM16 9q2 3 0 6M19 6q4 6 0 12"/>'};
const ic = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;
const POULE = '<svg viewBox="-64 -66 128 128" aria-hidden="true"><path d="M-46 0C-60-22-56-42-44-50C-40-30-30-22-12-18C4-20 14-32 18-46C34-50 44-40 42-26C40 10 24 38-6 38C-28 38-40 20-46 0Z" fill="#a4481f"/><path d="M-30-4C-14-12 6-8 10 4C0 16-20 14-30-4Z" fill="#d57a3f"/><path d="M16-46C14-58 22-60 25-52C28-62 37-59 36-50C42-54 46-46 41-40Z" fill="#e0243c"/><path d="M42-34 56-28 42-22Z" fill="#ffb02e"/><circle cx="32" cy="-34" r="4.500" fill="#fff"/><circle cx="33" cy="-34" r="2" fill="#111"/><path d="M-6 38V56M10 34V56M-12 56H0M4 56H16" stroke="#ffb02e" stroke-width="6" stroke-linecap="round"/></svg>';
/* humour léger : jamais sur l'alcool, les accidents ou les usagers fragiles */
const HUMOUR = {ok:['Bien vu. Même les poules du quartier traversent rassurées.','Exact. Même tonton serait d\'accord, et pourtant il n\'est jamais d\'accord.','Parfait. Tu conduis mieux que ton cousin, mais ne lui dis pas.','Juste. L\'inspecteur a levé un sourcil : c\'est bon signe.','Oui ! Le klaxon peut rester au repos.'],};
const SERIEUX = ['con','sec','usa','veh','vit'];
let proverbe = '';

/* ---- son ---- */
const voixWeb = 'speechSynthesis' in window, voixNative = () => natif && Capacitor.Plugins && Capacitor.Plugins.TextToSpeech;
function dire(t) { try { if (voixNative()) { voixNative().stop().catch(()=>{}).then(() => voixNative().speak({text:t,lang:'fr-FR',rate:.95}).catch(()=>{})); return; } speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'fr-FR'; u.rate = .95; speechSynthesis.speak(u); } catch(e) {} }
function taire() { try { voixNative() ? voixNative().stop().catch(()=>{}) : voixWeb && speechSynthesis.cancel(); } catch(e) {} }
const boutonSon = () => voixWeb || voixNative() ? `<button class="ic" data-a="son" aria-label="Écouter">${ic('son')}</button>` : '';

/* ---- banque ---- */
const sceneOk = s => { const n = x => x===undefined || Number.isFinite(x); return s===undefined || ['croix','Td','Tg','droite','rond'].includes(s.r) && [s.vit,s.ego,s.ex,s.cz,s.zebra].every(n) && (s.v===undefined ? !s.fleches : s.v.every(v => typeof v.t==='string' && (v.f===undefined || 'SENW'.includes(v.f)) && [v.d,v.x,v.z,v.a,v.dir].every(n))); };
const blocOk = c => c && (!c.t || c.t.length>0 && c.t.every(Array.isArray)) && ['l','e','i','b'].every(k => !c[k] || Array.isArray(c[k])) && (!c.b || c.b.every(x => Number.isFinite(x[1]) && Number.isFinite(x[2])));
function banqueValable(b) {
  try { return Number.isInteger(b.version) && b.themes.length>0 && b.questions.length>20 && b.themes.every(t => /^[a-z]{3}$/.test(t.id) && t.n && Array.isArray(t.fiches))
    && b.questions.every(q => /^[a-z0-9-]+$/i.test(q.id) && typeof q.q==='string' && b.themes.some(t => t.id===q.t) && 'CFM'.includes(q.o) && q.r.length>1 && q.b.length>0 && q.b.every(i => q.r[i]!==undefined))
    && b.themes.every(t => b.questions.some(q => q.t===t.id) && t.fiches.every(f => f && (!f.i || Array.isArray(f.i)))) && b.questions.every(q => sceneOk(q.s)) && (b.techniques||[]).every(f => f.blocs.every(blocOk)) && (b.proverbes||[]).every(p => typeof p==='string') && b.panneaux.every(p => /^[\w-]+$/.test(p.id) && p.svg.startsWith('<svg')) && (b.techniques||[]).every(f => /^[\w-]+$/.test(f.id) && f.n && Array.isArray(f.blocs)) && (b.lexique||[]).every(x => x.length===2) && b.sources.every(s => /^https:\/\//.test(s.u)); } catch(e) { return false; }
}
function prendre(b) { BQ = b; PAN = {}; b.panneaux.forEach(p => PAN[p.id] = p); Scene3.signes = srcPan; const l = b.proverbes||[]; if (!proverbe && l.length) proverbe = l[Math.floor(Math.random()*l.length)]; }
const PROCHES = [['A2b','C27','A2a'],['A13b','C20a','B22b'],['AB1','AB2'],['B31','B33','B34'],['B0','B7b','B1'],['A13a','A13b']];
const nomsProches = (a,b) => PROCHES.some(g => g.includes(a) && g.includes(b)) || a.slice(0,3)===b.slice(0,3) && /^B(14|21)/.test(a);
function questionPanneau(id, inverse) {
  const p = PAN[id], l = BQ.panneaux.filter(x => x.id!==id && !nomsProches(id,x.id)), meme = melange(l.filter(x => x.f===p.f)), autre = melange(l.filter(x => x.f!==p.f && x.f!=='voyant')), c = (p.f==='voyant' ? meme : meme.slice(0,2)).concat(autre).slice(0,3);
  return inverse ? {id:'R-'+id, t:'sig', o:'C', q:`Quel ${p.f==='voyant'?'voyant':'panneau'} signifie : «\u00a0${p.n}\u00a0» ?`, r:[id].concat(c.map(x=>x.id)), b:[0], img:1, e:p.d||p.n} : {id:'P-'+id, t:'sig', o:'C', q:p.f==='voyant'?'Que signifie ce voyant ?':'Que signifie ce panneau ?', r:[p.n].concat(c.map(x=>x.n)), b:[0], p:id, e:p.d||p.n};
}
const su = id => (prog[id]||{}).s||0;
const maitrise = t => { const l = BQ.questions.filter(q => q.t===t); return Math.round(100*l.reduce((n,q) => n+Math.min(2,su(q.id))/2, 0)/l.length); };
const vues = t => BQ.questions.filter(q => q.t===t && prog[q.id]).length;
function noter(id, bon) { const p = prog[id] || {s:0,n:0}; const du = !p.d || p.d<=Date.now(); p.n++; if (bon && !du) { prog[id] = p; mem.ecrire('prog',prog); return; } p.s = bon ? Math.min(5,p.s+1) : 0; p.d = Date.now()+(bon ? [0,1,3,7,15,30][p.s]*JOUR : 0); prog[id] = p; mem.ecrire('prog',prog); }
const aRevoir = () => BQ.questions.concat(BQ.panneaux.map(p => ({id:'P-'+p.id,pan:p.id}))).filter(q => prog[q.id] && prog[q.id].d<=Date.now());

/* ---- navigation ---- */
const MENU = [['route','Route'],['examen','Examen'],['panneaux','Fiches'],['simuler','Simuler'],['reglages','Options']];
function menu() { $('#menu').innerHTML = MENU.map(([k,n]) => `<button data-m="${k}" ${k===ecran?'aria-current="page"':''}>${ic(k)}${n}</button>`).join(''); }
function montrer(html, garde) { Scene3.arreter(); taire(); clearInterval(minuteur); if (ecran!=='route') ileEl.hidden = true; vueEl.innerHTML = html; document.body.classList.toggle('plein', ecran==='quiz'); vueEl.querySelectorAll('.haut').forEach(e => e.classList.toggle('barre', e.firstElementChild.matches('.ic'))); if (!garde) { scrollTo(0,0); vueEl.focus({preventScroll:true}); } }
function aller(k) { quiz = null; ecran = k; menu(); ({route:pRoute,examen:pExamen,panneaux:pPanneaux,simuler:pSimuler,reglages:pReglages})[k](); }
const entete = (t, retour) => `<div class="haut">${retour?`<button class="ic" data-a="${retour}" aria-label="Retour">${ic('retour')}</button>`:''}<h1>${h(t)}</h1></div>`;

/* ---- accueil : le tour de l'île ---- */
const LIEUX = [[95,64],[62,84],[45,122],[52,166],[92,205],[148,221],[226,216],[246,162],[232,106],[182,58],[137,45]];
const blocProverbe = () => reg.humour && proverbe ? `<button class="prov" data-a="proverbe" aria-label="Proverbe de la poule : ${h(proverbe)} Toucher pour un autre">${POULE}<span>${h(proverbe)}</span></button>` : '';
function autreProverbe() { const l = (BQ.proverbes||[]).filter(p => p!==proverbe); if (l.length) proverbe = l[Math.floor(Math.random()*l.length)]; }
function pRoute() {
  const T = BQ.themes, m = T.map(t => maitrise(t.id)), k = Math.max(0, m.findIndex(x => x<80)), fini = m.every(x => x>=80), tot = Math.round(m.reduce((a,b)=>a+b,0)/m.length), rev = aRevoir().length;
  const P = i => LIEUX[i%LIEUX.length], c = P(k);
  montrer(`<div class="suite"><button class="pan va" data-a="etape" data-t="${T[k].id}">${fini?'Refaire un tour':tot?'Continuer : '+h(T[k].n):'Démarrer : '+h(T[k].n)}</button>
   ${rev?`<button class="pan blanc" data-a="revoir" style="margin-top:10px">Revoir mes erreurs et rappels (${rev})</button>`:''}<button class="lien" data-a="mini" style="width:100%">Juste 3 questions, 1 minute</button><div class="rang" style="margin-top:10px"><button class="pan blanc" data-a="chercher">Chercher un mot</button><button class="pan blanc" data-a="techniques">Fiches techniques</button></div></div>
   ${blocProverbe()}<h2>Les ${T.length} étapes</h2><ol class="itin">${T.map((t,i) => `<li class="${m[i]>=80?'fait':i===k?'ici':''}"><button data-a="etape" data-t="${t.id}"><span class="km">${i+1}</span><b>${h(t.n)}</b><small>${h(t.lieu)}, ${vues(t.id)} vues sur ${BQ.questions.filter(q=>q.t===t.id).length}</small><i>${m[i]?m[i]+' %':''}</i></button></li>`).join('')}</ol>`);
  ileEl.innerHTML = `<div class="large"><div><h1>Code Fenua</h1><p>Prochain arrêt : ${h(T[k].lieu)}</p></div><b style="font:700 2.1rem/1 var(--titre);white-space:nowrap">${tot} %</b></div>
  <svg viewBox="0 0 360 290" role="group" aria-label="Carte des étapes"><g fill="#3fb9bd"><ellipse cx="148" cy="135" rx="138" ry="118"/><ellipse cx="284" cy="240" rx="74" ry="50"/></g><path d="M95 36C130 14 200 24 238 70 274 112 276 178 250 214 262 206 300 196 326 214 350 232 338 262 306 270 272 278 246 262 238 238 200 254 130 256 84 232 30 204 10 140 34 88 48 58 70 48 95 36Z" fill="#2f8f56"/><path d="M84 168 112 118 128 134 152 88 176 130 190 116 216 168Z" fill="#247446"/><path d="M152 88 176 130 190 116 216 168H168L158 132Z" fill="#1b5c37"/><path d="M262 252 280 222 290 234 300 220 320 252Z" fill="#247446"/>
  <path d="M${LIEUX.map(p=>p.join(' ')).join('L')}Z" fill="none" stroke="#33373c" stroke-width="13" stroke-linejoin="round"/><path d="M${LIEUX.map(p=>p.join(' ')).join('L')}Z" fill="none" stroke="#fff" stroke-width="1.600" stroke-dasharray="7 6" stroke-linejoin="round"/>
  ${T.map((t,i) => { const [x,y] = P(i), r = 15, L = 2*Math.PI*r; return `<g class="borne" data-a="etape" data-t="${t.id}" tabindex="0" role="button" aria-label="${h(t.lieu)} : ${h(t.n)}, ${m[i]} %"><circle cx="${x}" cy="${y}" r="24" fill="transparent"/><circle cx="${x}" cy="${y}" r="${r}" fill="${m[i]>=80?'#ffc800':'#fff'}"/><circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#c8102e" stroke-width="4" stroke-dasharray="${L*m[i]/100} ${L}" transform="rotate(-90 ${x} ${y})"/><text x="${x}" y="${y+5.5}" text-anchor="middle" font-size="16" font-weight="700" fill="#14202a">${i+1}</text></g>`; }).join('')}
  <g transform="translate(${c[0]+(148-c[0])*36/Math.hypot(148-c[0],135-c[1])} ${c[1]+(135-c[1])*36/Math.hypot(148-c[0],135-c[1])}) scale(${c[1]>150?.34:-.34} .34)" pointer-events="none"><path d="M-62 12V-8Q-60-18-46-19L-28-20-12-38Q-8-42 0-42H24Q31-42 35-36L44-21 56-16Q62-13 62-4V12Z" fill="#ffc800" stroke="#14202a" stroke-width="5"/><path d="M-20-20-7-35H8V-20ZM14-20V-35H25L34-20Z" fill="#17323d"/><circle cx="-34" cy="12" r="13" fill="#17191b" stroke="#fff" stroke-width="4"/><circle cx="34" cy="12" r="13" fill="#17191b" stroke="#fff" stroke-width="4"/></g></svg>`;
  ileEl.hidden = false;
}
function pEtape(id) {
  ecran = 'etape'; const t = BQ.themes.find(x => x.id===id), n = BQ.questions.filter(q => q.t===id).length, m = maitrise(id);
  dernierTexte = t.fiches.map(f => f.h+'. '+f.p).join(' '); montrer(`<div class="haut"><button class="ic" data-a="route" aria-label="Retour">${ic('retour')}</button><h1>${h(t.n)}</h1>${boutonSon()}</div><p>${m} % parcouru, ${vues(id)} questions vues sur ${n}. Une question compte à moitié la première fois, puis entièrement quand tu la réussis encore un autre jour.</p><div class="jauge"><i style="width:${m}%"></i></div>
  ${t.fiches.map(f => `<section class="fiche"><h2>${h(f.h)}</h2><p>${h(f.p)}</p>${f.i?`<div class="minis">${f.i.filter(x=>PAN[x]).map(x=>imgPan(x)).join('')}</div>`:''}</section>`).join('')}
  <div class="bas"><button class="pan va" data-a="lancer" data-t="${id}">S'entraîner (${Math.min(10,n)} questions)</button></div>`);
}

/* ---- quiz ---- */
function lancer(liste, opt) { quiz = Object.assign({l:liste.map(q => ({q, ordre:q.r.length===2 ? [0,1] : melange(q.r.map((_,i)=>i)), choix:[]})), i:0, fait:false}, opt); ecran = 'quiz'; pQuestion(); }
function entrainer(t) { const l = melange(BQ.questions.filter(q => q.t===t)).sort((a,b) => su(a.id)-su(b.id)).slice(0,10); lancer(melange(l), {titre:BQ.themes.find(x=>x.id===t).n, retour:t}); }
function revoir() { const l = melange(aRevoir()).slice(0,15).map(q => q.pan ? questionPanneau(q.pan) : q); if (l.length) lancer(l, {titre:'À revoir'}); }
function examen() {
  const M = melange(BQ.questions.filter(q => q.o==='M')).slice(0,5), signes = melange(BQ.panneaux.filter(p => p.f!=='voyant').map(p => p.id).filter(id => !/^(C207|A7)$/.test(id))).slice(0,6).map(id => questionPanneau(id)), reste = [];
  const th = BQ.themes.map(t => melange(BQ.questions.filter(q => q.t===t.id && q.o!=='M'))); for (let i=0; reste.length<40-5-signes.length && i<40; i++) for (const l of th) if (l[i] && reste.length<40-5-signes.length) reste.push(l[i]);
  lancer(melange(M.concat(signes,reste)), {titre:'Examen blanc', examen:true, fin:Date.now()+40*6e4});
}
const ORIG = {F:'Règle ou usage du fenua', M:'Règle de métropole, à connaître pour l\'examen', C:'Règle générale'};
const BORD = (v,c) => { const a = Math.PI*(1-Math.min(v,130)/130), P = (r,t) => `${(122+r*Math.cos(t)).toFixed(1)} ${(50-r*.62*Math.sin(t)).toFixed(1)}`, F = 'text-anchor="middle" fill="#fff" font-weight="700" font-family="sans-serif-condensed,Arial Narrow,sans-serif"';
  return `<svg class="bord" viewBox="0 0 360 52" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="gb" x2="0" y2="1"><stop stop-color="#3a4148"/><stop offset=".3" stop-color="#1b2025"/><stop offset="1" stop-color="#0c0f12"/></linearGradient></defs><path d="M0 52V24Q60 5 122 3T240 14T360 24V52Z" fill="url(#gb)"/></svg><svg class="bord" viewBox="0 0 360 52" aria-hidden="true"><path d="M${P(62,Math.PI)}A62 38.4 0 0 1 ${P(62,0)}" fill="none" stroke="#39424b" stroke-width="4"/><path d="M${P(62,Math.PI)}A62 38.4 0 0 1 ${P(62,a)}" fill="none" stroke="#ffd21f" stroke-width="4"/><text x="122" y="38" font-size="24" ${F}>${v}</text><text x="122" y="49" font-size="10" ${F}>km/h</text>${c?`<path transform="translate(${c==='g'?-2:26} 0)" d="${c==='g'?'M196 33 211 21V28H222V38H211V45Z':'M222 33 207 21V28H196V38H207V45Z'}" fill="#46e08a"/>`:''}</svg>`; };
function cadre(s, cls) { return `<div class="scene ${cls||''}" id="sc" role="img" aria-label="Situation de conduite en 3D">${s.vit===undefined?'':BORD(+s.vit||0,s.clig)}<div class="vues"><button data-a="vue" id="bvue">Vue du dessus</button></div></div>`; }
function brancherScene(s, v) { const el = $('#sc'); if (!el) return; el.dataset.vue = v||s.cam||'cond'; const ok = Scene3.monter(el, s, v||s.cam); if (!ok) { $('#bvue')?.remove(); el.querySelectorAll('.bord').forEach(x=>x.remove()); return; } libelleVue(); }
function libelleVue() { const b = $('#bvue'); if (b) b.textContent = Scene3.mode==='cond' ? 'Vue du dessus' : 'Vue conducteur'; }
function pQuestion() {
  const Z = quiz, x = Z.l[Z.i], q = x.q, multi = q.b.length>1, s = q.s;
  Z.fait = false; x.choix = [];
  dernierTexte = q.q+'. '+(q.img?'':x.ordre.map((k,i) => 'Réponse '+'ABCD'[i]+' : '+q.r[k]).join('. '));
  montrer(`<div class="haut"><button class="ic" data-a="quitter" aria-label="Quitter">${ic('retour')}</button><h3 style="flex:1">${h(Z.titre)}<br><span class="doux">${Z.i+1} sur ${Z.l.length}<span id="temps"></span></span></h3>${boutonSon()}</div>
  ${Z.examen?`<div class="jauge"><i style="width:${100*Z.i/Z.l.length}%"></i></div>`:`<div class="tirets" aria-hidden="true">${Z.l.map((y,n) => `<i class="${n===Z.i?'ici':n>Z.i?'':y.bon?'o':'k'}"></i>`).join('')}</div>`}
  ${s?cadre(s):q.p?`<div class="vign">${imgPan(q.p,'Panneau à reconnaître')}</div>`:''}
  <h2 class="question">${h(q.q)}</h2>${multi && !/plusieurs/.test(q.q)?'<p>Plusieurs réponses possibles.</p>':''}
  <div class="reps ${q.img?'img':''}" id="reps">${x.ordre.map((k,i) => `<button data-a="choix" data-k="${k}" aria-pressed="false"><span>${'ABCD'[i]}</span>${q.img?imgPan(q.r[k],'Panneau '+'ABCD'[i]):`<span>${h(q.r[k])}</span>`}</button>`).join('')}</div>
  <div id="apres" aria-live="polite"></div><div class="bas attente"><button class="pan" id="valider" data-a="valider" disabled>Valider</button></div>`);
  if (s) brancherScene(s);
  if (Z.examen) { const tic = () => { const r = Math.max(0, Z.fin-Date.now()), e = $('#temps'); if (e) e.textContent = `, reste ${Math.floor(r/6e4)} min ${String(Math.floor(r/1e3)%60).padStart(2,'0')}`; if (!r) finExamen(); }; tic(); minuteur = setInterval(tic,1000); }
}
const juste = x => x.choix.length===x.q.b.length && x.choix.every(k => x.q.b.includes(k));
function choisir(k) { const x = quiz.l[quiz.i]; if (quiz.fait) return; if (x.q.b.length>1) x.choix = x.choix.includes(k) ? x.choix.filter(a=>a!==k) : x.choix.concat(k); else x.choix = [k]; document.querySelectorAll('#reps button').forEach(b => b.setAttribute('aria-pressed', x.choix.includes(+b.dataset.k))); $('#valider').disabled = !x.choix.length; $('#valider').parentNode.classList.toggle('attente', !x.choix.length); }
function mot(t, bon) { return bon && reg.humour && !SERIEUX.includes(t) && Math.random()<.45 ? `<div class="moa">${POULE}<span>${HUMOUR.ok[Math.floor(Math.random()*5)]}</span></div>` : ''; }
function valider() {
  const Z = quiz, x = Z.l[Z.i], q = x.q;
  if (Z.fait || Z.examen) { if (Z.examen) { x.bon = juste(x); noter(q.id.replace(/^R-/,'P-'), x.bon); } Z.i++; if (Z.i>=Z.l.length) return Z.examen ? finExamen() : finQuiz(); return pQuestion(); }
  Z.fait = true; const bon = x.bon = juste(x); noter(q.id.replace(/^R-/,'P-'), bon);
  document.querySelectorAll('#reps button').forEach(b => { const k = +b.dataset.k, v = q.b.includes(k); if (v) { b.classList.add('ok'); b.insertAdjacentHTML('beforeend','<em>Juste</em>'); } else if (x.choix.includes(k)) { b.classList.add('ko'); b.insertAdjacentHTML('beforeend','<em>Faux</em>'); } });
  $('#reps').classList.add('fini'); $('#apres').innerHTML = `<div class="expl ${bon?'o':'k'}"><div class="rangson"><h3 class="${bon?'o':'k'}">${bon?'Bonne réponse':'Ce n\'est pas ça'}</h3>${boutonSon()}</div><p>${h(q.e)}</p><p class="orig">${ORIG[q.o]}</p>${mot(q.t,bon)}</div>`;
  dernierTexte = q.e; $('#valider').textContent = Z.i+1<Z.l.length ? 'Question suivante' : 'Voir le résultat'; const r = $('#apres').getBoundingClientRect(), bas = innerHeight-150; if (r.bottom>bas) scrollBy({top:Math.min(r.bottom-bas, r.top-70), behavior:'smooth'});
}
const listeErreurs = l => l.map(x => `<details class="fiche"><summary>${h(x.q.q)}</summary><p>Ta réponse : ${x.q.img?'un autre panneau':h(x.choix.map(k=>x.q.r[k]).join(' ; ')||'aucune')}</p>${x.q.p?`<div class="minis">${imgPan(x.q.p)}</div>`:''}<p><b>Bonne réponse : ${x.q.img?imgPan(x.q.r[x.q.b[0]]).replace('<img','<img height="66"'):h(x.q.b.map(k=>x.q.r[k]).join(' ; '))}</b></p><p>${h(x.q.e)}</p>${x.q.s?`<button class="pan blanc" data-a="voirq" data-k="${h(x.q.id)}">Revoir la scène</button>`:''}</details>`).join('');
function finQuiz() {
  const Z = quiz, n = Z.l.filter(x=>x.bon).length, e = Z.l.filter(x=>!x.bon), v = Z.l.filter(x => x.bon && su(x.q.id.replace(/^R-/,'P-'))===1).length; ecran = 'fin';
  montrer(`${entete('Étape terminée','route')}<div class="arrivee"><p class="gros">${n}<small> sur ${Z.l.length}</small></p><div class="piste" aria-hidden="true">${Z.l.map((x,i) => `<i class="${x.bon?'o':''}">${i+1}</i>`).join('')}</div></div><p>${e.length?'Tes erreurs reviendront dans « Revoir », pour bien les ancrer.':'Sans faute ! Ces questions reviendront plus tard pour vérifier que tu t\'en souviens.'}</p>${v?`<p class="msg">${v} en bonne voie : encore une réussite un autre jour et c'est acquis.</p>`:''}${n>=Z.l.length*.7 && !SERIEUX.includes(Z.retour) ? (autreProverbe(), blocProverbe()) : ''}
  <div class="rang">${e.length?'<button class="pan" data-a="reprendre">Refaire mes erreurs</button>':Z.retour?`<button class="pan" data-a="lancer" data-t="${h(Z.retour)}">Encore 10 questions</button>`:Z.cherche?'<button class="pan" data-a="recherche">Retour à la recherche</button>':Z.titre==='À revoir'?'':'<button class="pan" data-a="signes">Encore 10 panneaux</button>'}<button class="pan blanc" data-m="route">Retour à la carte</button></div>${e.length?`<h2 style="margin-top:20px">À relire</h2>${listeErreurs(e)}`:''}`);
}
function finExamen() {
  const Z = quiz; if (!Z || ecran==='fin') return; const n = Z.l.filter(x=>x.bon).length, f = Z.l.length-n, ok = f<=5; ecran = 'fin'; examens = [{d:Date.now(),n,f}].concat(examens).slice(0,20); mem.ecrire('examens',examens);
  montrer(`${entete('Résultat de l\'examen blanc','examen')}<p class="gros" style="color:var(--${ok?'juste':'faux'})">${n}/${Z.l.length}</p><h2>${ok?'Réussi':'Pas encore'}</h2><p>${f} faute${f>1?'s':''}. Il en faut 5 au maximum.</p>
  ${reg.humour?`<div class="moa">${POULE}<span>${ok?'La poule accepte officiellement de monter à l\'avant.':'La poule garde les clés encore un peu. Elle croit en toi.'}</span></div>`:''}
  <div class="rang" style="margin-top:14px"><button class="pan" data-a="examen">Refaire un examen</button><button class="pan blanc" data-m="route">Retour à la carte</button></div>${f?`<h2 style="margin-top:20px">Tes fautes</h2>${listeErreurs(Z.l.filter(x=>!x.bon))}`:''}`);
}
/* repère honnête : les 3 derniers examens blancs, pas une promesse */
function pret() { const l = examens.slice(0,3), n = l.filter(x => x.f<=5).length, c = n===3 ? 'v' : n ? 'a' : 'r', t = !l.length ? ['Suis-je prêt ?','Passe un premier examen blanc pour le savoir.'] : c==='v' ? ['Feu vert','Tes 3 derniers examens blancs sont réussis. Tu peux viser le vrai.'] : c==='a' ? ['Ça vient',`${n} réussi${n>1?'s':''} sur tes ${l.length} derniers. Vise 3 de suite.`] : ['Pas encore','Refais tes erreurs avant le prochain examen blanc.'];
  return `<div class="pret"><div class="feux" aria-hidden="true"><i class="${l.length&&c==='r'?'r':''}"></i><i class="${c==='a'?'a':''}"></i><i class="${c==='v'?'v':''}"></i></div><div><h2>${t[0]}</h2><p>${t[1]}</p></div></div>`; }
function pExamen() {
  montrer(`${entete('Examen blanc')}<p>Le même format qu'au fenua. Les réponses s'affichent seulement à la fin.</p><div class="trois exam"><div><b>40</b>questions, dont 5 sur la métropole</div><div class="r"><b>5</b>fautes au maximum</div><div class="f"><b>40 min</b>pour répondre</div></div>
  <button class="pan va" data-a="examen">Commencer l'examen</button>${pret()}<p class="doux">Les questions de cette app sont originales : les diapositives officielles sont différentes. Elles ne remplacent pas l'auto-école, qui a raison en cas de doute.</p>
  ${examens.length?`<h2 style="margin-top:20px">Tes derniers essais</h2><ol class="etapes">${examens.slice(0,8).map(x => `<li><button disabled style="color:inherit"><b>${x.f<=5?'Réussi':'Pas encore'}</b><small>${new Date(x.d).toLocaleDateString('fr-FR',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})}</small><i>${x.n}/40</i></button></li>`).join('')}</ol>`:''}`);
}

/* ---- panneaux ---- */
let famille = 'tous'; const FAM = {tous:'Tous',danger:'Danger',priorite:'Priorité',interdiction:'Interdiction',obligation:'Obligation',indication:'Indication',voyant:'Voyants'};
function pPanneaux(garde, retour) {
  const l = BQ.panneaux.filter(p => famille==='tous'||p.f===famille);
  montrer(`${entete('Fiches', retour)}${onglets('p')}<div class="filtres">${Object.entries(FAM).map(([k,n]) => `<button data-a="famille" data-k="${k}" aria-pressed="${k===famille}">${n}</button>`).join('')}</div>
  <button class="pan" data-a="signes" style="margin:8px 0">Me tester sur 10 panneaux</button><div id="detail" aria-live="polite"></div><div class="grille" style="margin-top:12px">${l.map(p => `<button data-a="detail" data-k="${p.id}">${imgPan(p.id,'')}${h(p.n)}</button>`).join('')}</div>`, garde);
}
/* ---- fiches techniques, lexique et recherche ---- */
const champ = (v='') => `<label class="cherche">${ic('loupe')}<input type="search" id="mot" placeholder="Chercher un mot" aria-label="Chercher un mot dans toute l'application" autocomplete="off" enterkeyhint="search" value="${h(v)}"></label>`;
const onglets = k => `${champ()}<div class="filtres">${[['p','panneaux','Panneaux'],['t','techniques','Techniques'],['l','lexique','Lexique']].map(([c,a,n]) => `<button data-a="${a}" aria-pressed="${c===k}">${n}</button>`).join('')}</div>`;
function pTechniques() { ecran = 'panneaux'; menu(); montrer(`${entete('Fiches')}${onglets('t')}<ol class="etapes">${(BQ.techniques||[]).map(f => `<li><button data-a="technique" data-k="${h(f.id)}"><b>${h(f.n)}</b>${f.o==='F'?'<small>Règles du fenua</small>':''}</button></li>`).join('')}</ol>`); }
function pLexique(mot) { ecran = 'panneaux'; menu(); montrer(`${entete('Fiches')}${onglets('l')}<dl>${(BQ.lexique||[]).map(([m,d]) => `<dt>${h(m)}</dt><dd>${h(d)}</dd>`).join('')}</dl>`); if (mot) { const e = [...document.querySelectorAll('dt')].find(x => x.textContent===mot); if (e) { e.innerHTML = `<mark>${h(mot)}</mark>`; e.scrollIntoView({block:'center'}); } } }
function bloc(b) {
  const max = b.b ? Math.max(...b.b.map(x => x[1]+x[2])) : 0;
  return `<section class="fiche">${b.h?`<h2>${h(b.h)}</h2>`:''}${b.p?`<p>${h(b.p)}</p>`:''}${b.l?`<ul>${b.l.map(x=>`<li>${h(x)}</li>`).join('')}</ul>`:''}${b.e?`<ol>${b.e.map(x=>`<li>${h(x)}</li>`).join('')}</ol>`:''}
  ${b.t?`<table><thead><tr>${b.t[0].map(x=>`<th scope="col">${h(x)}</th>`).join('')}</tr></thead><tbody>${b.t.slice(1).map(l=>`<tr>${l.map(x=>`<td>${h(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`:''}
  ${b.b?`<p class="cles"><span>Réaction</span><span>Freinage</span></p>${b.b.map(([n,r,f])=>`<div class="bar" role="img" aria-label="${h(n)} : ${+r} m de réaction, ${+f} m de freinage"><span style="height:auto">${h(n)}</span><span><i style="width:${100*r/max}%"></i><i style="width:${100*f/max}%"></i></span><b>${+r + +f} m</b></div>`).join('')}`:''}
  ${b.i?`<div class="legen">${b.i.filter(x=>PAN[x]).map(x=>`<div>${imgPan(x,'')}<span><b>${h(PAN[x].n)}</b><br>${h(PAN[x].d)}</span></div>`).join('')}</div>`:''}</section>`;
}
let retourFiche = 'techniques', dernierMot = '';
function pTechnique(id, de) { const f = (BQ.techniques||[]).find(x => x.id===id); if (!f) return; retourFiche = de||'techniques'; ecran = 'fiche';
  dernierTexte = f.n+'. '+f.blocs.map(b => [b.h,b.p].concat(b.l||[],b.e||[],(b.t||[]).slice(1).map(l=>l.join(', '))).filter(Boolean).join('. ')).join('. ');
  montrer(`<div class="haut"><button class="ic" data-a="${retourFiche}" aria-label="Retour">${ic('retour')}</button><h1>${h(f.n)}</h1>${boutonSon()}</div><p class="orig">${ORIG[f.o]||''}</p>${f.blocs.map(bloc).join('')}`); }
const net = t => String(t).toLowerCase().replace(/œ/g,'oe').normalize('NFD').replace(/[\u0300-\u036f\u02bb\u02bc]/g,'').replace(/[’']/g,' ');
/* surligne les mots cherchés, sans tenir compte des accents */
function surligne(t, mots) { let o = '', i = 0; const n = [...t].map(c => { const x = net(c); return x.length===1 ? x : x.length ? x[0] : '\u0001'; }).join(''), c = [...t]; while (i<c.length) { const m = mots.find(m => n.startsWith(m,i) && (i===0 || !/[a-z0-9]/.test(n[i-1]))); if (m) { o += `<mark>${h(c.slice(i,i+m.length).join(''))}</mark>`; i += m.length; } else o += h(c[i++]); } return o; }
function trouver(v) {
  const mots = net(v).split(/[^a-z0-9]+/).filter(m => m.length>1 && !/^(le|la|les|de|du|des|un|une|et|en|au|aux)$/.test(m)); if (!mots.length) return {mots, l:[]};
  const racine = m => m.length>4 ? m.replace(/(es|s|x)$/,'') : m, M = mots.map(racine), a = [];
  const essai = (titre, corps, x) => { const T = ' '+net(titre), C = ' '+net(corps); let n = 0; for (const m of M) { const r = new RegExp('[^a-z0-9]'+m); if (r.test(T)) n += 5; else if (r.test(C)) n += 1; else return; } a.push(Object.assign({n,titre,corps},x)); };
  (BQ.techniques||[]).forEach(f => essai(f.n, f.m+' '+f.blocs.map(b => JSON.stringify([b.h,b.p,b.l,b.e,b.t])).join(' '), {g:'Fiches techniques',a:'technique',k:f.id}));
  BQ.panneaux.forEach(p => essai(p.n, p.d+' '+FAM[p.f]+(p.f==='voyant'?' tableau de bord':' panneau'), {g:'Panneaux et voyants',a:'voirpan',k:p.id,p:p.id,t:p.d}));
  (BQ.lexique||[]).forEach(([m,d]) => essai(m, d, {g:'Lexique',a:'voirmot',k:m,t:d}));
  BQ.themes.forEach(t => t.fiches.forEach(f => essai(f.h, f.p+' '+t.n, {g:'Leçons',a:'etape',k:'',th:t.id,t:f.p})));
  BQ.questions.forEach(q => essai(q.q, q.e+' '+q.b.map(i => q.r[i]).join(' '), {g:'Questions',a:'voirq',k:q.id,t:q.e}));
  return {mots:M, l:a.sort((x,y) => y.n-x.n)};
}
function pRecherche(v) { ecran = 'recherche'; dernierMot = v||''; montrer(`<div class="haut"><button class="ic" data-a="route" aria-label="Retour">${ic('retour')}</button><h1>Chercher</h1></div>${champ(dernierMot)}<div id="res" aria-live="polite"></div>`, true); scrollTo(0,0); const c = $('#mot'); c.focus(); c.setSelectionRange(c.value.length,c.value.length); resultats(); }
function resultats() {
  const {mots,l} = trouver(dernierMot), G = ['Fiches techniques','Panneaux et voyants','Lexique','Leçons','Questions'], r = $('#res');
  if (!mots.length) { r.innerHTML = `<p>Tape un mot : la recherche fouille les fiches, les panneaux, le lexique et les questions, même sans internet.</p><div class="filtres" style="flex-wrap:wrap">${['priorité','pluie','alcool','casque','rond-point','pneu'].map(m => `<button data-a="essai" data-k="${m}">${m}</button>`).join('')}</div>`; return; }
  if (!l.length) { r.innerHTML = `<p><b>Rien trouvé pour « ${h(dernierMot)} ».</b> Essaie un mot plus court ou plus simple.${reg.humour?' La poule a cherché aussi, sans succès.':''}</p>`; return; }
  r.innerHTML = `<p class="doux">${l.length} résultat${l.length>1?'s':''}</p>`+G.map(g => { const x = l.filter(y => y.g===g); return x.length ? `<h2 style="margin-top:16px">${g}</h2>${x.slice(0,12).map(y => `<button class="res" data-a="${y.a}" data-k="${h(y.k)}" data-t="${h(y.th||'')}">${y.p?imgPan(y.p,''):''}<span><b>${surligne(y.titre,mots)}</b>${y.t?`<small>${surligne(y.t.length>130?y.t.slice(0,128)+'…':y.t,mots)}</small>`:''}</span></button>`).join('')}` : ''; }).join('');
}
function signes() { const l = melange(BQ.panneaux.filter(p => famille==='tous'||p.f===famille)).sort((a,b) => su('P-'+a.id)-su('P-'+b.id)).slice(0,10); lancer(melange(l).map((p,i) => questionPanneau(p.id, i%3===2)), {titre:'Panneaux'}); }

/* ---- simulateurs ---- */
function pSimuler() {
  montrer(`${entete('Simulateurs')}<p>Essaie, trompe-toi, recommence. Prévois d'abord, puis regarde.</p><div class="simus">
  <button data-a="carrefour"><svg viewBox="0 0 328 130" aria-hidden="true"><path fill="#8fce6a" d="M0 0h328v130H0z"/><path fill="#4a5056" d="M0 42h328v46H0zM141 0h46v130h-46z"/><path stroke="#fff" stroke-width="2" stroke-dasharray="12 9" d="M0 65h136M192 65h136M164 0v38M164 92v38"/><rect x="168" y="96" width="15" height="28" rx="4" fill="#ffc800"/><rect x="214" y="46" width="28" height="15" rx="4" fill="#0a4ea2"/><rect x="145" y="6" width="15" height="28" rx="4" fill="#c8102e"/></svg><b>Qui passe en premier ?</b><small>Des carrefours 3D à l'infini${mem.lire('serie',0)?', record '+mem.lire('serie',0):''}</small></button>
  <button data-a="freinage"><svg viewBox="0 0 158 96" aria-hidden="true"><path fill="#5cc6cf" d="M0 0h158v44H0z"/><path fill="#4a5056" d="M0 44h158v52H0z"/><path stroke="#ffc800" stroke-width="6" d="M50 80h32"/><path stroke="#ff7b8c" stroke-width="6" d="M82 80h44"/><rect x="12" y="52" width="36" height="16" rx="5" fill="#ffc800"/><path fill="#fff" d="M132 48h12v36h-12z"/><path fill="#c8102e" d="M132 48h12v9h-12zM132 66h12v9h-12z"/></svg><b>Vas-tu t'arrêter à temps ?</b><small>Vitesse, pluie, téléphone</small></button>
  <button data-a="angle"><svg viewBox="0 0 158 96" aria-hidden="true"><path fill="#4a5056" d="M0 0h158v96H0z"/><path stroke="#fff" stroke-width="2" stroke-dasharray="12 9" d="M0 48h158"/><path fill="#ff7b8c" opacity=".55" d="M98 58 10 50V92L98 76z"/><rect x="88" y="16" width="44" height="20" rx="6" fill="#ffc800"/><rect x="34" y="66" width="24" height="8" rx="4" fill="#fff"/></svg><b>Où est passé le scooter ?</b><small>Comprendre l'angle mort</small></button></div>`);
}
let car = null, serie = 0, niveau = 1;
function nouveauCarrefour() {
  const F = ['E','N','W'], G = ['t','g','d'], C = melange(['rouge','bleue','verte','violette']), alea = a => a[Math.floor(Math.random()*a.length)];
  for (let e=0; e<400; e++) {
    const nb = niveau===1?1:2, fs = melange(F).slice(0,nb), v = fs.map((f,i) => ({t:alea(['auto','auto','moto','camion']), f, g:alea(G), c:C[i], nom:C[i], d:12+i}));
    const go = alea(G), sg = niveau===1 ? null : alea([null,{S:'AB4',N:'AB4',E:'AB2',W:'AB2'},{S:'AB3a',N:'AB3a',E:'AB6',W:'AB6'},{E:'AB4',W:'AB4',S:'AB6',N:'AB6'},{E:'AB3a',W:'AB3a',S:'AB2',N:'AB2'}]);
    const tous = [{ego:1,f:'S',g:go,d:13,nom:'Toi',c:'jaune'}].concat(v.map((x,i) => Object.assign({i},x))), o = Regles.ordre(tous, sg); if (o) return {tous, sg, o, s:{r:'croix',ego:13,go,sg:sg||undefined,v,fleches:1,vit:0,clig:go==='t'?0:go}};
  }
}
function pCarrefour(neuf) {
  if (neuf || !car) car = nouveauCarrefour(); car.rep = []; ecran = 'sim';
  montrer(`${entete('Qui passe en premier ?','simuler')}<div class="filtres"><button data-a="niveau" data-k="1" aria-pressed="${niveau===1}">2 véhicules</button><button data-a="niveau" data-k="2" aria-pressed="${niveau===2}">3 véhicules et panneaux</button></div>
  ${cadre(car.s,'haute')}<p>Les points montrent où va chacun. Touche la liste dans l'ordre de passage.${car.sg?'':' Aucun panneau ici.'}</p><div class="reps" id="ordre"></div><div id="apres" aria-live="polite"></div><p class="doux">Série en cours : ${serie}</p>`, !neuf);
  brancherScene(car.s,'haut'); boutonsOrdre();
}
function boutonsOrdre() { $('#ordre').innerHTML = car.tous.map((v,i) => { const n = car.rep.indexOf(i); return `<button data-a="ordre" data-k="${i}" aria-pressed="${n>=0}"><span>${n>=0?n+1:''}</span><span>${v.ego?'Toi (jaune)':({auto:'Voiture ',moto:'Moto ',camion:'Camion '}[v.t])+(v.t==='camion'?{rouge:'rouge',bleue:'bleu',verte:'vert',violette:'violet'}[v.c]:v.c)}, ${({t:'va tout droit',g:'tourne à gauche',d:'tourne à droite'})[v.g]}</span>${car.sg&&car.sg[v.f]?imgPan(car.sg[v.f]):''}</button>`; }).join(''); }
function ordonner(i) {
  if (car.fini) return; if (car.rep.includes(i)) car.rep = car.rep.filter(x=>x!==i); else car.rep.push(i); boutonsOrdre(); $('#apres').innerHTML = car.rep.length<car.tous.length ? '' : '<button class="pan" data-a="ordrevalider">Valider cet ordre</button>'; if (car.rep.length===car.tous.length) $('#apres').scrollIntoView({block:'nearest'}); }
function validerOrdre() { if (car.fini || car.rep.length<car.tous.length) return;
  car.fini = true; const bon = car.o.every((v,k) => car.tous[car.rep[k]]===v); serie = bon ? serie+1 : 0; if (serie>mem.lire('serie',0)) mem.ecrire('serie',serie);
  const nom = v => v.ego ? 'toi' : v.t==='camion' ? 'le camion '+({rouge:'rouge',bleue:'bleu',verte:'vert',violette:'violet'})[v.c] : (v.t==='moto'?'la moto ':'la voiture ')+v.c, maj = t => t[0].toUpperCase()+t.slice(1), r = []; car.tous.forEach(a => car.tous.forEach(b => { if (a!==b) { const c = Regles.cede(a,b,car.sg); if (c) r.push(`${a.ego?'Tu laisses passer '+nom(b):maj(nom(a))+(b.ego?' te laisse passer':' laisse passer '+nom(b))} : ${a.ego?c.replace('doit','tu dois').replace(/^a /,'tu as ').replace('tourne','tu tournes').replace('et coupe','et coupes'):(v => v.t==='camion' ? 'il ' : 'elle ')(a)+c}.`); } }));
  $('#apres').innerHTML = `<div class="expl"><h3 class="${bon?'o':'k'}">${bon?'Bien joué':'Pas dans cet ordre'}</h3><p><b>${maj(car.o.map(nom).join(', puis '))}</b></p>${r.map(t=>`<p>${h(t)}</p>`).join('')}${mot('pri',bon)}</div><button class="pan" data-a="carrefour">Carrefour suivant</button>`;
  $('#sc').scrollIntoView({block:'start'}); if (Scene3.mode==='cond') { Scene3.vue('haut'); $('#sc').dataset.vue = 'haut'; libelleVue(); } Scene3.passer(car.o); $('#sc').removeAttribute('data-x');
}
/* freinage : modèle simplifié, réaction v·t puis freinage v²/(2µg) */
const fr = {v:50, d:35, pluie:false, tel:false};
const calcul = () => { const m = fr.v/3.6, tr = fr.tel?2:1, mu = fr.pluie?.4:.7; return {m, tr, a:mu*9.81, r:m*tr, f:m*m/(2*mu*9.81)}; };
function pFreinage() {
  ecran = 'sim'; montrer(`${entete('Vas-tu t\'arrêter à temps ?','simuler')}<div class="scene" id="sc" role="img" aria-label="Voiture et obstacle en 3D" data-vue="haut"></div><div id="apres" aria-live="polite"></div><div class="trois" id="mes"></div>
  <label class="lg" for="fv">Vitesse<output id="ov"></output></label><input type="range" id="fv" min="30" max="110" step="10" value="${fr.v}">
  <label class="lg" for="fd">L'obstacle est à<output id="od"></output></label><input type="range" id="fd" min="15" max="120" step="5" value="${fr.d}">
  <div class="duo"><label class="regle">Pluie<input type="checkbox" id="fp" ${fr.pluie?'checked':''}></label><label class="regle">Téléphone<input type="checkbox" id="ft" ${fr.tel?'checked':''}></label></div>
  <div class="bas"><b>À ton avis, la voiture va…</b><div class="rang"><button class="pan" data-a="freiner" data-k="o">S'arrêter</button><button class="pan" data-a="freiner" data-k="n">Toucher</button></div></div><p class="doux">Modèle simplifié : 1 seconde de réaction, 2 avec le téléphone. En vrai, pneus, pente et fatigue changent aussi le résultat.</p>`);
  majFrein();
}
let mesures = '', pari = '';
function majFrein() {
  const c = calcul(), t = c.r+c.f; $('#ov').textContent = fr.v+' km/h'; $('#od').textContent = fr.d+' m'; ['#fv','#fd'].forEach(q => { const e = $(q); e.style.setProperty('--p', 100*(e.value-e.min)/(e.max-e.min)+'%'); }); $('#mes').innerHTML = ''; mesures = `<div class="r"><b>${Math.round(c.r)} m</b>réaction</div><div class="f"><b>${Math.round(c.f)} m</b>freinage</div><div><b>${Math.round(t)} m</b>arrêt total</div>`; $('#apres').innerHTML = '';
  if (!Scene3.dispo()) { $('#sc').hidden = true; return; }
  Scene3.monter($('#sc'), {r:'droite',m:'D',pluie:fr.pluie?1:0,nu:1,v:[]}); Scene3.ajouter((T,s,o) => { for (let i=0;i<4;i++) o.boite(.8,.8,.8,i%2?0xd3202f:0xffffff,.5+i*.82,.4,-fr.d-2.5); }); camFrein(0); Scene3.rendu();
}
const camFrein = z => { const m = (z-fr.d)/2, k = Math.max(9,(fr.d+z)*.78+9); Scene3.suivre(1.75+k*.85, k*.55, m+k*.3, 1.75, .3, m, 52); };
function freiner(d) { pari = d && d.k || ''; $('#mes').innerHTML = '';
  if (!Scene3.dispo()) return verdictFrein(); const c = calcul(), e = Scene3.objet('ego'), arret = c.tr+c.m/c.a; $('#apres').innerHTML = ''; $('#sc').scrollIntoView({block:'nearest'});
  const pos = t => t<c.tr ? c.m*t : (x => c.r+c.m*x-c.a*x*x/2)(Math.min(t-c.tr,c.m/c.a));
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) { e.position.z = -Math.min(pos(99),fr.d); camFrein(e.position.z); Scene3.rendu(); return verdictFrein(); }
  Scene3.animer(t => { const p = Math.min(pos(t), fr.d), stop = p>=fr.d || t>=arret; e.position.z = -p; e.rotation.x = t>c.tr && !stop ? -.03 : 0; camFrein(-p); if (stop) verdictFrein(); return !stop; });
}
function verdictFrein() { const c = calcul(), t = c.r+c.f, ok = t<fr.d, reste = fr.d<=c.r ? fr.v : Math.round(Math.sqrt(Math.max(0,c.m*c.m-2*c.a*(fr.d-c.r)))*3.6); $('#mes').innerHTML = mesures; $('#apres').innerHTML = `<div class="expl ${ok?'o':'k'}"><h3 class="${ok?'o':'k'}">${ok?'Arrêtée à temps':'Choc'}</h3>${pari?`<p><b>${(pari==='o')===ok?'Tu l\'avais prévu.':'Tu avais prévu le contraire.'}</b></p>`:''}<p>${ok?`Il te restait environ ${Math.max(1,Math.round(fr.d-t))} m.`:`Tu touches l'obstacle à environ ${reste} km/h. Il manquait ${Math.max(1,Math.round(t-fr.d))} m.`}</p></div>`; }
/* angle mort */
let am = 6;
function pAngle() {
  ecran = 'sim'; montrer(`${entete('Où est passé le scooter ?','simuler')}<div class="scene haute" id="sc" role="img" aria-label="Voiture vue du dessus avec les zones visibles" data-vue="haut"><div class="vues"><button data-a="vue" id="bvue">Vue conducteur</button></div></div>
  <label class="lg" for="fa">Fais avancer le scooter</label><input type="range" id="fa" min="0" max="20" step="1" value="${am}"><div class="expl" id="apres" aria-live="polite"></div><p class="doux">Zones simplifiées : elles changent selon la voiture et le réglage des rétroviseurs. En jaune, ce que montre le rétroviseur ; en rouge, l'angle mort ; en vert, ce que tu vois devant et sur le côté.</p>`);
  const s = {r:'droite',m:'D',cz:2,v:[{t:'moto',x:-1.9,z:13-am*1.0,dir:1,c:'rouge'}]};
  if (Scene3.monter($('#sc'),s,'haut')) { Scene3.ajouter((T,sc) => { const z = (pts,c) => { const f = new T.Shape(); pts.forEach(([x,y],i) => i?f.lineTo(x,-y):f.moveTo(x,-y)); const m = new T.Mesh(new T.ShapeGeometry(f), new T.MeshBasicMaterial({color:c,transparent:true,opacity:.42,depthWrite:false})); m.rotation.x = -Math.PI/2; m.position.y = .06; sc.add(m); }; z([[.8,-.8],[-1.0,16],[-7,16],[-3.4,4.4]],0xffc800); z([[.8,-.6],[-3.4,4.4],[-3.7,-.4]],0xd3202f); z([[1.2,-1],[-3.7,-.6],[-3.7,-16],[7,-16],[7,-1]],0x25b06a); }); libelleVue(); } else $('#bvue')?.remove();
  majAngle();
}
function majAngle() { const z = 13-am, o = Scene3.dispo() && Scene3.objet(0); if (o) { o.position.z = z; Scene3.rendu(); } const c = z>4 ? ['Visible dans le rétroviseur','Ton rétroviseur gauche le montre. Il approche.','o'] : z>=-.5 ? ['Dans l\'angle mort','Le rétroviseur ne le montre plus et tu ne le vois pas encore. Si tu te décales maintenant, tu le percutes. Tourne la tête !','k'] : ['Visible directement','Tu le vois par la vitre ou le pare-brise.','o']; $('#apres').innerHTML = `<h3 class="${c[2]}">${c[0]}</h3><p>${c[1]}</p>`; }

/* ---- réglages et mise à jour ---- */
function pReglages(m) {
  montrer(`${entete('Options')}${m?`<p class="msg" role="status">${h(m)}</p>`:''}<h2>Mise à jour</h2><p>Application ${VERSION}, questions version ${BQ.version} du ${new Date(BQ.date+'T12:00').toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'})}.</p>
  <button class="pan" data-a="maj" id="bmaj">Chercher une mise à jour</button><div id="majr" aria-live="polite"></div>
  <label class="regle">Chercher seule de nouvelles questions<input type="checkbox" data-r="auto" ${reg.auto?'checked':''}></label>
  <h2 style="margin-top:24px">Confort</h2><label class="regle">Texte plus grand<input type="checkbox" data-r="grand" ${reg.grand?'checked':''}></label><label class="regle">Mode nuit noir<input type="checkbox" data-r="nuit" ${reg.nuit?'checked':''}></label><label class="regle">Blagues de la poule<input type="checkbox" data-r="humour" ${reg.humour?'checked':''}></label>
  <div class="rang" style="margin-top:12px"><button class="pan blanc" data-a="tuto">Revoir le tuto</button></div>
  <h2 style="margin-top:24px">D'où viennent les règles ?</h2><p>Chaque réponse indique si la règle est propre au fenua, générale ou de métropole. Les règles principales ont été comparées au code polynésien consolidé de janvier 2025, mais pas toutes les questions : en cas de doute, ton auto-école ou la Direction des transports terrestres ont raison.</p>
  ${BQ.sources.map(s => `<p><a href="${h(s.u)}" target="_blank" rel="noopener" style="color:inherit">${h(s.n)}</a><br><span class="doux">${h(s.d)}</span></p>`).join('')}
  <div id="efface"><button class="lien" data-a="effacer">Effacer ma progression</button></div>`);
}
async function chercher(url) { const c = new AbortController(), t = setTimeout(() => c.abort(), 12000); try { const r = await fetch(url, {cache:'no-store', signal:c.signal}); if (!r.ok) throw r.status; return await r.json(); } finally { clearTimeout(t); } }
async function majQuestions() { const b = await chercher(URL_BANQUE); if (!banqueValable(b)) throw 'format'; if (b.version<=BQ.version) return 0; if (!mem.ecrire('banque',b)) throw 'place'; const n = b.questions.filter(q => !BQ.questions.some(x => x.id===q.id)).length; prendre(b); return {n, note:b.note}; }
const plusRecent = (a,b) => { a = a.replace(/^v/,'').split('.').map(Number); b = b.split('.').map(Number); for (let i=0;i<3;i++) if ((a[i]||0)!==(b[i]||0)) return (a[i]||0)>(b[i]||0); return false; };
async function miseAJour() {
  const b = $('#bmaj'); b.disabled = true; b.textContent = 'Recherche…'; let t = [], lien = '';
  try { const r = await majQuestions(); t.push(r ? `Questions mises à jour : version ${BQ.version}${r.n?`, ${r.n} nouvelles`:''}. ${r.note||''}` : 'Tes questions sont à jour.'); } catch(e) { t.push(e==='format' ? 'Le fichier de questions reçu est abîmé. Tes questions actuelles sont gardées.' : e==='place' ? 'Plus assez de place sur le téléphone pour enregistrer les questions.' : 'Impossible de joindre le dépôt. Vérifie ta connexion ; l\'app continue de marcher hors ligne.'); }
  try { const r = await chercher(`https://api.github.com/repos/${DEPOT}/releases/latest`); if (plusRecent(r.tag_name,VERSION)) { const a = (r.assets||[]).find(x => /\.apk$/.test(x.name)); t.push(`Nouvelle application ${r.tag_name} disponible.`); lien = a ? a.browser_download_url : r.html_url; } else t.push('L\'application est à jour.'); } catch(e) { t.push('Version de l\'application impossible à vérifier pour le moment.'); }
  if (ecran!=='reglages') return; pReglages(); $('#majr').innerHTML = `<p class="msg">${h(t.join(' '))}</p>${/^https:\/\/github\.com\//.test(lien)?`<a class="pan" href="${h(lien)}" target="_blank" rel="noopener">Télécharger et installer</a>`:''}`;
}

/* ---- tuto de départ ---- */
const PAS = [
  ['Ia ora na ! On prend la route ?','Le code, c\'est un tour de l\'île en 11 étapes. Lis la fiche, entraîne-toi, et ta voiture avance jusqu\'à la borne suivante.','<svg viewBox="0 0 300 200" aria-hidden="true"><ellipse cx="150" cy="104" rx="140" ry="88" fill="#3fb9bd"/><ellipse cx="150" cy="104" rx="112" ry="66" fill="#2f8f56"/><path d="m150 56 18 34 34 8-28 14-4 30-24-20-38 6 18-26-18-20 32 2Z" fill="#247446"/><ellipse cx="150" cy="104" rx="90" ry="50" fill="none" stroke="#33373c" stroke-width="16"/><ellipse cx="150" cy="104" rx="90" ry="50" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="8 7"/>'+[[66,88],[150,54],[236,92],[196,148]].map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="16" fill="${i?'#fff':'#ffc800'}" stroke="#c8102e" stroke-width="${i?0:4}"/><text x="${x}" y="${y+6}" text-anchor="middle" font-size="17" font-weight="700" fill="#14202a">${i+1}</text>`).join('')+'</svg>'],
  ['Regarde la scène, puis réponds','Beaucoup de questions sont en 3D. Le bouton en haut à gauche passe de la vue conducteur à la vue du dessus. Vue du dessus, tu peux la faire tourner avec un doigt.','<svg viewBox="0 0 300 200" aria-hidden="true"><rect width="300" height="200" rx="10" fill="#74aa5c"/><path d="M120 0h60v200h-60zM0 70h300v60H0z" fill="#5a5e63"/><path d="M150 0v66M150 134v66M0 100h116M184 100h116" stroke="#fff" stroke-width="3" stroke-dasharray="10 8"/><rect x="156" y="146" width="19" height="40" rx="6" fill="#ffc800"/><rect x="214" y="76" width="42" height="19" rx="6" fill="#d3202f"/><path d="M206 85.500h-28" stroke="#fff" stroke-width="5"/><path d="m172 85.500 12-8v16Z" fill="#fff"/><g transform="translate(262 34)"><path d="M0-24 26 20H-26Z" fill="#fff" stroke="#c8102e" stroke-width="5" stroke-linejoin="round"/><path d="m-8-2 16 17M8-2-8 15" stroke="#111" stroke-width="5"/></g></svg>'],
  ['Trompe‑toi sans frais','Tes erreurs reviennent au bon moment. Quand tu es prêt, passe l\'examen blanc : 40 questions, 5 fautes au plus. Tout marche sans internet, et les nouvelles questions arrivent quand tu as du réseau.',`<svg viewBox="0 0 300 200" aria-hidden="true"><ellipse cx="150" cy="172" rx="70" ry="9" fill="#0004"/><svg x="66" y="8" width="168" height="168" viewBox="-64 -66 128 128">${POULE.replace(/^<svg[^>]*>|<\/svg>$/g,'')}</svg></svg>`]];
let pasN = 0;
function tuto(n) { pasN = n; const e = $('#tuto'), p = PAS[n]; taire(); if (p) dernierTexte = p[0]+'. '+p[1]; if (!p) { e.hidden = true; mem.ecrire('tuto',1); vueEl.focus({preventScroll:true}); return; }
  e.innerHTML = `<div class="dessin">${p[2]}</div><div class="large"><div class="rangson"><h1>${p[0]}</h1>${boutonSon()}</div><p>${p[1]}</p><p class="doux">${n+1} sur ${PAS.length}</p><button class="pan" data-a="tutosuite">${n===PAS.length-1?'En route':'Suivant'}</button><button class="lien" data-a="tutofin" style="width:100%" ${n===PAS.length-1?'hidden':''}>Passer</button></div>`; e.hidden = false; e.querySelector('.pan').focus(); }

/* ---- actions ---- */
const ACT = {
  proverbe:() => { autreProverbe(); const e = $('.prov'); if (e) e.outerHTML = blocProverbe(); $('.prov').focus({preventScroll:true}); },
  mini:() => { const l = melange(BQ.questions), c = l.filter(q => su(q.id)); lancer(c.slice(0,1).concat(l.filter(q => !su(q.id)), c.slice(1)).slice(0,3), {titre:'Petit tour'}); },
  route:() => aller('route'), examen:() => examen(), simuler:() => aller('simuler'), etape:d => pEtape(d.t), lancer:d => entrainer(d.t), revoir, valider, signes, reprendre:() => { const Z = quiz; lancer(melange(Z.l.filter(x=>!x.bon).map(x=>x.q)), {titre:'Mes erreurs', retour:Z.retour}); },
  choix:d => choisir(+d.k), quitter:() => { const Z = quiz; if ((Z.examen || Z.i) && !Z.sur) { Z.sur = true; const a = $('#apres'); a.insertAdjacentHTML('beforeend', `<p class="msg">Quitter ${Z.examen?'l\'examen':'la série'} ? Touche encore une fois pour confirmer.</p>`); a.lastChild.scrollIntoView({block:'nearest'}); setTimeout(() => Z.sur = false, 5000); return; } Z.cherche ? (quiz = null, pRecherche(dernierMot)) : Z.retour ? (quiz = null, pEtape(Z.retour)) : aller(Z.examen?'examen':Z.titre==='Panneaux'?'panneaux':'route'); },
  son:() => dire(dernierTexte), famille:d => { famille = d.k; pPanneaux(true); }, techniques:() => pTechniques(), lexique:() => pLexique(), panneaux:() => aller('panneaux'), recherche:() => pRecherche(dernierMot), chercher:() => pRecherche(''), essai:d => pRecherche(d.k), technique:d => pTechnique(d.k, ecran==='recherche'?'recherche':'techniques'), voirmot:d => pLexique(d.k), voirpan:d => { famille = 'tous'; ecran = 'panneaux'; menu(); pPanneaux(false,'recherche'); ACT.detail(d); }, voirq:d => lancer(BQ.questions.filter(q => q.id===d.k), {titre:'Question trouvée', cherche:1}),
  detail:d => { const p = PAN[d.k]; dernierTexte = p.n+'. '+p.d; $('#detail').innerHTML = `<div class="vign">${imgPan(p.id,'')}<h2 style="text-align:center;margin-top:10px">${h(p.n)}</h2><p style="text-align:center">${h(p.d)}</p>${boutonSon()}</div>`; $('#detail').scrollIntoView({block:'center'}); },
  vue:() => { const v = Scene3.mode==='cond'?'haut':'cond'; Scene3.vue(v); $('#sc').dataset.vue = v; libelleVue(); },
  carrefour:() => pCarrefour(true), niveau:d => { niveau = +d.k; pCarrefour(true); }, ordre:d => ordonner(+d.k), ordrevalider:validerOrdre, freinage:pFreinage, freiner, angle:pAngle,
  maj:miseAJour, tuto:() => tuto(0), tutosuite:() => tuto(pasN+1), tutofin:() => tuto(99),
  effacer:() => { $('#efface').innerHTML = '<p class="msg">Effacer toute ta progression et tes examens ?</p><div class="rang"><button class="pan" data-a="effaceroui">Effacer</button><button class="pan blanc" data-m="reglages">Garder</button></div>'; },
  effaceroui:() => { avant = [prog,examens,mem.lire('serie',0)]; prog = {}; examens = []; mem.ecrire('prog',prog); mem.ecrire('examens',examens); mem.ecrire('serie',0); $('#efface').innerHTML = '<p class="msg">Progression effacée.</p><button class="pan blanc" data-a="annuler">Annuler</button>'; },
  annuler:() => { if (avant) { [prog,examens] = avant; mem.ecrire('prog',prog); mem.ecrire('examens',examens); mem.ecrire('serie',avant[2]); avant = null; pReglages('Ta progression est revenue.'); } }
}; let avant = null;
document.addEventListener('click', e => { const b = e.target.closest('[data-a],[data-m]'); if (!b || b.disabled || !BQ) return; b.dataset.m ? (ecran==='quiz' && quiz && (quiz.examen || quiz.i) && !quiz.sur ? ACT.quitter() : aller(b.dataset.m)) : ACT[b.dataset.a](b.dataset); });
document.addEventListener('keydown', e => { if ((e.key==='Enter'||e.key===' ') && e.target.matches && e.target.matches('g.borne')) { e.preventDefault(); pEtape(e.target.dataset.t); } });
document.addEventListener('input', e => { const t = e.target; if (t.id==='mot') { if (ecran==='recherche') { dernierMot = t.value; resultats(); } else if (t.value) pRecherche(t.value); return; } if (t.dataset.r) { reg[t.dataset.r] = t.checked; mem.ecrire('reg',reg); habiller(); return; } if (t.id==='fv') { fr.v = +t.value; majFrein(); } if (t.id==='fd') { fr.d = +t.value; majFrein(); } if (t.id==='fp') { fr.pluie = t.checked; majFrein(); } if (t.id==='ft') { fr.tel = t.checked; majFrein(); } if (t.id==='fa') { am = +t.value; majAngle(); } });
addEventListener('resize', () => Scene3.taille());
/* bouton retour d'Android */
const reculer = () => { if (!$('#tuto').hidden) return tuto(99); if (ecran==='quiz') return ACT.quitter({}); if (ecran==='fiche') return ACT[retourFiche](); if (ecran==='panneaux' && $('.haut [data-a=recherche]')) return ACT.recherche(); if (ecran==='sim') return aller('simuler'); if (ecran!=='route') return aller('route'); return natif && Capacitor.Plugins.App ? Capacitor.Plugins.App.minimizeApp() : 0; };
if (natif && Capacitor.Plugins.App) Capacitor.Plugins.App.addListener('backButton', reculer);
const habiller = () => { document.documentElement.classList.toggle('grand',reg.grand); document.documentElement.classList.toggle('nuit',reg.nuit); };

/* ---- démarrage ---- */
(async () => {
  habiller(); const intro = $('#intro'), deja = mem.lire('tuto',0), cadrer = () => { $('#scene').style.transform = `scale(${Math.max(innerWidth/390, innerHeight/800)})`; };
  if (!reg.humour) $('#blague').textContent = 'Le code de la route, au fenua.';
  if (deja) intro.classList.add('court'); cadrer(); addEventListener('resize', cadrer); requestAnimationFrame(() => intro.classList.add('joue'));
  const pret = (async () => { let b = await (await fetch('data/banque.json')).json(); const m = mem.lire('banque',null); if (m && m.version>b.version && banqueValable(m)) b = m; prendre(b); if (deja && reg.humour && proverbe) $('#blague').textContent = proverbe; })();
  let ouvert = false; const ouvrir = async () => { if (ouvert) return; ouvert = true; try { await pret; } catch(e) { intro.remove(); vueEl.textContent = 'Les questions n\'ont pas pu être chargées. Ferme l\'app puis ouvre-la à nouveau.'; return; }
    aller('route'); if (!mem.lire('tuto',0)) tuto(0); intro.classList.add('part'); setTimeout(() => { intro.remove(); removeEventListener('resize', cadrer); }, 380);
    if (reg.auto && navigator.onLine && Date.now()-mem.lire('vu',0)>JOUR) { majQuestions().then(r => { mem.ecrire('vu',Date.now()); if (r && ecran==='route') { pRoute(); vueEl.insertAdjacentHTML('afterbegin', `<p class="msg" role="status">Nouvelles questions installées (version ${BQ.version}). ${h(r.note||'')}</p>`); } }).catch(() => {}); } };
  intro.addEventListener('click', ouvrir); setTimeout(ouvrir, matchMedia('(prefers-reduced-motion:reduce)').matches ? 1200 : deja ? 1900 : 4700);
  if ('serviceWorker' in navigator && !natif && /github\.io$/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
