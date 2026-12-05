/* Lycée de Bahouan - Installer les cours sur Cloudinary (super administrateur).
   Les PDF partent sur Cloudinary (rien dans le code du site) ; le catalogue (chapitres, leçons, liens) est écrit dans Firestore :
   - cours_catalogue/{niveau}-{k} : { titre, niveau, k, base:'', chapitres:[{ id, titre, lecons:[{ id, titre, fichiers:[{ u, type, p, n, b }] }] }] }
   - cours_catalogue/index        : { cles: ['2/eleve-math', ...] }
   Les identifiants de chapitres et de leçons sont conservés d'un envoi à l'autre (les leçons déjà ouvertes aux élèves ne se perdent pas). */
(function(){
const A = window.ADM; if (!A) return;
const S = window.SITE, esc = window.esc, $ = (s, r) => (r || document).querySelector(s), B = window.BHN_PROG;
const MAX = 10 * 1024 * 1024;   /* limite habituelle d'un fichier sur l'offre gratuite de Cloudinary */
const EXT = /\.(pdf|docx?|pptx?)$/i, estPdf = n => /\.pdf$/i.test(n), ignore = n => /^(~\$|\.)/.test(n) || /^(thumbs\.db|desktop\.ini)$/i.test(n);
const slug = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const propre = n => String(n || '').replace(/\.(pdf|docx?|pptx?)$/i, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
const natur = (a, b) => String(a).localeCompare(String(b), 'fr', { numeric: true, sensitivity: 'base' });
const mo = n => (n / 1048576).toFixed(n > 1048576 * 10 ? 0 : 1).replace('.', ',') + ' Mo';
const reserve = el => { el.innerHTML = '<h1>Réservé</h1><div class="vide-app">Cette section est réservée au super administrateur.</div>'; };

/* Dossier choisi : racine / chapitre / leçon.pdf   ou   racine / chapitre / leçon / (Cours|Exercices|…).pdf */
function lireDossier(fichiers) {
  const items = [], ignores = [];
  [...fichiers].forEach(f => {
    if (ignore(f.name)) return;
    if (!EXT.test(f.name)) { ignores.push(f.name); return; }
    const parts = (f.webkitRelativePath || f.name).split('/').filter(Boolean), rel = parts.slice(1);
    let chap = 'Documents', lecon = propre(f.name), type = 'Cours';
    if (rel.length === 2) { chap = propre(rel[0]); }
    else if (rel.length >= 3) { chap = propre(rel[0]); lecon = propre(rel[1]); type = propre(rel[rel.length - 1]) || 'Cours'; }
    items.push({ chap, lecon, type, file: f, ordre: parts.join('/') });
  });
  items.sort((a, b) => natur(a.ordre, b.ordre));
  return { items, ignores };
}

/* Envoi d'un fichier sur Cloudinary : PDF en type « image » (miniature de la 1re page), Word et PowerPoint en type « raw » */
const attendre = ms => new Promise(r => setTimeout(r, ms));
async function envoyer(file, dossier) {
  let derniere = '';
  for (let essai = 0; essai < 5; essai++) {
    if (essai) await attendre(2000 * essai);                                   /* pause plus longue à chaque nouvel essai */
    if (navigator.onLine === false) await new Promise(r => { const t = setTimeout(r, 120000); addEventListener('online', () => { clearTimeout(t); r(); }, { once: true }); });   /* hors connexion : on attend le retour du réseau */
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 240000);
    try {
      const fd = new FormData(); fd.append('file', file, 'cours-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + ((file.name.match(/\.[A-Za-z0-9]{2,5}$/) || [''])[0].toLowerCase()));   /* nom court : les noms de 150 caractères et plus faisaient échouer l'envoi */ fd.append('upload_preset', S.cloudinary.uploadPreset); fd.append('folder', dossier);
      const r = await fetch('https://api.cloudinary.com/v1_1/' + S.cloudinary.cloudName + '/' + (estPdf(file.name) ? 'image' : 'raw') + '/upload', { method: 'POST', body: fd, signal: ctl.signal });
      const d = await r.json();
      if (d.secure_url) return { u: d.secure_url, p: d.pages || 0 };
      derniere = (d.error && d.error.message) || 'refusé par Cloudinary';
      if (/size|large|taille|not allowed|invalid|preset/i.test(derniere)) break;   /* inutile de réessayer : le fichier ou le réglage est en cause */
    } catch(e) { derniere = e && e.name === 'AbortError' ? 'trop lent (plus de 4 min)' : 'réseau : ' + ((e && e.message) || 'connexion interrompue'); }
    finally { clearTimeout(t); }
  }
  throw new Error(derniere);
}

/* Fusion dans le catalogue : on garde les identifiants existants */
function fusionner(cat, ajouts) {
  const num = (re, ids) => ids.reduce((m, id) => { const x = String(id).match(re); return x ? Math.max(m, +x[1]) : m; }, 0);
  let nc = num(/^c(\d+)$/, cat.chapitres.map(c => c.id));
  ajouts.forEach(a => {
    let ch = cat.chapitres.find(c => slug(c.titre) === slug(a.chap));
    if (!ch) { ch = { id: 'c' + (++nc), titre: a.chap, lecons: [] }; cat.chapitres.push(ch); }
    let le = ch.lecons.find(l => slug(l.titre) === slug(a.lecon));
    if (!le) { const nl = num(/-l(\d+)$/, ch.lecons.map(l => l.id)); le = { id: ch.id + '-l' + (nl + 1), titre: a.lecon, fichiers: [] }; ch.lecons.push(le); }
    const fi = { u: a.u, type: a.type, n: a.file.name, b: a.file.size }; if (a.p) fi.p = a.p;
    const i = le.fichiers.findIndex(x => slug(x.type) === slug(a.type));
    if (i >= 0) le.fichiers[i] = fi; else le.fichiers.push(fi);
  });
  return cat;
}

A.def('cours_biblio', 'Installer des cours', async el => {
  if (!A.estSuper()) return reserve(el);
  if (!B || !window.DB) { el.innerHTML = '<h1>Installer des cours</h1><div class="vide-app">Base de données indisponible.</div>'; return; }
  let items = [], occupe = false;
  el.innerHTML = '<h1>Installer des cours</h1>' +
    '<p class="sous">Les PDF des programmes sont envoyés sur Cloudinary et n\'alourdissent pas le site. Le site ne garde que la liste des chapitres et des leçons. Ensuite, chaque enseignant coche les chapitres de sa classe dans « Programme et leçons ».</p>' +
    '<div class="carte-app"><div class="filtres"><label>Niveau<select id="cb-n">' + L.options(L.NIVEAUX.map(x => x[1]), '', 'Choisir…') + '</select></label><label>Matière<select id="cb-m"><option value="">Choisir…</option>' + S.matieres.map(m => '<option value="' + esc(m.k) + '">' + esc(m.l) + '</option>').join('') + '</select></label></div>' +
    '<p><b>1. Choisir le dossier de la matière</b><br><small>Organisation attendue : <i>Dossier de la matière / Chapitre / Leçon.pdf</i> (ou <i>Chapitre / Leçon / Cours.pdf</i>, <i>Exercices.pdf</i>…). Formats acceptés : PDF, Word (.doc, .docx) et PowerPoint (.ppt, .pptx). Les autres fichiers sont ignorés.</small></p>' +
    '<p><input type="file" id="cb-dossier" webkitdirectory multiple></p>' +
    '<details><summary class="petit-lien">Ou ajouter des fichiers à la main (téléphone)</summary><div class="filtres" style="margin-top:8px"><label>Chapitre<input id="cb-chap" placeholder="Ex. : Chapitre 1 - Limites"></label><label>Leçon (facultatif)<input id="cb-lec" placeholder="Sinon : nom du fichier"></label><label>Type<input id="cb-type" value="Cours"></label></div><p><input type="file" id="cb-pdfs" accept=".pdf,.doc,.docx,.ppt,.pptx" multiple></p></details>' +
    '<div id="cb-prev"></div><div class="msg" role="status"></div></div>' +
    '<div class="carte-app"><h3>Déjà installé pour cette matière</h3><div id="cb-cat"><p class="sous">Choisissez un niveau et une matière.</p></div></div>' +
    '<div class="carte-app"><b>À faire une seule fois dans Cloudinary</b><p class="sous">Cloudinary > Settings > Security > cochez « PDF and ZIP files delivery », puis enregistrez. Sans cela, les PDF s\'envoient mais ne peuvent pas être ouverts par les élèves.</p></div>';
  const msg = el.querySelector('.msg'), niv = () => +({ '6e': 6, '5e': 5, '4e': 4, '3e': 3, 'Seconde': 10, 'Première': 1, 'Terminale': 2 }[$('#cb-n').value] || 0), mat = () => S.matieres.find(m => m.k === $('#cb-m').value);

  const choix = () => niv() && mat();
  const apercu = (ignores) => {
    const p = $('#cb-prev'); if (!items.length) { p.innerHTML = ''; return; }
    const g = {}; items.forEach(i => { ((g[i.chap] = g[i.chap] || {})[i.lecon] = g[i.chap][i.lecon] || []).push(i); });
    const gros = items.filter(i => i.file.size > MAX);
    p.innerHTML = '<p><b>' + items.length + ' fichier(s)</b> dans ' + Object.keys(g).length + ' chapitre(s) · ' + mo(items.reduce((n, i) => n + i.file.size, 0)) + (ignores && ignores.length ? ' · ' + ignores.length + ' fichier(s) d\'un autre format ignoré(s)' : '') + '</p>' +
      (gros.length ? '<div class="vide-app">⚠ ' + gros.length + ' fichier(s) dépassent 10 Mo et risquent d\'être refusés par Cloudinary (offre gratuite) : ' + esc(gros.slice(0, 5).map(i => i.file.name).join(', ')) + '. Compressez-les ou découpez-les.</div>' : '') +
      '<div style="max-height:260px;overflow:auto;border:1px solid #dfe6f7;border-radius:12px;padding:8px 12px">' + Object.keys(g).map(c => '<p style="margin:6px 0 2px"><b>' + esc(c) + '</b></p>' + Object.keys(g[c]).map(l => '<div style="margin-left:14px"><small>' + esc(l) + ' — ' + g[c][l].map(i => esc(i.type) + ' (' + mo(i.file.size) + ')').join(', ') + '</small></div>').join('')).join('') + '</div>' +
      '<p><button class="btn dark" id="cb-go" type="button">2. Envoyer sur Cloudinary et installer</button></p>';
  };
  $('#cb-dossier').onchange = e => { const r = lireDossier(e.target.files); items = r.items; apercu(r.ignores); };
  $('#cb-pdfs').onchange = e => {
    const chap = ($('#cb-chap').value || '').trim(), lec = ($('#cb-lec').value || '').trim(), type = ($('#cb-type').value || '').trim() || 'Cours';
    if (!chap) { L.say(msg, false, 'Indiquez d\'abord le chapitre.'); e.target.value = ''; return; }
    items = [...e.target.files].filter(f => EXT.test(f.name) && !ignore(f.name)).map(f => ({ chap, lecon: lec || propre(f.name), type, file: f, ordre: f.name })); apercu([]);
  };

  /* catalogue existant */
  const montrerCat = async () => {
    const box = $('#cb-cat'); if (!choix()) { box.innerHTML = '<p class="sous">Choisissez un niveau et une matière.</p>'; return; }
    const n = niv(), k = mat().k; box.innerHTML = '<p class="sous">Chargement…</p>';
    let d = null; try { const x = await DB.collection('cours_catalogue').doc(n + '-' + k).get(); d = x.exists ? x.data() : null; } catch(e){}
    if (!d || !d.chapitres || !d.chapitres.length) { box.innerHTML = '<p class="sous">Rien d\'installé sur Cloudinary pour ' + esc(mat().l) + ' (' + esc($('#cb-n').value) + ').</p>'; return; }
    box.innerHTML = d.chapitres.map(c => '<details class="cr-ad"><summary><b>' + esc(c.titre) + '</b> <small>(' + c.lecons.length + ' leçon' + (c.lecons.length > 1 ? 's' : '') + ')</small> <button type="button" class="petit-lien" data-rc="' + esc(c.id) + '">Retirer le chapitre</button></summary><div class="cr-ad-l">' +
      c.lecons.map(l => '<div>' + esc(l.titre) + ' <small>' + l.fichiers.map(f => esc(f.type || 'Document') + (f.p ? ' (' + f.p + ' p.)' : '')).join(', ') + '</small> <button type="button" class="petit-lien" data-rl="' + esc(l.id) + '">Retirer</button></div>').join('') + '</div></details>').join('') +
      '<p><small>« Retirer » enlève le chapitre ou la leçon du site. Les PDF restent dans votre Media Library Cloudinary (Cloudinary ne permet pas de les supprimer depuis le site).</small></p>';
    box.onclick = async e => {
      const rc = e.target.closest('[data-rc]'), rl = e.target.closest('[data-rl]'); if (!rc && !rl) return; e.preventDefault();
      if (!confirm(rc ? 'Retirer ce chapitre du site ?' : 'Retirer cette leçon du site ?')) return;
      if (rc) d.chapitres = d.chapitres.filter(c => c.id !== rc.dataset.rc); else d.chapitres.forEach(c => { c.lecons = c.lecons.filter(l => l.id !== rl.dataset.rl); });
      d.chapitres = d.chapitres.filter(c => c.lecons.length);
      try { await DB.collection('cours_catalogue').doc(n + '-' + k).set(d); if (!d.chapitres.length) await majIndex(n + '/' + k, false); window.BHN_COURS && delete window.BHN_COURS[n + '/' + k]; B._cat = null; A.log('Cours retiré', mat().l + ' ' + n); } catch(err){ L.say(msg, false, 'Impossible : ' + (err.code || err.message)); }
      montrerCat();
    };
  };
  const majIndex = async (cle, ajoute) => {
    const r = DB.collection('cours_catalogue').doc('index'), x = await r.get(), l = new Set(x.exists ? (x.data().cles || []) : []);
    ajoute ? l.add(cle) : l.delete(cle); await r.set({ cles: [...l].sort() }); B._cat = null;
  };
  $('#cb-n').onchange = montrerCat; $('#cb-m').onchange = montrerCat;

  /* envoi */
  el.addEventListener('click', async e => {
    if (e.target.id !== 'cb-go' || occupe) return;
    if (!choix()) { L.say(msg, false, 'Choisissez d\'abord le niveau et la matière.'); return; }
    if (!S.cloudinary || !S.cloudinary.cloudName) { L.say(msg, false, 'Cloudinary n\'est pas configuré (assets/config.js).'); return; }
    const n = niv(), m = mat(), k = m.k, btn = e.target; occupe = true; btn.disabled = true;
    try {
      const ref = DB.collection('cours_catalogue').doc(n + '-' + k), x = await ref.get();
      const cat = x.exists ? x.data() : { titre: m.l, niveau: n, k, base: '', chapitres: [] }; cat.base = ''; cat.titre = cat.titre || m.l;
      /* fichiers déjà installés (même nom, même taille) : non renvoyés */
      const deja = i => { const ch = cat.chapitres.find(c => slug(c.titre) === slug(i.chap)), le = ch && ch.lecons.find(l => slug(l.titre) === slug(i.lecon)); return !!(le && le.fichiers.some(f => slug(f.type) === slug(i.type) && f.n === i.file.name && f.b === i.file.size)); };
      const aFaire = items.filter(i => !deja(i)), saute = items.length - aFaire.length, ok = [], ko = []; let fait = 0, tampon = [], erreurSauv = '';
      const dossier = 'cours/' + n + '/' + k;
      const maj = () => L.say(msg, true, 'Envoi : ' + fait + ' / ' + aFaire.length + ' (' + ok.length + ' réussi(s)' + (ko.length ? ', ' + ko.length + ' échec(s)' : '') + ')… ne fermez pas cette page.');
      /* le catalogue est enregistré au fur et à mesure (tous les 5 fichiers) : une coupure ne fait plus rien perdre */
      const sauver = async () => { if (!tampon.length) return; const lot = tampon.splice(0); try { lot.sort((p, q) => natur(p.ordre, q.ordre)); fusionner(cat, lot); await ref.set(cat); await majIndex(n + '/' + k, true); if (window.BHN_COURS) delete window.BHN_COURS[n + '/' + k]; } catch(err) { tampon = lot.concat(tampon); erreurSauv = (err.code || err.message || 'erreur'); } };
      maj();
      for (const i of aFaire) {   /* un fichier à la fois : plus stable sur une connexion fragile */
        try { const r = await envoyer(i.file, dossier); const o = Object.assign({}, i, r); ok.push(o); tampon.push(o); } catch(err) { ko.push(i.file.name + ' (' + err.message + ')'); }
        fait++; maj(); if (tampon.length >= 5) await sauver();
      }
      await sauver();
      if (ok.length && !erreurSauv) { try { A.log('Cours installés (Cloudinary)', m.l + ' · ' + $('#cb-n').value + ' · ' + ok.length + ' fichier(s)'); } catch(e){} }
      const total = ok.length - tampon.length;
      L.say(msg, !ko.length && !erreurSauv, total + ' fichier(s) installé(s)' + (saute ? ', ' + saute + ' déjà présent(s)' : '') + (erreurSauv ? '. Enregistrement du catalogue impossible [' + erreurSauv + '] : publiez les règles Firestore puis relancez.' : '') + (ko.length ? '. ' + ko.length + ' échec(s) : ' + ko.slice(0, 5).join(' ; ') + (ko.length > 5 ? ' …' : '') + '. Appuyez de nouveau sur « Envoyer » : seuls les fichiers manquants seront renvoyés.' : '.'));
      btn.disabled = false;
      if (ko.length || erreurSauv) { occupe = false; montrerCat(); return; }
      items = []; $('#cb-prev').innerHTML = ''; $('#cb-dossier').value = ''; $('#cb-pdfs').value = ''; montrerCat();
    } catch(err) { L.say(msg, false, 'Installation impossible' + (err.code ? ' [' + err.code + ']' : '') + '. Publiez d\'abord les nouvelles règles Firestore (firestore.rules).'); btn.disabled = false; }
    occupe = false;
  });
});
})();
