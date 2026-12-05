/* Lycée de Bahouan - Cours du programme (PDF dans le code), leçons ouvertes par classe, progression des élèves.
   Les PDF vivent dans cours/<niveau>/<matière>/ ; le catalogue (chapitres, leçons, pages, vignettes) dans cours/data/<niveau>-<matière>.js.
   NOUVEAU : les PDF peuvent aussi vivre sur Cloudinary (rien d'alourdi dans le site). Le catalogue est alors dans Firestore :
   - cours_catalogue/index           : { cles: ['2/eleve-math', ...] } liste des matières installées
   - cours_catalogue/{niveau}-{k}    : même forme que cours/data/*.js, chaque fichier ayant « u » (lien Cloudinary) au lieu de « f »
   Firestore (légers, quelques lignes seulement) :
   - cours_ouverts/{classe}__{matière} : chapitres du programme de la classe + leçons ouvertes par l'enseignant
   - progression/{code élève}          : leçons que l'élève a ouvertes ou téléchargées (lecons: { matière_leçon: date }) */
(function(){
const S = window.SITE, esc = window.esc, $ = (s, r) => (r || document).querySelector(s);
const VER = '2', B = window.BHN_PROG = {};
const charge = src => new Promise(res => { const s = document.createElement('script'); s.src = src; s.onload = () => res(true); s.onerror = () => { s.remove(); res(false); }; document.head.appendChild(s); });

B.cle = (niveau, k) => niveau + '/' + k;
B.catalogue = async () => { if (B._cat) return B._cat; let l = []; try { const d = await DB.collection('cours_catalogue').doc('index').get(); l = d.exists ? (d.data().cles || []) : []; } catch(e){} return (B._cat = l); };
B.index = async () => { if (!window.BHN_COURS_INDEX) await charge('cours/index.js?v=' + VER); const st = window.BHN_COURS_INDEX || []; if (!window.DB) return st; return [...new Set(st.concat(await B.catalogue()))]; };
B.disponible = async (niveau, k) => (await B.index()).includes(B.cle(niveau, k));
B.donnees = async (niveau, k) => { const c = B.cle(niveau, k); if (!(await B.index()).includes(c)) return null;
  if (!(window.BHN_COURS || {})[c] && (window.BHN_COURS_INDEX || []).includes(c)) await charge('cours/data/' + niveau + '-' + k + '.js?v=' + VER);
  if (!(window.BHN_COURS || {})[c] && (await B.catalogue()).includes(c)) { try { const d = await DB.collection('cours_catalogue').doc(niveau + '-' + k).get(); if (d.exists) (window.BHN_COURS = window.BHN_COURS || {})[c] = d.data(); } catch(e){} }
  return (window.BHN_COURS || {})[c] || null; };
/* liens d'un fichier : Cloudinary (u) ou dossier du site (base + f) ; téléchargement forcé sans quitter la page (fl_attachment) ; miniature de la 1re page */
B.lien = (data, f) => f.u || (data.base || '') + f.f;
/* Word / PowerPoint : « Ouvrir » passe par la visionneuse en ligne de Microsoft (le fichier doit être public) */
B.lienOuvrir = (data, f) => { const u = B.lien(data, f); return f.u && /\.(docx?|pptx?)$/i.test(f.u) ? 'https://view.officeapps.live.com/op/view.aspx?src=' + encodeURIComponent(u) : u; };
B.etiquette = f => { const m = String(f.u || f.f || '').match(/\.(docx?|pptx?)$/i); return m ? (/^p/i.test(m[1]) ? 'PPT' : 'WORD') : 'PDF'; };
B.lienTelecharger = (data, f) => f.u ? f.u.replace('/upload/', '/upload/fl_attachment/') : B.lien(data, f);
B.vignette = (data, f) => f.u ? (/\/image\/upload\//.test(f.u) && /\.pdf$/i.test(f.u) ? f.u.replace('/upload/', '/upload/pg_1,w_400,f_jpg,q_auto/').replace(/\.pdf$/i, '.jpg') : '') : (f.v ? data.base + f.f.replace(/\.pdf$/i, '.jpg') : '');
B.docId = (classe, k) => L.profId(classe) + '__' + k;
B.ouverts = async (classe, k) => { try { const d = await DB.collection('cours_ouverts').doc(B.docId(classe, k)).get(); return d.exists ? d.data() : null; } catch(e){ return null; } };
B.progression = async code => { if (!code) return {}; try { const d = await DB.collection('progression').doc(code).get(); return d.exists ? (d.data().lecons || {}) : {}; } catch(e){ return {}; } };

/* chapitres visibles d'une classe : ceux du programme + ceux qui ont une leçon ouverte */
B.programme = (data, ouv) => {
  const ouvertes = new Set((ouv && ouv.ouvertes) || []), prog = new Set((ouv && ouv.chapitres) || []);
  return data.chapitres.filter(c => prog.has(c.id) || c.lecons.some(l => ouvertes.has(l.id))).map(c => ({ id: c.id, titre: c.titre, lecons: c.lecons.map(l => Object.assign({ ouverte: ouvertes.has(l.id) }, l)) }));
};
/* leçons ouvertes / suivies / pourcentage */
B.stats = (data, ouv, lecons, k) => {
  const ch = B.programme(data, ouv), ouvertes = ch.flatMap(c => c.lecons.filter(l => l.ouverte)), vues = ouvertes.filter(l => lecons && lecons[k + '_' + l.id]);
  return { chapitres: ch, ouvertes: ouvertes.length, vues: vues.length, pct: ouvertes.length ? Math.round(vues.length / ouvertes.length * 100) : 0, total: ch.reduce((n, c) => n + c.lecons.length, 0) };
};
const barre = (pct, txt) => '<div class="cr-bar" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + pct + '%"></i></div>' + (txt ? '<small>' + txt + '</small>' : '');
const pagesTxt = n => n ? n + ' page' + (n > 1 ? 's' : '') : '';
const cartesFichiers = (data, l, k, actions) => '<div class="cr-fics">' + l.fichiers.map(f => { const u = B.lienOuvrir(data, f), d = B.lienTelecharger(data, f), v = B.vignette(data, f);
  return '<article class="cr-fic"><div class="cr-vg">' + (v ? '<img src="' + esc(v) + '" alt="Première page : ' + esc(l.titre) + '" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement(\'span\'),{className:\'cr-pdf\',textContent:\'' + B.etiquette(f) + '\'}))">' : '<span class="cr-pdf">' + B.etiquette(f) + '</span>') + '</div>' +
    '<div class="cr-fic-t"><b>' + esc(f.type || 'Document') + '</b><small>' + esc(pagesTxt(f.p)) + '</small></div>' +
    (actions ? '<div class="cr-act"><a class="btn dark s" href="' + esc(u) + '" target="_blank" rel="noopener" data-vu="' + esc(l.id) + '">Ouvrir</a><a class="btn gris s" href="' + esc(d) + '" download data-vu="' + esc(l.id) + '">Télécharger</a></div>' : '') + '</article>'; }).join('') + '</div>';

/* ---------- Côté élève ---------- */
B.noter = async (ctx, classe, k, lid) => {
  if (!ctx || ctx.apercu || !ctx.code || !ctx.uid || !window.DB) return;
  try { await DB.collection('progression').doc(ctx.code).set({ eleveId: ctx.uid, classe, nom: String(ctx.nom || '').slice(0, 80), lecons: { [k + '_' + lid]: Date.now() }, maj: Date.now() }, { merge: true }); }
  catch(e){ console.warn('Progression non enregistrée', e); }
};
/* ouvre la matière : cours du programme s'il y en a, sinon fichiers publiés */
B.ouvrirEleve = async (m, niveau, classe, ctx) => {
  const data = await B.donnees(niveau, m.k);
  if (!data) return L.ouvrirMatiere(m, niveau, classe);
  const fen = L.fenetre(esc(m.l) + ' • ' + esc(classe), '<p class="sous">Chargement…</p>'); fen.el.classList.add('mat-large');
  const corps = fen.el.querySelector('.mat-corps');
  const [ouv, lecons] = await Promise.all([B.ouverts(classe, m.k), B.progression(ctx && ctx.code)]);
  let vue = 'chap', ch = null, le = null, suivies = Object.assign({}, lecons);
  const dessiner = () => {
    const st = B.stats(data, ouv, suivies, m.k);
    const haut = '<div class="cr-haut"><div><b>Ma progression</b>' + barre(st.pct, st.vues + ' leçon' + (st.vues > 1 ? 's' : '') + ' suivie' + (st.vues > 1 ? 's' : '') + ' sur ' + st.ouvertes + ' ouverte' + (st.ouvertes > 1 ? 's' : '') + ' par votre enseignant') + '</div>' +
      '<button class="btn gris s" type="button" data-autres>Autres fichiers publiés</button></div>';
    if (!st.chapitres.length) { corps.innerHTML = haut + '<div class="vide-app">Votre enseignant n\'a pas encore ouvert de chapitre pour votre classe. Revenez bientôt.</div>'; return; }
    if (vue === 'chap') {
      corps.innerHTML = haut + '<h3>Chapitres</h3><div class="cr-liste">' + st.chapitres.map((c, i) => { const o = c.lecons.filter(l => l.ouverte), v = o.filter(l => suivies[m.k + '_' + l.id]);
        return '<button type="button" class="cr-ch" data-ch="' + i + '"><span class="cr-n">' + (i + 1) + '</span><span class="cr-tx"><b>' + esc(c.titre) + '</b><small>' + o.length + ' leçon' + (o.length > 1 ? 's' : '') + ' ouverte' + (o.length > 1 ? 's' : '') + ' sur ' + c.lecons.length + (o.length ? ' · ' + v.length + ' suivie' + (v.length > 1 ? 's' : '') : '') + '</small></span><span aria-hidden="true">›</span></button>'; }).join('') + '</div>';
    } else if (vue === 'lecons') {
      const c = st.chapitres[ch];
      corps.innerHTML = haut + '<p><button class="petit-lien" type="button" data-retour="chap">‹ Chapitres</button></p><h3>' + esc(c.titre) + '</h3><div class="cr-liste">' + c.lecons.map((l, i) => { const vu = suivies[m.k + '_' + l.id];
        return l.ouverte ? '<button type="button" class="cr-le' + (vu ? ' vu' : '') + '" data-le="' + i + '"><span class="cr-n">' + (vu ? '✓' : '●') + '</span><span class="cr-tx"><b>' + esc(l.titre) + '</b><small>' + (vu ? 'Suivie' : 'Ouverte') + ' · ' + l.fichiers.map(f => esc(f.type || 'Document')).join(', ') + '</small></span><span aria-hidden="true">›</span></button>'
          : '<div class="cr-le lock" aria-disabled="true"><span class="cr-n">🔒</span><span class="cr-tx"><b>' + esc(l.titre) + '</b><small>Pas encore ouverte par l\'enseignant</small></span></div>'; }).join('') + '</div>';
    } else {
      const c = st.chapitres[ch], l = c.lecons[le];
      corps.innerHTML = haut + '<p><button class="petit-lien" type="button" data-retour="lecons">‹ ' + esc(c.titre) + '</button></p><h3>' + esc(l.titre) + '</h3>' + cartesFichiers(data, l, m.k, true);
    }
  };
  dessiner();
  corps.addEventListener('click', e => {
    if (e.target.closest('[data-autres]')) return L.ouvrirMatiere(m, niveau, classe);
    const r = e.target.closest('[data-retour]'); if (r) { vue = r.dataset.retour; return dessiner(); }
    const c = e.target.closest('[data-ch]'); if (c) { ch = +c.dataset.ch; vue = 'lecons'; return dessiner(); }
    const l = e.target.closest('[data-le]'); if (l) { le = +l.dataset.le; vue = 'fichier'; return dessiner(); }
    const v = e.target.closest('[data-vu]'); if (v) { const id = m.k + '_' + v.dataset.vu; if (!suivies[id]) { suivies[id] = Date.now(); B.noter(ctx, classe, m.k, v.dataset.vu); setTimeout(() => { const b = corps.querySelector('.cr-haut'); if (b && vue === 'fichier') { const st = B.stats(data, ouv, suivies, m.k); b.querySelector('.cr-bar i').style.width = st.pct + '%'; b.querySelector('small').textContent = st.vues + ' leçon' + (st.vues > 1 ? 's' : '') + ' suivie' + (st.vues > 1 ? 's' : '') + ' sur ' + st.ouvertes + ' ouverte' + (st.ouvertes > 1 ? 's' : '') + ' par votre enseignant'; } }, 50); } }
  });
};

/* ---------- Côté administration : programme et leçons ouvertes ---------- */
const A = window.ADM; if (!A) return;

/* Enseignant : ses salles et ses matières sont déjà connues. On n'affiche pas de menus à choisir : une pastille par « salle · matière », la première s'ouvre toute seule. */
const combos = (classes, index) => classes.flatMap(c => A.matPerm().filter(m => L.matieresDe(c).includes(m) && index.includes(B.cle(L.niveau(c), m.k))).map(m => ({ c, k: m.k, t: c + ' · ' + m.l })));
const pastilles = (el, liste, choisir) => { const filtres = el.querySelector('.filtres'), bar = document.createElement('div'); bar.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin:10px 0';
  bar.innerHTML = liste.map((x, i) => '<button type="button" class="btn ' + (i ? 'gris' : 'dark') + ' s" data-i="' + i + '">' + esc(x.t) + '</button>').join('');
  bar.onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; bar.querySelectorAll('button').forEach(x => { x.className = 'btn gris s'; }); b.className = 'btn dark s'; choisir(liste[+b.dataset.i]); };
  filtres.before(bar); if (el.querySelector('#pr-a')) { filtres.querySelectorAll('label:not(:last-child)').forEach(l => { l.style.display = 'none'; }); } else filtres.style.display = 'none';
  choisir(liste[0]); };

A.def('programme', 'Programme et leçons', async el => {
  const ens = A.estEns(), index = await B.index();
  const classes = A.classesPerm().filter(c => A.matPerm().some(m => L.matieresDe(c).includes(m) && index.includes(B.cle(L.niveau(c), m.k))));
  el.innerHTML = '<h1>Programme et leçons</h1><p class="sous">Choisissez la salle et la matière, cochez les chapitres du programme de cette classe, puis ouvrez les leçons au fur et à mesure qu\'elles sont enseignées. L\'élève ne voit que les chapitres de sa classe et ne peut ouvrir que les leçons ouvertes : sa progression reflète donc ce qui est réellement enseigné.</p>' +
    (classes.length ? '<div class="filtres"><label>Salle de classe<select id="pg-c">' + L.options(classes, '', 'Choisir…') + '</select></label><label>Matière<select id="pg-m"><option value="">Choisir…</option></select></label></div><div id="pg-r"></div>'
      : '<div class="vide-app">Aucun cours n\'est encore installé pour ' + (ens ? 'vos matières et vos salles' : 'les salles du lycée') + '.</div>');
  if (!classes.length) return;
  $('#pg-c').onchange = async () => { const c = $('#pg-c').value, sm = $('#pg-m'); $('#pg-r').innerHTML = ''; if (!c) { sm.innerHTML = '<option value="">Choisir…</option>'; return; }
    const ok = A.matPerm().filter(m => L.matieresDe(c).includes(m) && index.includes(B.cle(L.niveau(c), m.k)));
    sm.innerHTML = '<option value="">Choisir…</option>' + ok.map(m => '<option value="' + esc(m.k) + '">' + esc(m.l) + '</option>').join(''); if (ok.length === 1) { sm.value = ok[0].k; sm.onchange(); } };
  $('#pg-m').onchange = async () => {
    const c = $('#pg-c').value, k = $('#pg-m').value, r = $('#pg-r'); if (!c || !k) { r.innerHTML = ''; return; }
    const niv = L.niveau(c); r.innerHTML = '<p class="sous">Chargement…</p>';
    const [data, ouv] = await Promise.all([B.donnees(niv, k), B.ouverts(c, k)]); if (!data) { r.innerHTML = '<div class="vide-app">Cours introuvable.</div>'; return; }
    const prog = new Set((ouv && ouv.chapitres) || []), open = new Set((ouv && ouv.ouvertes) || []), avant = new Set(open);
    const compte = () => { const n = open.size; $('#pg-n').textContent = n + ' leçon' + (n > 1 ? 's' : '') + ' ouverte' + (n > 1 ? 's' : '') + ' · ' + prog.size + ' chapitre' + (prog.size > 1 ? 's' : '') + ' au programme'; };
    r.innerHTML = '<div class="carte-app"><p style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:space-between"><b id="pg-n"></b><button class="btn dark" id="pg-ok" type="button">Valider pour ' + esc(c) + '</button></p><div class="msg" role="status"></div>' +
      data.chapitres.map(ch => '<details class="cr-ad" data-c="' + ch.id + '"' + (prog.has(ch.id) ? ' open' : '') + '><summary><input type="checkbox" data-ch="' + ch.id + '" style="width:20px;height:20px" aria-label="Chapitre au programme"' + (prog.has(ch.id) ? ' checked' : '') + '> <b>' + esc(ch.titre) + '</b> <small>(' + ch.lecons.length + ' leçon' + (ch.lecons.length > 1 ? 's' : '') + ')</small> <button type="button" class="petit-lien" data-tout="' + ch.id + '">Ouvrir toutes les leçons</button></summary>' +
        '<div class="cr-ad-l">' + ch.lecons.map(l => '<label class="case"><input type="checkbox" data-le="' + l.id + '" data-p="' + ch.id + '"' + (open.has(l.id) ? ' checked' : '') + '> ' + esc(l.titre) + ' <small>' + l.fichiers.map(f => esc(f.type || 'Document') + (f.p ? ' (' + pagesTxt(f.p) + ')' : '')).join(', ') + '</small></label>').join('') + '</div></details>').join('') + '</div>';
    compte();
    r.onchange = e => { const t = e.target; if (t.dataset.ch) { t.checked ? prog.add(t.dataset.ch) : (prog.delete(t.dataset.ch), r.querySelectorAll('[data-p="' + t.dataset.ch + '"]').forEach(i => { i.checked = false; open.delete(i.dataset.le); })); }
      if (t.dataset.le) { t.checked ? open.add(t.dataset.le) : open.delete(t.dataset.le); if (t.checked) { prog.add(t.dataset.p); r.querySelector('[data-ch="' + t.dataset.p + '"]').checked = true; } } compte(); };
    r.onclick = async e => {
      const tout = e.target.closest('[data-tout]'); if (tout) { e.preventDefault(); const id = tout.dataset.tout; prog.add(id); r.querySelector('[data-ch="' + id + '"]').checked = true; r.querySelectorAll('[data-p="' + id + '"]').forEach(i => { i.checked = true; open.add(i.dataset.le); }); compte(); return; }
      if (e.target.id !== 'pg-ok') return; const m = r.querySelector('.msg'), b = e.target; b.disabled = true;
      try { await DB.collection('cours_ouverts').doc(B.docId(c, k)).set({ classe: c, matiere: k + niv, k, niveau: niv, chapitres: [...prog], ouvertes: [...open], maj: Date.now() });
        const nouv = [...open].filter(x => !avant.has(x)).length; [...open].forEach(x => avant.add(x));
        if (nouv && window.Notif) { try { Notif.envoyer({ public: 'classe:' + c }, 'Nouvelle leçon disponible', (nouv > 1 ? nouv + ' nouvelles leçons ouvertes' : 'Une nouvelle leçon ouverte') + ' en ' + data.titre, 'espace-eleve.html'); } catch(e){} }
        try { A.log('Leçons ouvertes', c + ' · ' + data.titre + ' · ' + open.size); } catch(e){}
        L.say(m, true, 'Enregistré : ' + open.size + ' leçon(s) ouverte(s) pour ' + c + '.'); }
      catch(err){ L.say(m, false, 'Enregistrement impossible' + (err.code ? ' [' + err.code + ']' : '') + '. Publiez d\'abord les nouvelles règles Firestore (firestore.rules).'); }
      b.disabled = false; };
  };
  $('#pg-m').addEventListener('change', () => {});
  if (ens) { const l = combos(classes, index); if (l.length) pastilles(el, l, x => { $('#pg-c').value = x.c; $('#pg-c').onchange(); $('#pg-m').value = x.k; $('#pg-m').onchange(); }); }
});

/* ---------- Progression des élèves d'une classe ---------- */
A.def('progression', 'Progression des élèves', async el => {
  const index = await B.index();
  const classes = A.classesPerm().filter(c => A.matPerm().some(m => L.matieresDe(c).includes(m) && index.includes(B.cle(L.niveau(c), m.k))));
  el.innerHTML = '<h1>Progression des élèves</h1><p class="sous">Pour chaque élève : leçons ouvertes puis téléchargées sur les leçons que vous avez ouvertes. Une leçon est « suivie » dès que l\'élève l\'a ouverte ou téléchargée.</p>' +
    (classes.length ? '<div class="filtres"><label>Salle de classe<select id="pr-c">' + L.options(classes, '', 'Choisir…') + '</select></label><label>Matière<select id="pr-m"><option value="">Choisir…</option></select></label><label>Année académique' + L.anneeField({ name: 'annee', value: L.anneeCourante(), id: 'pr-a' }) + '</label></div><div id="pr-r"></div>' : '<div class="vide-app">Aucun cours n\'est encore installé.</div>');
  if (!classes.length) return;
  $('#pr-c').onchange = () => { const c = $('#pr-c').value, ok = c ? A.matPerm().filter(m => L.matieresDe(c).includes(m) && index.includes(B.cle(L.niveau(c), m.k))) : [];
    $('#pr-m').innerHTML = '<option value="">Choisir…</option>' + ok.map(m => '<option value="' + esc(m.k) + '">' + esc(m.l) + '</option>').join(''); if (ok.length === 1) { $('#pr-m').value = ok[0].k; go(); } };
  const go = async () => {
    const c = $('#pr-c').value, k = $('#pr-m').value, a = $('#pr-a').value, r = $('#pr-r'); if (!c || !k) { r.innerHTML = ''; return; } if (!L.anneeOk(a)) { r.innerHTML = '<div class="vide-app">' + esc(L.MSG_ANNEE) + '</div>'; return; }
    r.innerHTML = '<p class="sous">Chargement…</p>';
    try { const niv = L.niveau(c), [data, ouv, eleves, snap] = await Promise.all([B.donnees(niv, k), B.ouverts(c, k), L.eleves(c, a), DB.collection('progression').where('classe', '==', c).get()]);
      const pr = {}; snap.forEach(d => { pr[d.id] = d.data(); });
      const st0 = B.stats(data, ouv, {}, k); if (!st0.ouvertes) { r.innerHTML = '<div class="vide-app">Aucune leçon n\'est encore ouverte pour ' + esc(c) + ' : ouvrez-en dans « Programme et leçons ».</div>'; return; }
      const lignes = eleves.filter(x => (x.statut || 'valide') === 'valide').map(x => { const p = pr[x.code] || {}, s = B.stats(data, ouv, p.lecons || {}, k); return { x, s, maj: p.maj || 0 }; }).sort((p, q) => q.s.pct - p.s.pct || L.fullName(p.x).localeCompare(L.fullName(q.x), 'fr'));
      const moy = lignes.length ? Math.round(lignes.reduce((n, l) => n + l.s.pct, 0) / lignes.length) : 0;
      r.innerHTML = '<div class="carte-app"><p><b>' + esc(data.titre) + ' · ' + esc(c) + '</b> : ' + st0.ouvertes + ' leçon(s) ouverte(s) · progression moyenne de la classe ' + moy + ' %</p>' +
        '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Élève</th><th>Suivies / ouvertes</th><th>Progression</th><th>Dernière activité</th></tr></thead><tbody>' + lignes.map(l => '<tr><td>' + esc(L.fullName(l.x)) + '</td><td>' + l.s.vues + ' / ' + l.s.ouvertes + '</td><td style="min-width:140px">' + barre(l.s.pct, l.s.pct + ' %') + '</td><td>' + (l.maj ? new Date(l.maj).toLocaleDateString('fr-FR') : '—') + '</td></tr>').join('') + '</tbody></table></div>' +
        '<p><button class="btn gris s" id="pr-csv" type="button">Exporter (CSV)</button></p></div>';
      $('#pr-csv').onclick = () => L.csv('progression-' + k + '-' + c.replace(/\s+/g, '') + '.csv', [['Élève', 'Leçons suivies', 'Leçons ouvertes', 'Progression %']].concat(lignes.map(l => [L.fullName(l.x), l.s.vues, l.s.ouvertes, l.s.pct])));
    } catch(err){ r.innerHTML = '<div class="vide-app">Chargement impossible' + (err.code ? ' [' + err.code + ']' : '') + '. Publiez les nouvelles règles Firestore.</div>'; }
  };
  $('#pr-m').onchange = go; $('#pr-a').onchange = go;
  if (A.estEns()) { const l = combos(classes, index); if (l.length) pastilles(el, l, x => { $('#pr-c').value = x.c; $('#pr-c').onchange(); $('#pr-m').value = x.k; go(); }); }
});
})();
