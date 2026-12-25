/* Code Fenua : situations en 3D (three.js, hors ligne) et calcul des priorités.
   Une situation est un petit objet, par exemple :
   {r:'croix', ego:17, vit:35, sg:{S:'AB4'}, v:[{t:'auto',f:'E',g:'t',c:'rouge',d:14}]}
   r : croix, Td (rue à droite), Tg (rue à gauche), droite, rond. f : vient de (S,E,N,W). g : t tout droit, g gauche, d droite. */
const Regles = (() => {
  const ANG = {S:0, E:90, N:180, W:270}, L = 1.75, B = 5;
  const tourne = ([x,z], f) => { const a = ANG[f]*Math.PI/180, c = Math.cos(a), s = Math.sin(a); return [x*c+z*s, -x*s+z*c]; };
  // trajet complet, de 14 m avant le centre à 22 m après
  function trajet(f, g, depart=14, fin=22) {
    const p = [];
    for (let z=depart; z>B; z-=.5) p.push([L,z]);
    if (g==='t') for (let z=B; z>-fin; z-=.5) p.push([L,z]);
    else {
      const c = g==='d' ? [L,L] : [L,-L], e = g==='d' ? [B,L] : [-B,-L], s = g==='d' ? 1 : -1;
      for (let t=0; t<=1; t+=.05) p.push([(1-t)**2*L+2*t*(1-t)*c[0]+t*t*e[0], (1-t)**2*B+2*t*(1-t)*c[1]+t*t*e[1]]);
      for (let x=B; x<fin; x+=.5) p.push([s*x, e[1]]);
    }
    return p.map(q => tourne(q, f));
  }
  function conflit(a, b) {
    if (a.f===b.f) return false;
    if ((ANG[a.f]+180)%360===ANG[b.f] && a.g==='g' && b.g==='g') return false;
    const A = trajet(a.f,a.g,9,12), C = trajet(b.f,b.g,9,12);
    return A.some(p => C.some(q => Math.hypot(p[0]-q[0], p[1]-q[1]) < 1.9));
  }
  const second = (v, sg) => /^(AB3a|AB4)$/.test((sg||{})[v.f]||'');
  // a doit-il laisser passer b ? Renvoie la raison, ou ''
  function cede(a, b, sg) {
    if (!conflit(a,b)) return '';
    const sa = second(a,sg), sb = second(b,sg);
    if (sa && !sb) return sg[a.f]==='AB4' ? 'a un stop' : 'a un cédez-le-passage';
    if (sb && !sa) return '';
    if ((ANG[a.f]+180)%360===ANG[b.f]) return a.g==='g' && b.g!=='g' ? 'tourne à gauche et coupe la route de celui d\'en face' : '';
    return (ANG[a.f]+90)%360===ANG[b.f] ? 'doit la priorité à droite' : '';
  }
  // ordre unique de passage, ou null si plusieurs ordres sont possibles
  function ordre(v, sg) {
    let reste = v.slice(); const o = [];
    while (reste.length) {
      const libres = reste.filter(a => !reste.some(b => b!==a && cede(a,b,sg)));
      if (libres.length!==1) return null;
      o.push(libres[0]); reste = reste.filter(x => x!==libres[0]);
    }
    return o;
  }
  return {trajet, conflit, cede, ordre, tourne};
})();

