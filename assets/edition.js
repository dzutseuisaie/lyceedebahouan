/* Lycée de Bahouan - mode édition du super administrateur.
   Sur n'importe quelle page publique, le super administrateur voit le bouton « Modifier cette page » :
   cliquer un texte ou une image l'ouvre pour modification. Le résultat est enregistré dans Firestore (contenu_site)
   et s'affiche ensuite pour tous les visiteurs, sur tous les appareils. Aucun code à toucher.
     contenu_site/remplacements     { h<empreinte> : { o: texte d'origine, n: nouveau texte, p: page, t: date } }
     contenu_site/images_remplacees { i<empreinte> : { o: image d'origine, n: nouvelle image, p: page, t: date } }
     contenu_site/textes_<page>     (textes déjà balisés data-cms : même emplacement que l'éditeur « Textes des pages ») */
(function(){
if (window.__edition) return; window.__edition = 1;
const norm = s => String(s).replace(/\s+/g, ' ').trim();
const hach = s => { let h = 2166136261; s = norm(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + s.length.toString(36); };
const SEL = 'h1,h2,h3,h4,h5,h6,p,li,span,a,button,label,summary,td,th,small,b,strong,em,cite,blockquote,figcaption,dt,dd,legend,div';
const OK = { BR: 1, B: 1, STRONG: 1, EM: 1, I: 1, U: 1 };
const exclu = el => el.closest('script,style,noscript,select,textarea,input,.panel,.dock,.ed-ui,#intro,svg,[contenteditable],[data-noedit]');
function candidat(el){
  if (exclu(el)) return false;
  for (const c of el.children) if (!OK[c.tagName]) return false;
  const t = norm(el.textContent); if (t.length < 2 || !/[A-Za-zÀ-ÿ]{2}/.test(t)) return false;
  if (!el.firstChild) return false;
  /* au moins un nœud texte direct (sinon c'est un simple conteneur de balises de mise en forme) */
  return [...el.childNodes].some(n => n.nodeType === 3 && norm(n.textContent).length > 1);
}
const lang = () => { try { return (new URLSearchParams(location.search).get('lang') || localStorage.getItem('bhn_lang') || 'fr').slice(0, 2); } catch(e){ return 'fr'; } };
const page = () => (window.CMS ? CMS.page() : 'index');

/* ---------- lecture des remplacements (visiteurs : lecture publique, mise en cache 2 minutes) ---------- */
let TXT = {}, IMG = {};
async function charger(force){
  if (!window.DB) return;
  try { const c = JSON.parse(sessionStorage.getItem('bhn_ed') || 'null'); if (!force && c && Date.now() - c.t < 120000) { TXT = c.txt; IMG = c.img; return; } } catch(e){}
  try {
    const [a, b] = await Promise.all([DB.collection('contenu_site').doc('remplacements').get(), DB.collection('contenu_site').doc('images_remplacees').get()]);
    TXT = a.exists ? a.data() : {}; IMG = b.exists ? b.data() : {};
    sessionStorage.setItem('bhn_ed', JSON.stringify({ t: Date.now(), txt: TXT, img: IMG }));
  } catch(e){}
}
const propre = h => (window.CMS && CMS.clean) ? CMS.clean(h) : h;
function appliquer(racine){
  const fr = lang() === 'fr';
  if (fr && Object.keys(TXT).length) (racine || document).querySelectorAll(SEL).forEach(el => {
    if (el.hasAttribute('data-cms') || el.dataset.edO) return; if (!candidat(el)) return;
    const e = TXT['h' + hach(el.innerHTML)]; if (e && typeof e.n === 'string' && e.n.trim()) { el.dataset.edO = el.innerHTML; el.innerHTML = propre(e.n); }
  });
  if (Object.keys(IMG).length) {
    (racine || document).querySelectorAll('img').forEach(im => { const s = im.getAttribute('src'); if (!s || im.dataset.edO) return; const e = IMG['i' + hach(s)]; if (e && e.n) { im.dataset.edO = s; im.removeAttribute('srcset'); im.src = e.n; } });
    (racine || document).querySelectorAll('[style*="background-image"]').forEach(el => { const m = /url\((['"]?)([^'")]+)\1\)/.exec(el.getAttribute('style') || ''); if (!m || el.dataset.edB) return; const e = IMG['i' + hach(m[2])]; if (e && e.n) { el.dataset.edB = m[2]; el.style.backgroundImage = 'url("' + e.n + '")'; } });
  }
}
let tour = 0;
const passe = () => { clearTimeout(tour); tour = setTimeout(() => appliquer(), 120); };
async function demarrer(){
  await charger(); appliquer();
  setTimeout(appliquer, 700); setTimeout(appliquer, 2000);
  try { new MutationObserver(passe).observe(document.body, { childList: true, subtree: true }); setTimeout(() => { }, 0); } catch(e){}
  superAdmin();
}

/* ---------- mode édition (super administrateur seulement) ---------- */
async function superAdmin(){
  try { if (window.Session && Session.ready) await Session.ready; } catch(e){}
  if (!window.Session || Session.role !== 'super') return;
  const bar = document.createElement('div'); bar.className = 'ed-ui ed-bar';
  bar.innerHTML = '<button type="button" id="ed-tog">✏️ Modifier cette page</button>';
  document.body.appendChild(bar);
  const tog = bar.firstChild; let on = false;
  const set = v => { on = v; document.body.classList.toggle('ed-on', on); tog.textContent = on ? '✔ Terminer la modification' : '✏️ Modifier cette page'; tog.classList.toggle('on', on); };
  tog.onclick = () => set(!on);
  if (/[?&]edition=1/.test(location.search)) set(true);
  document.addEventListener('click', e => {
    if (!on || e.target.closest('.ed-ui')) return;
    const im = e.target.closest('img'); 
    if (im && !exclu(im)) { e.preventDefault(); e.stopPropagation(); return editerImage(im); }
    const bg = e.target.closest('[style*="background-image"]'); 
    let el = e.target;
    while (el && el !== document.body && !candidat(el)) el = el.parentElement;
    if (el && el !== document.body) { e.preventDefault(); e.stopPropagation(); return editerTexte(el); }
    if (bg && !exclu(bg)) { e.preventDefault(); e.stopPropagation(); return editerImage(bg); }
  }, true);
  document.addEventListener('mouseover', e => { if (!on) return; document.querySelectorAll('.ed-h').forEach(x => x.classList.remove('ed-h')); if (e.target.closest('.ed-ui')) return; let el = e.target; if (el.closest('img') && !exclu(el)) { el.closest('img').classList.add('ed-h'); return; } while (el && el !== document.body && !candidat(el)) el = el.parentElement; if (el && el !== document.body) el.classList.add('ed-h'); });
}
function fenetre(titre, corps, ok){
  const f = document.createElement('div'); f.className = 'ed-ui ed-fond';
  f.innerHTML = '<div class="ed-fen" role="dialog" aria-label="' + titre + '"><h3>' + titre + '</h3>' + corps + '<p class="ed-msg" role="status"></p></div>';
  document.body.appendChild(f); f.addEventListener('click', e => { if (e.target === f) f.remove(); }); return f;
}
const msg = (f, t, err) => { const m = f.querySelector('.ed-msg'); m.textContent = t; m.style.color = err ? '#b3261e' : '#18794e'; };
const enHtml = t => propre(String(t).replace(/\n/g, '<br>'));

function editerTexte(el){
  const cms = el.getAttribute('data-cms'); const origine = el.dataset.edO !== undefined ? el.dataset.edO : el.innerHTML;
  const cle = 'h' + hach(origine);
  const f = fenetre('Modifier ce texte', '<textarea id="ed-t" rows="6"></textarea><p class="ed-aide">Mise en forme permise : &lt;b&gt;gras&lt;/b&gt;, &lt;em&gt;italique doré&lt;/em&gt;, &lt;u&gt;souligné&lt;/u&gt;. Un saut de ligne fait un retour à la ligne.</p><div class="ed-btns"><button class="ed-ok" type="button">Enregistrer</button> <button class="ed-raz" type="button">Rétablir l\'original</button> <button class="ed-non" type="button">Annuler</button></div>');
  f.querySelector('#ed-t').value = propre(el.innerHTML).replace(/<br\s*\/?>/gi, '\n').replace(/[ \t]+/g, ' ').trim(); f.querySelector('#ed-t').focus();
  f.querySelector('.ed-non').onclick = () => f.remove();
  const enreg = async nv => {
    try {
      if (cms) { await DB.collection('contenu_site').doc(CMS.docId(page())).set({ [cms]: nv }, { merge: true }); if (CMS.oublier) CMS.oublier(); }
      else await DB.collection('contenu_site').doc('remplacements').set({ [cle]: nv ? { o: norm(origine).slice(0, 300), n: nv, p: page(), t: Date.now() } : firebase.firestore.FieldValue.delete() }, { merge: true });
      sessionStorage.removeItem('bhn_ed'); return true;
    } catch(e){ msg(f, 'Enregistrement refusé : ' + (e.code || e.message) + '. Vérifiez que vous êtes connecté en super administrateur.', true); return false; }
  };
  f.querySelector('.ed-ok').onclick = async () => { const v = enHtml(f.querySelector('#ed-t').value); if (!norm(v)) return msg(f, 'Le texte ne peut pas être vide.', true); if (await enreg(v)) { if (el.dataset.edO === undefined) el.dataset.edO = origine; el.innerHTML = v; msg(f, 'Enregistré : visible pour tous.'); setTimeout(() => f.remove(), 700); } };
  f.querySelector('.ed-raz').onclick = async () => { if (cms) { if (await enreg('')) { msg(f, 'Rétabli : rechargez la page.'); setTimeout(() => location.reload(), 700); } return; } if (await enreg(null)) { el.innerHTML = origine; delete el.dataset.edO; msg(f, 'Texte d\'origine rétabli.'); setTimeout(() => f.remove(), 600); } };
}
function editerImage(el){
  const estImg = el.tagName === 'IMG'; let src = estImg ? (el.dataset.edO || el.getAttribute('src')) : (el.dataset.edB || ((/url\((['"]?)([^'")]+)\1\)/.exec(el.getAttribute('style') || '') || [])[2] || ''));
  const cle = 'i' + hach(src);
  const f = fenetre('Changer cette image', '<p class="ed-aide">Choisissez une nouvelle image (JPG, PNG ou WebP). Elle remplace l\'ancienne partout où celle-ci apparaît sur le site.</p><input type="file" id="ed-f" accept="image/*"><div class="ed-btns"><button class="ed-ok" type="button">Envoyer et remplacer</button> <button class="ed-raz" type="button">Rétablir l\'image d\'origine</button> <button class="ed-non" type="button">Annuler</button></div>');
  f.querySelector('.ed-non').onclick = () => f.remove();
  const poser = u => { if (estImg) { el.removeAttribute('srcset'); el.src = u; } else el.style.backgroundImage = 'url("' + u + '")'; };
  f.querySelector('.ed-ok').onclick = async () => {
    const fi = f.querySelector('#ed-f').files[0]; if (!fi) return msg(f, 'Choisissez d\'abord une image.', true);
    msg(f, 'Envoi en cours…');
    try { const u = await uploadToCloudinary(fi); await DB.collection('contenu_site').doc('images_remplacees').set({ [cle]: { o: src, n: u, p: page(), t: Date.now() } }, { merge: true }); sessionStorage.removeItem('bhn_ed'); if (estImg) el.dataset.edO = src; else el.dataset.edB = src; poser(u); msg(f, 'Image remplacée pour tous les visiteurs.'); setTimeout(() => f.remove(), 800); }
    catch(e){ msg(f, 'Échec : ' + (e.code || e.message), true); }
  };
  f.querySelector('.ed-raz').onclick = async () => { try { await DB.collection('contenu_site').doc('images_remplacees').set({ [cle]: firebase.firestore.FieldValue.delete() }, { merge: true }); sessionStorage.removeItem('bhn_ed'); poser(src); msg(f, 'Image d\'origine rétablie.'); setTimeout(() => f.remove(), 600); } catch(e){ msg(f, 'Échec : ' + (e.code || e.message), true); } };
}

window.BHN_EDITION = { hach, recharger: async () => { await charger(true); appliquer(); } };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer); else demarrer();
})();