const Scene3 = (() => {
  const COUL = {rouge:0xd3202f, bleue:0x1f6fd0, jaune:0xf2b705, verte:0x1f9d55, blanc:0xf3f3ee, grise:0x8b9299, gris:0x8b9299, brun:0x8a5a33, violette:0x7a3fb0, orange:0xef7a1a};
  let T, ren, scn, cam, spec, hote, ok = null, objs = [], egoObj, pistes, aplats = [], vue = 'cond', anim = 0, boucle = 0, orbite, pluie, cligno, signes = id => null;
  const cache = {}, calme = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  function init() {
    if (ok!==null) return ok;
    try {
      T = window.THREE; T.ColorManagement.enabled = true; T.ColorManagement.legacyMode = false; ren = new T.WebGLRenderer({antialias:true, powerPreference:'low-power'});
      ren.setPixelRatio(Math.min(devicePixelRatio||1, 2)); ren.outputEncoding = T.sRGBEncoding;
      ren.domElement.setAttribute('aria-hidden','true'); cam = new T.PerspectiveCamera(60, 1.6, .3, 400);
      gestes(ren.domElement); ren.domElement.addEventListener('webglcontextrestored', () => setTimeout(rendu)); ok = true;
    } catch (e) { ok = false; }
    return ok;
  }
  const mat = (c,o) => new T.MeshLambertMaterial(Object.assign({color:c}, o)), uni = c => new T.MeshBasicMaterial({color:c});
  const add = (g, m, x=0, y=0, z=0, p=scn) => { const o = new T.Mesh(g, m); o.position.set(x,y,z); p.add(o); return o; };
  const boite = (w,h,d,c,x,y,z,p) => add(new T.BoxGeometry(w,h,d), c.isMaterial?c:mat(c), x,y,z,p);
  const sol = (w,l,c,x,y,z,p) => { const o = add(new T.PlaneGeometry(w,l), c.isMaterial?c:mat(c), x,y,z,p); o.rotation.x = -Math.PI/2; return o; };
  // fusionne les maillages opaques d'un groupe : 1 draw call par type de matériau
  function fondre(g) {
    const lots = {}; g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert();
    g.traverse(o => { const m = o.material; if (o.isMesh && !o.isInstancedMesh && !m.map && !m.transparent && m.fog && !cligno.includes(m)) { const k = (m.isMeshBasicMaterial?'u':'l')+m.side; (lots[k] = lots[k]||[]).push(o); } });
    Object.values(lots).forEach(l => {
      const P = [], N = [], C = [];
      l.forEach(o => { const m = o.material, q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(), vc = m.vertexColors && q.attributes.color; if (m.flatShading) q.computeVertexNormals(); q.applyMatrix4(inv.clone().multiply(o.matrixWorld));
        const p = q.attributes.position, n = q.attributes.normal; for (let i=0;i<p.count;i++) { P.push(p.getX(i),p.getY(i),p.getZ(i)); N.push(n.getX(i),n.getY(i),n.getZ(i)); if (vc) C.push(vc.getX(i),vc.getY(i),vc.getZ(i)); else C.push(m.color.r,m.color.g,m.color.b); } });
      const b = new T.BufferGeometry(); [['position',P],['normal',N],['color',C]].forEach(([k,a]) => b.setAttribute(k, new T.Float32BufferAttribute(a,3)));
      const M = l[0].material.isMeshBasicMaterial ? T.MeshBasicMaterial : T.MeshLambertMaterial, m = new M({vertexColors:true, side:l[0].material.side});
      l.forEach(o => { o.parent.remove(o); o.geometry.dispose(); o.material.dispose(); }); g.add(new T.Mesh(b, m));
    });
  }
  let taches = [];
  const tache = (x,z,w,l) => taches.push([x,z,w,l]);
  function flou() { if (cache._ombre) return cache._ombre; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), d = x.createImageData(64,64), f = v => { const u = Math.min(1,(1-Math.abs(v/31.5-1))/.45); return u*u*(3-2*u); };
    for (let i=0;i<4096;i++) d.data[i*4+3] = 255*f(i%64)*f(i>>6); x.putImageData(d,0,0); return cache._ombre = new T.CanvasTexture(c); }
  const noir = o => new T.MeshBasicMaterial({color:0, map:flou(), transparent:true, opacity:o, depthWrite:false});
  function poserTaches(nuit) { if (!taches.length) return; const g = new T.PlaneGeometry(1,1); g.rotateX(-Math.PI/2); const im = new T.InstancedMesh(g, noir(nuit?.2:.38), taches.length), m = new T.Matrix4(); taches.forEach(([x,z,w,l],i) => im.setMatrixAt(i, m.makeScale(w,1,l).setPosition(x,.03,z))); im.frustumCulled = false; scn.add(im); }
  function ciel(nuit, gris, fond) {
    const g = new T.SphereGeometry(320,20,14), p = g.attributes.position, C = [], bas = new T.Color(fond), haut = new T.Color(nuit?0x02060f:gris?0x74868f:0x2f8bd0), c = new T.Color();
    for (let i=0;i<p.count;i++) { c.copy(bas).lerp(haut, Math.pow(Math.max(0,Math.min(1,p.getY(i)/210)),.8)); C.push(c.r,c.g,c.b); }
    g.setAttribute('color', new T.Float32BufferAttribute(C,3)); add(g, new T.MeshBasicMaterial({vertexColors:true, side:T.BackSide, fog:false, depthWrite:false})).renderOrder = -1;
    if (nuit || gris) return;
    [[-95,70],[-30,92],[48,78],[115,98]].forEach(([x,y],i) => [[0,0,13],[13,-2,9],[-14,-2,10],[4,5,9]].forEach(([a,b,r]) => add(new T.SphereGeometry(r,10,7), uni(0xffffff), x+a,y+b*.7,-235-i*4).scale.set(1.5,.5,.6)));
  }
  const ANGLE = {S:0,E:90,N:180,W:270};
  function usure(d0, l, f, gou) { const c = new T.Color(gou).lerp(new T.Color(0),.16).getHex(); [-2.55,-.95,.95,2.55].forEach(d => { const [a,b] = Regles.tourne([d,d0],f); sol(.5,l,c,a,.014,b).rotation.z = -ANGLE[f]*Math.PI/180; }); }
  function carrefour(bras, gou) {
    const R = 2.2, bord = spec.nuit?0x3a3a36:0xd6d0bf;
    bras.forEach((f,i) => { const [x,z] = Regles.tourne([0,45],f); sol(8.2,90,bord,x,.005,z).rotation.z = -ANGLE[f]*Math.PI/180; usure(49,84,f,gou); });
    ['S','E','N','W'].forEach((f,i,l) => { if (!bras.includes(f) || !bras.includes(l[(i+1)%4])) return;
      [[3.6,R+.1,gou,.0105],[4,R-.15,bord,.006]].forEach(([k,r,c,y]) => { const pts = [[k,k]]; for (let j=0;j<=8;j++) { const a = -Math.PI/2-j*Math.PI/16; pts.push([k+r+r*Math.cos(a), k+r+r*Math.sin(a)]); }
        const s = new T.Shape(); pts.forEach((q,j) => { const [a,b] = Regles.tourne(q,f); j ? s.lineTo(a,-b) : s.moveTo(a,-b); }); add(new T.ShapeGeometry(s), mat(c), 0,y,0).rotation.x = -Math.PI/2; }); });
  }
  function profil(pts, larg, m, p, y=0) {
    const s = new T.Shape(); pts.forEach(([a,b],i) => i ? s.lineTo(a,b) : s.moveTo(a,b));
    const g = new T.ExtrudeGeometry(s, {depth:larg-.12, bevelEnabled:true, bevelSize:.06, bevelThickness:.06, bevelSegments:2}); g.translate(0,0,-larg/2+.06); g.rotateY(Math.PI/2);
    return add(g, m, 0, y, 0, p); // l’avant du profil (x positif) regarde vers -z
  }
  const roue = (x,z,r,l,p) => { const o = add(new T.CylinderGeometry(r,r,l,16), mat(0x1c1d20), x,r,z,p); o.rotation.z = Math.PI/2; const j = add(new T.CylinderGeometry(r*.55,r*.55,l+.02,10), mat(0xb9bdc2), x,r,z,p); j.rotation.z = Math.PI/2; };
  const ombre = (w,l,p) => sol(w*1.4, l*1.22, noir(.62), 0,.035,0, p);
  function humain(p, c, y=0, echelle=1.08) {
    const g = new T.Group(), peau = 0x9c6845, cap = (r,l,k,x,h,z,a=0) => { const o = add(new T.CapsuleGeometry(r,l,3,8), mat(k), x,h,z,g); o.rotation.x = a; return o; }; p.add(g); g.position.y = y; g.scale.setScalar(echelle);
    [-1,1].forEach(s => { cap(.085,.3,0x27364f,s*.1,.66,-s*.09,s*.38); cap(.068,.32,0x27364f,s*.1,.28,-s*.13+(s<0?.07:0),s<0?-.5:-.05); boite(.12,.08,.27,0xf2f2f2,s*.1,.05,-s*.17-.04,g); // cuisse, mollet, chaussure
      cap(.058,.2,c,s*.25,1.22,s*.05,-s*.4); cap(.045,.24,peau,s*.27,.96,s*.09-.05,-s*.4+.5); });
    cap(.17,.34,c,0,1.14,0).scale.set(1.12,1,.72); add(new T.CylinderGeometry(.055,.06,.12,8), mat(peau), 0,1.46,0,g);
    add(new T.SphereGeometry(.135,14,12), mat(peau), 0,1.62,-.01,g).scale.set(.9,1.12,1); add(new T.SphereGeometry(.15,14,8,0,7,0,1.6), mat(0x1b1512), 0,1.65,.025,g).rotation.x = .35;
    return g;
  }
  function pilote(p, c, y) { boite(.38,.55,.26,c,0,y+.3,.1,p).rotation.x = -.25; add(new T.SphereGeometry(.18,14,12), mat(0xf5f5f5), 0,y+.76,-.02,p); boite(.26,.1,.1,0x222222,0,y+.77,-.15,p); [-1,1].forEach(s => { boite(.1,.1,.55,c,s*.24,y+.36,-.2,p); boite(.14,.14,.5,0x27364f,s*.14,y,-.05,p); }); }
  function halo(coul, x, y, z, e, p) { if (!cache._halo) { const c = document.createElement('canvas'); c.width = c.height = 64; const k = c.getContext('2d'), d = k.createRadialGradient(32,32,2,32,32,32); d.addColorStop(0,'rgba(255,255,255,1)'); d.addColorStop(.25,'rgba(255,255,255,.55)'); d.addColorStop(1,'rgba(255,255,255,0)'); k.fillStyle = d; k.fillRect(0,0,64,64); cache._halo = new T.CanvasTexture(c); }
    const o = new T.Sprite(new T.SpriteMaterial({map:cache._halo, color:coul, transparent:true, depthWrite:false, blending:T.AdditiveBlending})); o.position.set(x,y,z); o.scale.set(e,e,1); p.add(o); }
  function vehicule(t, c) {
    const g = new T.Group(), m = mat(COUL[c]||0x999999), vitre = mat(0x20303d), phare = uni(spec.nuit?0xfff6cf:0xf1f1e2), feuR = uni(0xc01020);
    const bout = (w,y,zav,zar) => [-1,1].forEach(s => { boite(.32,.16,.06,phare,s*w,y,zav,g); boite(.3,.15,.06,feuR,s*w,y,zar,g); });
    if (t==='auto') {
      ombre(2.1,4.3,g); const noirci = 0x24272b, chrome = 0xc9ced3;
      profil([[-2,.34],[1.98,.34],[2.04,.62],[1.93,.84],[1.05,.99],[-1.7,1.03],[-2.03,.9],[-2.06,.6]], 1.75, m, g);
      profil([[-1.72,1],[1.08,.98],[.3,1.46],[-1.12,1.48]], 1.46, vitre, g); boite(1.34,.07,1.36,m,0,1.55,.42,g);
      const montant = (z0,y0,z1,y1,e) => [-1,1].forEach(s => { const o = boite(.07,Math.hypot(z1-z0,y1-y0),e,m,s*.725,(y0+y1)/2,(z0+z1)/2,g); o.rotation.x = Math.atan2(z1-z0,y1-y0); });
      montant(-1.08,1,-.3,1.52,.09); montant(.36,1,.32,1.52,.11); montant(1.72,1,1.12,1.52,.17); // montants avant, milieu, arrière
      [-1,1].forEach(s => { boite(.2,.13,.16,m,s*.93,1.06,-.82,g); boite(.02,.035,.2,chrome,s*.885,.84,.18,g); boite(.02,.44,.02,noirci,s*.88,.72,.38,g); boite(.03,.09,3.2,noirci,s*.875,.4,0,g); }); // rétros, poignées, portes, bas de caisse
      [[-.8,-1.25],[.8,-1.25],[-.8,1.25],[.8,1.25]].forEach(([x,z]) => { add(new T.CylinderGeometry(.41,.41,.05,16), mat(0x101214), x*1.075,.36,z,g).rotation.z = Math.PI/2; roue(x*1.03,z,.33,.2,g); });
      boite(1.66,.18,.1,noirci,0,.44,-2.08,g); boite(1.66,.18,.1,noirci,0,.44,2.1,g); boite(.8,.12,.05,noirci,0,.7,-2.09,g); // pare-chocs, calandre
      [-1,1].forEach(s => { boite(.42,.17,.12,phare,s*.62,.74,-2.03,g); boite(.24,.26,.1,feuR,s*.72,.78,2.06,g); boite(.14,.08,.11,uni(0xff9a1f),s*.5,.71,2.06,g); });
      boite(.5,.12,.03,0xffffff,0,.66,2.11,g); boite(.4,.04,.03,feuR,0,1.44,1.24,g);
      if (spec.nuit || spec.pluie) [-1,1].forEach(s => { halo(0xfff0c8, s*.62,.74,-2.3, spec.nuit?2:1.3, g); halo(0xff2020, s*.72,.78,2.3, .9, g); });
    } else if (t==='bus' || t==='camion' || t==='ambulance') {
      const bus = t==='bus', am = t==='ambulance', l = bus?8.5:am?5:6.5, h = bus?2.7:am?2.1:2.9; ombre(2.5,l+.3,g);
      if (t==='camion') { boite(2.3,2.5,4.6,m,0,1.9,.95,g); boite(2.2,2,1.7,0x2a6fb5,0,1.5,-2.3,g); boite(1.9,.8,.05,vitre,0,1.95,-3.16,g); boite(2.3,.25,6.3,0x303338,0,.6,0,g); }
      else { boite(2.3,h-.4,l,m,0,h/2+.35,0,g); boite(2.33,.65,l*.8,vitre,0,h*.62+.25,am?-1.2+.6:0,g); boite(2.05,.85,.06,vitre,0,h*.62+.2,-l/2-.02,g); boite(1.9,.6,.05,vitre,0,h*.64+.2,l/2+.02,g); boite(2.34,.22,l,bus?0x1f9d55:0xd3202f,0,.95,0,g); }
      if (am) [-1,1].forEach(s => boite(.45,.18,.3,uni(0x2a62ff),s*.6,h+.25,-1,g));
      [[-1,-l*.32],[1,-l*.32],[-1,l*.3],[1,l*.3]].forEach(([x,z]) => roue(x,z,.45,.28,g)); bout(.8,.8,-l/2-.05,l/2+.05);
    } else if (t==='moto' || t==='velo') {
      const mo = t==='moto'; ombre(.8,2,g);
      [-1,1].forEach(s => { const o = add(new T.TorusGeometry(mo?.27:.31, mo?.09:.03, 8, 20), mat(0x1c1d20), 0,mo?.36:.34,s*(mo?.68:.52),g); o.rotation.y = Math.PI/2; });
      if (mo) { boite(.3,.35,1,m,0,.72,-.05,g); boite(.28,.1,.6,0x202020,0,.95,.35,g); boite(.7,.05,.05,0x333333,0,1.08,-.5,g); boite(.2,.2,.05,phare,0,.85,-.72,g); boite(.2,.1,.05,feuR,0,.85,.68,g); }
      else { const d = boite(.05,.05,1,m,0,.68,0,g); d.rotation.x = .15; boite(.5,.04,.04,0x333333,0,1,-.42,g); boite(.05,.5,.05,m,0,.7,.2,g); }
      pilote(g, mo?0x30343a:COUL[c], mo?.98:.92);
    } else if (t==='pieton') { ombre(.7,.7,g); humain(g, COUL[c]); }
    else if (t==='agent') { ombre(.8,.8,g); const h = humain(g, 0x2457a6, 0, 1.2); [-1,1].forEach(s => { boite(.62,.12,.13,0xf5f5f5,s*.5,1.36,0,h); boite(.13,.14,.15,0xffffff,s*.87,1.36,0,h); }); add(new T.CylinderGeometry(.17,.15,.11,14), mat(0x12233f), 0,1.8,0,h); boite(.4,.42,.3,0xdfff3a,0,1.2,0,h); }
    else if (t==='ballon') { ombre(.5,.5,g); add(new T.SphereGeometry(.24,18,14), m, 0,.24,0,g); }
    else if (t==='chien') { ombre(.5,1.1,g); boite(.26,.3,.75,m,0,.5,0,g); boite(.22,.24,.3,m,0,.72,-.48,g); boite(.05,.05,.35,m,0,.72,.45,g); [[-.09,-.28],[.09,-.28],[-.09,.28],[.09,.28]].forEach(([x,z]) => boite(.07,.36,.07,m,x,.18,z,g)); }
    fondre(g); return g;
  }
  const oriente = (o,dx,dz) => { o.rotation.y = Math.atan2(-dx,-dz); };
  function etiquette(txt, fond, encre='#fff') {
    const c = document.createElement('canvas'); c.width = 256; c.height = 96; const x = c.getContext('2d'); x.font = '700 58px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const w = Math.min(250, x.measureText(txt).width+44); x.fillStyle = '#fff'; x.fillRect(128-w/2,8,w,80); x.fillStyle = fond; x.fillRect(128-w/2+5,13,w-10,70); x.fillStyle = encre; x.fillText(txt,128,50);
    const s = new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(c), depthTest:false})); s.scale.set(5.4,2,1); s.renderOrder = 9; s.center.set(.5,-.15); return s;
  }
  function panneau(id, x, z, f, taille=1.7) {
    const g = new T.Group(), [a,b] = f ? Regles.tourne([x,z],f) : [x,z]; g.position.set(a,0,b); if (f) g.rotation.y = {S:0,E:90,N:180,W:270}[f]*Math.PI/180; scn.add(g);
    add(new T.CylinderGeometry(.05,.05,2.6,8), mat(0x9aa0a6), 0,1.3,0,g); const src = signes(id); if (!src) return;
    const pose = t => { const sp = new T.Sprite(new T.SpriteMaterial({map:t, depthTest:false})); sp.scale.set(4.2,4.2,1); sp.position.set(1.2,1.5,0); sp.renderOrder = 8; sp.visible = vue!=='cond'; g.add(sp); aplats.push(sp); const o = add(new T.PlaneGeometry(taille,taille), new T.MeshBasicMaterial({map:t, transparent:true}), 0,2.75,.08,g); const d = add(new T.CircleGeometry(taille*.42,18), mat(0x80868c), 0,2.75,.04,g); d.rotation.y = Math.PI; };
    if (cache[id]) return pose(cache[id]);
    const im = new Image(), la = spec; im.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 256; c.getContext('2d').drawImage(im,0,0,256,256); const t = cache[id] = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; if (la===spec) { pose(t); rendu(); } }; im.src = src;
  }
  function tirets(x, z0, z1, f, larg=.14, long=2, trou=2.6) { for (let z=z0; z<z1; z+=long+trou) { const [a,b] = Regles.tourne([x,z+long/2],f); const o = sol(larg,long,uni(0xf4f4ee),a,.022,b); o.rotation.z = -{S:0,E:90,N:180,W:270}[f]*Math.PI/180; } }
  function zebre(z, f='S') { for (let x=-3; x<=3; x+=1) { const [a,b] = Regles.tourne([x,z],f); const o = sol(.5,2.6,uni(0xf4f4ee),a,.024,b); o.rotation.z = -{S:0,E:90,N:180,W:270}[f]*Math.PI/180; } }
  function palme(vert) { // deux faces, normales vers le ciel : jamais de dessous noir
    const n = 6, P = [], N = [], I = []; for (let i=0;i<=n;i++) { const t = i/n, l = .46*Math.sin(Math.PI*(.1+.88*t)), h = .85*t-2*t*t; [[-l,h-l*.5],[0,h],[l,h-l*.5]].forEach(([x,y]) => { P.push(x,y,-2.7*t); N.push(x*.9,1,-t*.7); }); if (i<n) [0,1].forEach(k => { const a = i*3+k; I.push(a,a+1,a+3, a+1,a+4,a+3, a,a+3,a+1, a+1,a+3,a+4); }); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P,3)); g.setAttribute('normal', new T.Float32BufferAttribute(N,3)); g.setIndex(I); g.normalizeNormals(); return g;
  }
  function cocotier(x,z,h=6) {
    const k = ((x*7+z*3)%5)*.14+.25, tr = new T.CylinderGeometry(.1,.19,h,7,6), p = tr.attributes.position; for (let i=0;i<p.count;i++) { const t = p.getY(i)/h+.5; p.setX(i, p.getX(i)*(t<.02?1.5:1)+k*t*t); } tr.computeVertexNormals(); add(tr, mat(0x9a7f5c), x,h/2,z);
    for (let i=0;i<9;i++) { const o = add(palme(), mat([0x3f9b45,0x2f8740,0x58ab4a][i%3]), x+k,h-.05,z); o.rotation.set(0,i*.698+x,0); o.scale.setScalar(i%2?1:.86); }
    [0,2.1,4.2].forEach(a => add(new T.SphereGeometry(.13,7,6), mat(0x7a5a2c), x+k+.17*Math.cos(a),h-.2,z+.17*Math.sin(a))); tache(x+k+.8,z-.6,4.6,4.2);
  }
  function fare(x,z,c,r=0) { const g = new T.Group(); g.position.set(x,0,z); g.rotation.y = r; scn.add(g); boite(6,2.7,5,c,0,1.35,0,g); tache(x+.6,z-.5,9.5,8.5); const t = add(new T.ConeGeometry(5.3,2.1,4), mat(0xa5482f), 0,3.7,0,g); t.rotation.y = Math.PI/4; boite(1.1,2,.08,0x5b4331,.8,1,2.53,g); boite(1.3,1,.08,0x9fd0e0,-1.4,1.6,2.53,g); boite(.08,1,1.4,0x9fd0e0,-3.03,1.6,0,g); }
  function montagnes(dx) {
    const nuit = spec.nuit, bas = new T.Color(nuit?0x0e2119:0x4d8f55), haut = new T.Color(nuit?0x0b1720:0x5f93a0), c = new T.Color(), m = new T.MeshLambertMaterial({vertexColors:true, flatShading:true});
    [[-70,-170,46,50],[-20,-190,60,66],[35,-180,52,48],[85,-150,44,56],[70,-60,34,40],[95,-10,40,46],[-95,-160,40,34]].forEach(([x,z,r,h],i) => {
      const g = new T.CylinderGeometry(.5,r*1.25,h,20,6,true), p = g.attributes.position, C = [];
      for (let j=0;j<p.count;j++) { const t = p.getY(j)/h+.5, a = Math.atan2(p.getX(j),p.getZ(j)), w = 1.25*r*Math.pow(1-t,1.45)*(1+.3*Math.cos(a*5+i)+.12*Math.cos(a*9+i*2))+.6; p.setXYZ(j, w*Math.sin(a), p.getY(j)-(t>.1?h*.05*(1+Math.cos(a*3+i*4)):0), w*Math.cos(a)); c.copy(bas).lerp(haut,t).multiplyScalar(1+.12*Math.cos(a*5+i)); C.push(c.r,c.g,c.b); }
      g.setAttribute('color', new T.Float32BufferAttribute(C,3)); add(g, m, x+dx,h/2-2,z); });
  }
  function feux(f, etat) { const [x,z] = Regles.tourne([4.7,6.3],f), g = new T.Group(); g.position.set(x,0,z); g.rotation.y = {S:0,E:90,N:180,W:270}[f]*Math.PI/180; scn.add(g); add(new T.CylinderGeometry(.07,.07,2.6,8), mat(0x555b61), 0,1.3,0,g); boite(.6,1.6,.3,0x17191b,0,3.2,0,g);
    [['rouge',0xff2a2a,3.7],['orange',0xffa51e,3.2],['vert',0x2be06f,2.7]].forEach(([n,c,y]) => { const on = etat===n || (etat==='clignote' && n==='orange'), m = uni(on?c:0x33363a); const o = add(new T.CircleGeometry(.2,18), m, 0,y,.16,g); if (on) { const h = add(new T.CircleGeometry(.36,18), new T.MeshBasicMaterial({color:c,transparent:true,opacity:.3}), 0,y,.155,g); if (etat==='clignote') cligno.push(m,h.material); } }); }

  function construire() {
    if (scn) scn.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && !(o.material.map && Object.values(cache).includes(o.material.map))) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
    scn = new T.Scene(); objs = []; taches = []; aplats = []; pistes = new T.Group(); cligno = []; pluie = null;
    const s = spec, nuit = s.nuit, fond = nuit?0x0b1626:s.pluie?0x9fb0b8:0x9fd8ee;
    scn.background = new T.Color(fond); scn.fog = new T.Fog(fond, s.pluie?14:nuit?18:80, s.pluie?95:nuit?85:330);
    scn.add(new T.HemisphereLight(nuit?0x3d5575:0xffffff, nuit?0x101510:0x9aa27e, nuit?1.1:s.pluie?1:1.05)); const so = new T.DirectionalLight(nuit?0x8fa8d0:0xfff3d6, nuit?.2:s.pluie?.45:1.05); so.position.set(-25,40,18); scn.add(so);
    const herbe = nuit?0x1c3322:s.pluie?0x5c8259:0x74aa5c, gou = s.pluie?0x3c4147:nuit?0x33373c:0x5a5e63;
    sol(500,500,herbe,0,-.02,0); montagnes(s.r==='droite'?70:0); ciel(nuit, s.pluie, fond);
    const ez = s.r==='droite' ? 0 : (s.ego===undefined?16:s.ego), ex = s.ex || 1.75;
    if (s.r==='droite') {
      sol(7.4,260,gou,0,.01,-80); sol(9.8,260,nuit?0x2c2a24:0xb7a98a,0,.004,-80); usure(-80,260,'S',gou); sol(200,400,nuit?0x0d2c3d:0x2fb3c4,-112,0,-80); sol(4,400,nuit?0x4a4a3c:0xe9dcb2,-11.5,.004,-80);
      [-3.5,3.5].forEach(x => sol(.12,260,uni(0xf4f4ee),x,.02,-80));
      const m = s.m||'D', plein = x => sol(.13,260,uni(0xf4f4ee),x,.022,-80), tir = x => { for (let z=36; z>-200; z-=(m==='D'?6:4.4)) sol(.13,m==='D'?2.4:3,uni(0xf4f4ee),x,.022,z); };
      if (m==='C') plein(0); if (m==='D') tir(0); if (m==='Mg') { plein(-.14); tir(.14); } if (m==='Mc') { tir(-.14); plein(.14); }
      if (s.zebra) { sol(7,3.4,gou,0,.0215,s.zebra); zebre(s.zebra); }
      for (let z=26; z>-130; z-=17) { cocotier(-8.6-(Math.abs(z)%5)*.4,z,5.5+(Math.abs(z)%3)); if (s.nu) continue; if (z<14 && z%2) fare(13,z-6,[0xf0e2c0,0xbfe0d8,0xf3c7a8][Math.abs(z)%3],-Math.PI/2); else cocotier(8.5,z-4,5); }
      if (s.sg1) panneau(s.sg1,5.4,s.zebra-1.6);
    } else {
      const bras = s.r==='Td'?['S','N','E']:s.r==='Tg'?['S','N','W']:['S','N','E','W'];
      if (s.r==='rond') {
        bras.forEach(f => { const [x,z] = Regles.tourne([0,50],f); const w = f==='S'||f==='N'; sol(w?7.4:84,w?84:7.4,gou,x,.01,z); tirets(0,13,70,f); if (f!=='S') panneau('AB25',5,15,f,1.5); });
        add(new T.CircleGeometry(11,48), mat(gou), 0,.013,0).rotation.x = -Math.PI/2; const il = add(new T.CylinderGeometry(4.8,5,.35,40), mat(0xd9d5c8), 0,.17,0); add(new T.CylinderGeometry(4.5,4.5,.4,40), mat(herbe), 0,.2,0); cocotier(0,0,5); cocotier(1.6,1.2,4); bras.forEach(f => { for (let x=.5;x<3.6;x+=.8) { const [a,b] = Regles.tourne([x,11.4],f), o = sol(.5,.35,uni(0xf4f4ee),a,.024,b); o.rotation.z = -{S:0,E:90,N:180,W:270}[f]*Math.PI/180; } });
      } else {
        bras.forEach(f => { const [x,z] = Regles.tourne([0,45],f), w = f==='S'||f==='N'; sol(w?7.4:90,w?90:7.4,gou,x,.01,z); tirets(0,7,70,f);
          const p = (s.sg||{})[f]; if (p==='AB4' || s.feu) { const [a,b] = Regles.tourne([1.85,5.6],f), o = sol(3.3,.45,uni(0xf4f4ee),a,.023,b); o.rotation.z = -{S:0,E:90,N:180,W:270}[f]*Math.PI/180; }
          if (p==='AB3a') for (let q=.6;q<3.5;q+=.8) { const [a,b] = Regles.tourne([q,5.5],f), o = sol(.5,.4,uni(0xf4f4ee),a,.023,b); o.rotation.z = -{S:0,E:90,N:180,W:270}[f]*Math.PI/180; }
          if (s.feu) feux(f, s.feu==='clignote'?'clignote':(w?s.feu:(s.feu==='rouge'?'vert':'rouge'))); });
        carrefour(bras, gou); if (s.zE) zebre(8.8,'E');
      }
      Object.entries(s.sg||{}).forEach(([f,id]) => panneau(id, s.r==='rond'?5:4.8, s.r==='rond'?14.5:7.2, f));
      [[-15,-15,0xf0e2c0],[16,-16,0xbfe0d8],[-16,15,0xf3c7a8],[17,18,0xe7e2d6]].forEach(([x,z,c],i) => { const k = s.r==='rond'?1.35:1; fare(x*k,z*k,c,i*.4); cocotier(x*k*.62,z*k*.74,5+i*.4); cocotier(x*k*1.5,z*k*.8,6); });
    }
    poserTaches(nuit); fondre(scn);
    egoObj = vehicule('auto','jaune'); egoObj.position.set(ex,0,ez); scn.add(egoObj); const te = etiquette('Toi','#111418','#ffd21f'); te.position.set(0,3.4,0); egoObj.add(te); egoObj.userData = {ego:1, eti:te, f:'S', g:s.clig||'t'};
    (s.v||[]).forEach(v => { const o = vehicule(v.t, v.c); let x, z, dx = 0, dz = -1;
      if (v.f) { [x,z] = Regles.tourne([1.75,v.d],v.f); [dx,dz] = Regles.tourne([0,-1],v.f); }
      else if (v.a!==undefined) { const a = v.a*Math.PI/180; x = 8*Math.sin(a); z = 8*Math.cos(a); dx = Math.cos(a); dz = -Math.sin(a); }
      else { x = v.x; z = v.z; if (v.dir===-1) dz = 1; if (/^(pieton|chien|agent)$/.test(v.t)) { dx = s.zE ? 0 : -1; dz = s.zE ? (v.z>0?-1:1) : 0; } }
      o.position.set(x,0,z); oriente(o,dx,dz); o.userData = Object.assign({}, v); scn.add(o); objs.push(o); if (v.t==='agent') { const e = etiquette('Agent','#0a4ea2'); e.position.set(0,2.6,0); e.scale.multiplyScalar(.55); o.add(e); }
      if (v.f && v.d>0 && v.nom) { const e = etiquette(v.nom, '#'+new T.Color(COUL[v.c]).getHexString(), /jaune|blanc/.test(v.c)?'#111':'#fff'); e.position.set(0,v.t==='moto'?2.9:3.4,0); o.add(e); o.userData.eti = e; } });
    if (s.fleches) [{f:'S',g:s.go||'t',c:'jaune',d:ez}].concat(s.v).forEach(v => { const p = Regles.trajet(v.f,v.g,v.d-3,11), m = new T.MeshBasicMaterial({color:COUL[v.c], transparent:true, opacity:.95}); p.forEach(([x,z],i) => { if (i%3===0 && i<p.length-3) { const o = add(new T.CircleGeometry(.24,10), m, x,.05,z,pistes); o.rotation.x = -Math.PI/2; } }); const a = p[p.length-4], b = p[p.length-1], tr = new T.Shape(); tr.moveTo(0,1.1); tr.lineTo(.85,-.5); tr.lineTo(-.85,-.5); const o = add(new T.ShapeGeometry(tr), m, b[0],.055,b[1],pistes); o.rotation.order = 'YXZ'; o.rotation.x = -Math.PI/2; o.rotation.y = Math.atan2(-(b[0]-a[0]),-(b[1]-a[1])); });
    scn.add(pistes);
    if (nuit) { const sp = new T.SpotLight(0xfff2cc, 7, 60, .5, .6, .8); sp.position.set(ex,1,ez-2); sp.target.position.set(ex,0,ez-22); scn.add(sp, sp.target); }
    if (s.pluie) { const n = 700, a = new Float32Array(n*6); for (let i=0;i<n;i++) { const x = (Math.random()-.5)*34, y = Math.random()*14, z = ez-Math.random()*34+4; a.set([x,y,z,x+.05,y+.55,z],i*6); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(a,3)); pluie = new T.LineSegments(g, new T.LineBasicMaterial({color:0xe8f3f7,transparent:true,opacity:.5})); scn.add(pluie); }
    camera(s.cam||vue0);
  }
  let vue0 = 'cond';
  function camera(v) {
    vue = v; const s = spec, ez = egoObj.position.z, droite = s.r==='droite'; const haut = v!=='cond'; egoObj.visible = haut; pistes.visible = haut; aplats.forEach(o => o.visible = haut); objs.forEach(o => { if (o.userData.eti) o.userData.eti.visible = haut; });
    if (v==='cond') { cam.fov = 58; cam.position.set(egoObj.position.x-.35,1.32,ez-.1); cam.lookAt(egoObj.position.x-.6,1.15,ez-20); }
    else { orbite = orbite && v==='libre' ? orbite : {x:0, z:droite?(s.cz||-5):Math.max(0,(ez-9)*.7), a:0, h:v==='haut'?1.18:.6, d:droite?30:s.r==='rond'?46:38}; place(); }
    cam.updateProjectionMatrix(); taille();
  }
  function place() { const o = orbite; cam.fov = 45; cam.position.set(o.x+o.d*Math.cos(o.h)*Math.sin(o.a), o.d*Math.sin(o.h), o.z+o.d*Math.cos(o.h)*Math.cos(o.a)); cam.lookAt(o.x,0,o.z); cam.updateProjectionMatrix(); }
  function gestes(c) { let p = {}, e0 = 0; c.style.touchAction = 'pan-y'; const fin = e => { delete p[e.pointerId]; e0 = 0; };
    c.addEventListener('pointerdown', e => { if (vue==='cond') return; p[e.pointerId] = [e.clientX,e.clientY]; try { c.setPointerCapture(e.pointerId); } catch(_) {} });
    c.addEventListener('pointermove', e => { if (!p[e.pointerId]) return; const a = p[e.pointerId]; p[e.pointerId] = [e.clientX,e.clientY]; const k = Object.values(p); if (k.length>1) { const d = Math.hypot(k[0][0]-k[1][0],k[0][1]-k[1][1]); if (e0) orbite.d = Math.max(14,Math.min(70,orbite.d*e0/d)); e0 = d; } else { orbite.a -= (e.clientX-a[0])*.008; orbite.h = Math.max(.2,Math.min(1.5,orbite.h+(e.clientY-a[1])*.006)); } place(); rendu(); });
    ['pointerup','pointercancel'].forEach(t => c.addEventListener(t, fin)); }
  function taille() { if (!hote || !ok) return; const w = hote.clientWidth, h = hote.clientHeight; if (!w || !h) return; ren.setSize(w,h,false); ren.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:pan-y'; cam.aspect = w/h; cam.updateProjectionMatrix(); rendu(); }
  function rendu() { if (ok && scn && hote) ren.render(scn,cam); }
  function tourner() { cancelAnimationFrame(boucle); if (!ok || calme() || !(pluie || cligno.length)) return; let der = 0; const pas = t => { if (!hote || !hote.isConnected) return; boucle = requestAnimationFrame(pas); if (t-der<40 || document.hidden) return; der = t; if (pluie) { const a = pluie.geometry.attributes.position; for (let i=1;i<a.array.length;i+=6) { a.array[i] -= .8; a.array[i+3] -= .8; if (a.array[i]<0) { a.array[i] += 14; a.array[i+3] += 14; } } a.needsUpdate = true; } if (cligno.length) { const on = t%1000<550; cligno[0].color.set(on?0xffa51e:0x33363a); cligno.forEach((m,i) => { if (m.transparent) m.visible = on; else m.color.set(on?0xffa51e:0x33363a); }); } rendu(); }; boucle = requestAnimationFrame(pas); }
  /* secours sans WebGL : vue du dessus en SVG */
  function plan(s) {
    const d = s.r==='droite', ez = d?0:(s.ego===undefined?16:s.ego), cs = c => '#'+('00000'+(COUL[c]||0x999999).toString(16)).slice(-6), R = (x,z,w,l,c,a=0) => `<rect x="${x-w/2}" y="${z-l/2}" width="${w}" height="${l}" rx=".5" fill="${c}" stroke="#fff" stroke-width=".25" transform="rotate(${a} ${x} ${z})"/>`;
    let o = `<rect x="-30" y="-30" width="60" height="60" fill="#74aa5c"/>`; if (s.r!=='rond' || 1) o += `<rect x="-3.7" y="-30" width="7.4" height="60" fill="#5a5e63"/>`; if (!d) { const x0 = s.r==='Td'?0:-30, x1 = s.r==='Tg'?0:30; o += `<rect x="${x0}" y="-3.7" width="${x1-x0}" height="7.4" fill="#5a5e63"/>`; } if (s.r==='rond') o += `<circle r="11" fill="#5a5e63"/><circle r="5" fill="#74aa5c" stroke="#fff" stroke-width=".4"/>`;
    o += `<path d="M0-30V30" stroke="#fff" stroke-width=".2" stroke-dasharray="2 2"/>`; if (s.zebra) for (let x=-3;x<=3;x++) o += `<rect x="${x-.25}" y="${s.zebra-1.3}" width=".5" height="2.600" fill="#fff"/>`;
    (s.v||[]).forEach(v => { let x = v.x, z = v.z, a = 0; if (v.f) { [x,z] = Regles.tourne([1.75,v.d],v.f); a = -{S:0,E:90,N:180,W:270}[v.f]; } else if (v.a!==undefined) { x = 8*Math.sin(v.a*Math.PI/180); z = 8*Math.cos(v.a*Math.PI/180); a = 90-v.a; } const t = {bus:[2.4,8],camion:[2.4,6.5],moto:[.9,2.2],velo:[.8,2],pieton:[1,1],ballon:[.7,.7],chien:[.6,1.2]}[v.t]||[1.9,4.2]; o += R(x,z,t[0],t[1],cs(v.c),a); });
    o += R(s.ex||1.75,ez,1.9,4.2,'#f2b705'); const w = d?`-22 -30 44 34`:`-24 -20 48 42`; return `<svg viewBox="${w}" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">${o}<text x="${(s.ex||1.75)+1.6}" y="${ez}" font-size="2" font-weight="700" fill="#fff">Toi</text></svg>`;
  }
  return {
    set signes(f) { signes = f; }, dispo: init, COUL,
    monter(el, s, v) { hote = el; spec = s; cancelAnimationFrame(boucle); cancelAnimationFrame(anim); if (!init()) { el.innerHTML = plan(s); return false; } vue0 = v||'cond'; orbite = null; el.prepend(ren.domElement); construire(); if (v) camera(v); taille(); tourner(); return true; },
    vue(v) { if (!ok) return; camera(v); taille(); }, get mode() { return vue; }, taille, rendu,
    arreter() { cancelAnimationFrame(boucle); cancelAnimationFrame(anim); hote = null; },
    objet: i => i==='ego' ? egoObj : objs[i], ajouter: f => { f(T, scn, {add,sol,boite,uni,mat}); rendu(); },
    /* fait passer les véhicules l'un après l'autre */
    passer(ordre, fini) { if (!ok) return fini&&fini(); cancelAnimationFrame(anim); pistes.visible = false; const L = ordre.map(v => ({o:v.ego?egoObj:objs[v.i], p:Regles.trajet(v.f,v.g,v.d,26)})); if (calme()) { L.forEach(({o,p}) => { const q = p[p.length-1]; o.position.set(q[0],0,q[1]); }); rendu(); return fini&&fini(); }
      const t0 = performance.now(), dur = 2300, dec = 1500; const pas = t => { let reste = false; L.forEach(({o,p},i) => { let k = (t-t0-i*dec)/dur; if (k<1) reste = true; k = Math.max(0,Math.min(1,k)); k = k*k*(3-2*k); const j = k*(p.length-1), a = Math.floor(j), b = Math.min(p.length-1,a+1), u = j-a; const x = p[a][0]+(p[b][0]-p[a][0])*u, z = p[a][1]+(p[b][1]-p[a][1])*u; o.position.set(x,0,z); const A = p[Math.max(0,a-1)], B = p[Math.min(p.length-1,a+2)]; if (k>0) oriente(o,B[0]-A[0],B[1]-A[1]); }); rendu(); if (reste && hote) anim = requestAnimationFrame(pas); else fini&&fini(); }; anim = requestAnimationFrame(pas); },
    animer(f) { cancelAnimationFrame(anim); const t0 = performance.now(); const pas = t => { if (!hote) return; const suite = f((t-t0)/1000); rendu(); if (suite) anim = requestAnimationFrame(pas); }; anim = requestAnimationFrame(pas); },
    suivre(x,y,z,lx,ly,lz,fov=50) { cam.fov = fov; cam.position.set(x,y,z); cam.lookAt(lx,ly,lz); cam.updateProjectionMatrix(); egoObj.visible = true; vue = 'suivi'; }
  };
})();
if (typeof module!=='undefined') module.exports = Regles;
