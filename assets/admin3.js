/* Lycée de Bahouan - administration (partie 3) : contenu modifiable par le super administrateur, anciens élèves.
   Tout ce qui est enregistré ici va dans Firestore (contenu_site, liens_anciens, anciens_adhesions). */
(function(){
const S = window.SITE, esc = window.esc, A = window.ADM;
const $ = (s, r) => (r || document).querySelector(s);
const FV = () => firebase.firestore.FieldValue;
A.estSuper = () => Session.role === 'super';
const reserve = el => { el.innerHTML = '<h1>Réservé</h1><div class="vide-app">Cette section est réservée au super administrateur.</div>'; };

/* Modifier une fiche existante : A.edit(collection, id, titre, champsHtml, (valeurs) => champsÀÉcrire, rafraîchir) */
A.edit = (col, id, titre, champs, versDoc, apres) => A.dlg(titre, champs, async d => {
  const ref = DB.collection(col).doc(id); let avant = {}; try { const s0 = await ref.get(); avant = s0.data() || {}; } catch(e){}
  const data = await versDoc(d); await ref.update(data); A.log(titre, id);
  const vieux = ['image', 'photo', 'url'].filter(k => typeof avant[k] === 'string' && typeof data[k] === 'string' && data[k] && data[k] !== avant[k]).map(k => avant[k]);
  if (vieux.length) A.nettoyerCloud(vieux, col + '/' + id);   /* photo remplacée : l'ancienne quitte Cloudinary */
  if (apres) apres();
}, 'Enregistrer');

/* ---------- Éditeur de lignes (déplacer, supprimer, ajouter) ---------- */
const BTN = '<span style="white-space:nowrap"><button type="button" class="btn gris s" data-up aria-label="Monter">↑</button> <button type="button" class="btn gris s" data-down aria-label="Descendre">↓</button> <button type="button" class="btn rouge s" data-del aria-label="Supprimer la ligne">×</button></span>';
function brancherLignes(box){
  box.addEventListener('click', e => {
    const row = e.target.closest('.lg'); if (!row || !box.contains(row)) return;
    if (e.target.closest('[data-del]')) row.remove();
    else if (e.target.closest('[data-up]') && row.previousElementSibling) row.parentNode.insertBefore(row, row.previousElementSibling);
    else if (e.target.closest('[data-down]') && row.nextElementSibling) row.parentNode.insertBefore(row.nextElementSibling, row);
  });
}
const lire = (box, champs) => [...box.querySelectorAll('.lg')].map(r => { const o = {}; champs.forEach(k => { o[k] = (r.querySelector('[data-f="' + k + '"]').value || '').trim(); }); return o; });

/* ---------- Direction, censeurs, surveillants et proviseurs successifs (super administrateur) ---------- */
A.def('contenu', 'Direction et proviseurs', async el => {
  if (!A.estSuper()) return reserve(el);
  let dir = JSON.parse(JSON.stringify(S.direction)), prov = JSON.parse(JSON.stringify(S.proviseurs));
  try {
    const [d, p] = await Promise.all([DB.collection('contenu_site').doc('direction').get(), DB.collection('contenu_site').doc('proviseurs').get()]);
    if (d.exists && Array.isArray(d.data().membres)) dir = Object.assign({ annee: '', legendeProviseur: '' }, d.data());
    if (p.exists && Array.isArray(p.data().liste)) prov = p.data().liste;
  } catch(e){}
  const GR = ['Direction', 'Personnel'];
  const rD = m => '<div class="lg" style="display:grid;grid-template-columns:1.2fr 1.4fr 120px auto;gap:6px;margin-bottom:6px"><input data-f="f" value="' + esc(m.f || '') + '" placeholder="Fonction (Censeur…)" aria-label="Fonction"><input data-f="n" value="' + esc(m.n || '') + '" placeholder="Nom" aria-label="Nom"><select data-f="g" aria-label="Groupe">' + L.options(GR, m.g || 'Direction') + '</select>' + BTN + '</div>';
  const rP = m => '<div class="lg" style="display:grid;grid-template-columns:1fr 1.6fr auto;gap:6px;margin-bottom:6px"><input data-f="p" value="' + esc(m.p || '') + '" placeholder="Période (2016-2023)" aria-label="Période"><input data-f="n" value="' + esc(m.n || '') + '" placeholder="Nom du proviseur" aria-label="Nom"><span>' + BTN + '</span></div>';
  el.innerHTML = '<h1>Direction et proviseurs</h1><p class="sous">Noms et fonctions affichés sur la page « Le lycée » (et sur la page Équipe en l\'absence de personnel enregistré). Modifiez, ajoutez, déplacez avec les flèches, puis enregistrez.</p>' +
    '<div class="carte-app"><h3>Équipe de direction</h3><div class="filtres"><label>Année scolaire affichée<input id="c-an" value="' + esc(dir.annee || '') + '" placeholder="2025-2026"></label><label style="flex:1;min-width:240px">Légende sous la photo du proviseur<input id="c-lg" value="' + esc(dir.legendeProviseur || '') + '"></label></div>' +
    '<div id="c-dir">' + dir.membres.map(rD).join('') + '</div><p style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn gris s" id="c-dir-add" type="button">+ Ajouter une personne</button><button class="btn dark s" id="c-dir-save" type="button">Enregistrer la direction</button></p><div class="msg" id="c-dir-m" role="status"></div></div>' +
    '<div class="carte-app"><h3>Les proviseurs successifs</h3><div id="c-prov">' + prov.map(rP).join('') + '</div><p style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn gris s" id="c-prov-add" type="button">+ Ajouter un proviseur</button><button class="btn dark s" id="c-prov-save" type="button">Enregistrer les proviseurs</button></p><div class="msg" id="c-prov-m" role="status"></div></div>';
  brancherLignes($('#c-dir')); brancherLignes($('#c-prov'));
  $('#c-dir-add').onclick = () => $('#c-dir').insertAdjacentHTML('beforeend', rD({ g: 'Direction' }));
  $('#c-prov-add').onclick = () => $('#c-prov').insertAdjacentHTML('beforeend', rP({}));
  $('#c-dir-save').onclick = async () => {
    const m = $('#c-dir-m'), membres = lire($('#c-dir'), ['f', 'n', 'g']).filter(x => x.f && x.n);
    if (!membres.length) return L.say(m, false, 'Ajoutez au moins une personne.');
    try { await DB.collection('contenu_site').doc('direction').set({ annee: $('#c-an').value.trim(), legendeProviseur: $('#c-lg').value.trim(), membres, maj: Date.now() }); A.log('Direction modifiée', membres.length + ' personnes'); L.say(m, true, 'Enregistré. La page « Le lycée » est à jour.'); }
    catch(err){ L.say(m, false, 'Échec : ' + (err.code === 'permission-denied' ? 'seul le super administrateur peut modifier (vérifiez admins/{uid}.role = super et les règles publiées).' : err.message)); }
  };
  $('#c-prov-save').onclick = async () => {
    const m = $('#c-prov-m'), liste = lire($('#c-prov'), ['p', 'n']).filter(x => x.n);
    try { await DB.collection('contenu_site').doc('proviseurs').set({ liste, maj: Date.now() }); A.log('Proviseurs modifiés', liste.length + ' lignes'); L.say(m, true, 'Enregistré.'); }
    catch(err){ L.say(m, false, 'Échec : ' + (err.code === 'permission-denied' ? 'seul le super administrateur peut modifier.' : err.message)); }
  };
});

/* ---------- Textes de toutes les pages (super administrateur) ---------- */
const PAGES = [["academique", "Académique"], ["soutenir", "Soutenir le lycée"], ["vie-sportive", "Vie sportive"], ["actualites", "Actualités"], ["admissions", "Admissions"], ["anciens", "Anciens"], ["calendrier", "Calendrier"], ["club_scientifique", "Club scientifique"], ["contact", "Contact"], ["emploi", "Emploi du temps"], ["equipe", "Équipe pédagogique"], ["espace-familles", "Espace familles"], ["faq", "Questions fréquentes"], ["galerie", "Galerie photos"], ["index", "Accueil"], ["le-lycee", "Le lycée"], ["orientation", "Club d’orientation"], ["politique-confidentialite", "Politique de confidentialité"], ["resultats_examen", "Résultats d’examens"], ["reussite", "Réussite et tableau d’honneur"], ["valeurs", "Nos valeurs"], ["vie-scolaire", "Vie scolaire"], ["visite", "Planifier une visite"]];
const GENRE = { h1: 'Titre de la page', h2: 'Titre de section', h3: 'Sous-titre', h4: 'Sous-titre', p: 'Paragraphe', li: 'Ligne de liste', figcaption: 'Légende', summary: 'Question' };
A.def('textes', 'Textes des pages', async el => {
  if (!A.estSuper()) return reserve(el);
  el.innerHTML = '<h1>Textes des pages</h1><p class="sous">Choisissez une page : tous ses titres, paragraphes et listes deviennent modifiables, sans toucher au code. Mise en forme permise : <code>&lt;em&gt;mot&lt;/em&gt;</code> (italique doré), <code>&lt;b&gt;</code>, <code>&lt;br&gt;</code>. Vider une case rétablit le texte d\'origine.</p>' +
    '<div class="filtres"><label>Page<select id="tx-p">' + PAGES.map(p => '<option value="' + p[0] + '">' + esc(p[1]) + '</option>').join('') + '</select></label><label>Rechercher<input id="tx-q" placeholder="un mot du texte"></label><button class="btn dark s" id="tx-go" type="button">Afficher</button></div><div id="tx-res"></div>';
  let items = [], page = '';
  const dessiner = (over) => {
    $('#tx-res').innerHTML = '<p style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><button class="btn dark s" id="tx-save" type="button">Enregistrer les modifications</button><a class="btn gris s" href="' + page + '.html" target="_blank" rel="noopener">Voir la page</a><span class="sous" style="margin:0">' + items.length + ' texte(s)</span></p><div class="msg" id="tx-m" role="status"></div>' +
      items.map((x, i) => { const v = typeof over[x.k] === 'string' && over[x.k].trim() ? over[x.k] : x.def;
        return '<div class="carte-app tx" data-i="' + i + '" style="padding:14px 18px"><small style="color:var(--gris)">' + (x.lib ? '<b>' + esc(x.lib) + '</b> · ' : '') + (GENRE[x.tag] || x.tag) + (v !== x.def ? ' · <b style="color:#b3261e">modifié</b>' : '') + '</small><textarea style="width:100%;margin-top:6px" rows="' + Math.max(1, Math.min(8, Math.ceil(v.length / 70))) + '" data-def="' + esc(x.def) + '">' + esc(v) + '</textarea>' + (v !== x.def ? '<p style="margin:6px 0 0"><button type="button" class="petit-lien" data-raz="' + i + '">Rétablir le texte d\'origine</button></p>' : '') + '</div>'; }).join('');
  };
  $('#tx-go').onclick = async () => {
    page = $('#tx-p').value; $('#tx-res').innerHTML = '<p class="sous">Chargement…</p>';
    try {
      const r = await fetch(page + '.html', { cache: 'no-store' }); if (!r.ok) throw new Error('page introuvable');
      const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
      items = [...doc.querySelectorAll('[data-cms]')].map(n => ({ k: n.getAttribute('data-cms'), tag: n.tagName.toLowerCase(), def: CMS.clean(n.innerHTML).trim(), lib: n.getAttribute('data-lib') || '' }));
      let over = {}; try { const d = await DB.collection('contenu_site').doc(CMS.docId(page)).get(); if (d.exists) over = d.data(); } catch(e){}
      dessiner(over);
    } catch(err){ $('#tx-res').innerHTML = '<div class="vide-app">Impossible de charger cette page (' + esc(err.message) + '). Ouvrez l\'administration depuis le site publié, pas depuis un fichier local.</div>'; }
  };
  $('#tx-q').oninput = () => { const q = $('#tx-q').value.trim().toLowerCase(); document.querySelectorAll('#tx-res .tx').forEach(c => { c.hidden = !!q && c.querySelector('textarea').value.toLowerCase().indexOf(q) < 0; }); };
  el.addEventListener('click', async e => {
    const raz = e.target.closest('[data-raz]');
    if (raz) { const c = raz.closest('.tx'), t = c.querySelector('textarea'); t.value = t.dataset.def; raz.remove(); return; }
    if (e.target.id !== 'tx-save') return;
    const m = $('#tx-m'), upd = {}; let n = 0, cur = {};
    try { const d = await DB.collection('contenu_site').doc(CMS.docId(page)).get(); if (d.exists) cur = d.data(); } catch(err){}
    document.querySelectorAll('#tx-res .tx').forEach(c => {
      const x = items[+c.dataset.i], v = CMS.clean(c.querySelector('textarea').value).trim();
      if (!v || v === x.def) { if (typeof cur[x.k] === 'string') { upd[x.k] = FV().delete(); n++; } }
      else if (v !== cur[x.k]) { upd[x.k] = v.slice(0, 4000); n++; }
    });
    if (!n) return L.say(m, true, 'Aucun changement à enregistrer.');
    try { await DB.collection('contenu_site').doc(CMS.docId(page)).set(upd, { merge: true }); CMS.oublier(); A.log('Textes modifiés', page + ' (' + n + ')'); L.say(m, true, n + ' texte(s) enregistré(s). La page est à jour (visiteurs : jusqu\'à 2 minutes).'); $('#tx-go').click(); }
    catch(err){ L.say(m, false, 'Échec : ' + (err.code === 'permission-denied' ? 'seul le super administrateur peut modifier les textes.' : err.message)); }
  });
});

/* ---------- Anciens élèves : groupes WhatsApp par promotion et adhésions ---------- */
A.def('anciens_groupes', 'Anciens et WhatsApp', async el => {
  const slug = c => String(c || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
  el.innerHTML = '<h1>Anciens élèves : groupes WhatsApp</h1><p class="sous">Quand un ancien remplit le formulaire de la page Anciens, une fenêtre « Bienvenue » lui demande sa classe puis sa promotion et l\'invite à rejoindre le groupe que vous enregistrez ici. Un lien par promotion (et par classe si vous le souhaitez).</p>' +
    '<form class="form carte-app" id="ag-f" style="max-width:none"><h3 id="ag-t">Ajouter le groupe d\'une promotion</h3><div class="form" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr));max-width:none"><label>Année de sortie du lycée<input name="promotion" inputmode="numeric" maxlength="4" required placeholder="2018"></label><label>Classe (facultatif)<select name="classe"><option value="">Toutes les classes</option>' + S.classes.map(c => '<option>' + esc(c) + '</option>').join('') + '<option>Autre classe</option></select></label></div>' +
    '<label>Lien d\'invitation du groupe WhatsApp<input name="lien" required placeholder="https://chat.whatsapp.com/…"></label><button class="btn dark" type="submit">Enregistrer le groupe</button><div class="msg" role="status"></div></form><div id="ag-l"></div>' +
    '<h3 style="margin-top:30px">Anciens qui ont rejoint un groupe</h3><div id="ag-a"></div>';
  let liens = [], adh = [];
  const groupes = async () => {
    const s = await DB.collection('liens_anciens').get(); liens = s.docs.map(d => Object.assign({ id: d.id }, d.data())).sort((a, b) => String(b.promotion).localeCompare(String(a.promotion)) || String(a.classe || '').localeCompare(String(b.classe || '')));
    $('#ag-l').innerHTML = liens.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Promotion</th><th>Classe</th><th>Lien</th><th></th></tr></thead><tbody>' + liens.map((x, i) => '<tr><td><b>' + esc(x.promotion) + '</b></td><td>' + esc(x.classe || 'Toutes') + '</td><td><a href="' + esc(x.lien) + '" target="_blank" rel="noopener noreferrer">Ouvrir le groupe</a></td><td style="white-space:nowrap"><button class="btn gris s" data-m="' + i + '" type="button">Modifier</button> <button class="btn rouge s" data-x="' + i + '" type="button">Supprimer</button></td></tr>').join('') + '</tbody></table></div>' : '<div class="vide-app">Aucun groupe enregistré pour le moment.</div>';
  };
  const adhesions = async () => {
    try { const s = await DB.collection('anciens_adhesions').orderBy('createdAt', 'desc').limit(300).get(); adh = s.docs.map(d => Object.assign({ id: d.id }, d.data())); } catch(e){ adh = []; }
    $('#ag-a').innerHTML = adh.length ? '<p><button class="btn gris s" id="ag-csv" type="button">Exporter en CSV</button></p><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Nom</th><th>Classe</th><th>Promotion</th><th>Groupe rejoint</th><th>Date</th><th></th></tr></thead><tbody>' + adh.map(x => '<tr><td>' + esc(x.nom || '') + '</td><td>' + esc(x.classe || '') + '</td><td>' + esc(x.promotion || '') + '</td><td>' + esc(x.groupe || '') + '</td><td>' + esc(window.fmtDate(x.createdAt)) + '</td><td><button class="btn rouge s" data-ax="' + x.id + '" type="button">Supprimer</button></td></tr>').join('') + '</tbody></table></div>' : '<div class="vide-app">Personne n\'a encore rejoint un groupe.</div>';
  };
  $('#ag-f').onsubmit = async e => {
    e.preventDefault(); const f = e.target, m = f.querySelector('.msg'), promo = f.promotion.value.trim(), lien = f.lien.value.trim();
    if (!/^\d{4}$/.test(promo)) return L.say(m, false, 'L\'année doit comporter 4 chiffres (exemple : 2018).');
    if (lien.indexOf('https://chat.whatsapp.com/') !== 0) return L.say(m, false, 'Le lien doit commencer par https://chat.whatsapp.com/');
    try { await DB.collection('liens_anciens').doc(promo + '_' + (slug(f.classe.value) || 'toutes')).set({ promotion: promo, classe: f.classe.value, lien, maj: Date.now() }); A.log('Groupe des anciens', promo + ' ' + (f.classe.value || 'toutes classes')); f.reset(); $('#ag-t').textContent = 'Ajouter le groupe d\'une promotion'; L.say(m, true, 'Groupe enregistré.'); groupes(); }
    catch(err){ L.say(m, false, 'Échec : ' + err.message); }
  };
  el.addEventListener('click', async e => {
    const mo = e.target.closest('[data-m]'), x = e.target.closest('[data-x]'), ax = e.target.closest('[data-ax]');
    if (mo) { const g = liens[+mo.dataset.m], f = $('#ag-f'); f.promotion.value = g.promotion; f.classe.value = g.classe || ''; f.lien.value = g.lien; $('#ag-t').textContent = 'Modifier le groupe ' + g.promotion; f.scrollIntoView({ behavior: 'smooth' }); }
    if (x && confirm('Supprimer ce groupe ?')) { await DB.collection('liens_anciens').doc(liens[+x.dataset.x].id).delete(); A.log('Groupe des anciens supprimé', liens[+x.dataset.x].promotion); groupes(); }
    if (ax && confirm('Supprimer cette ligne ?')) { await DB.collection('anciens_adhesions').doc(ax.dataset.ax).delete(); adhesions(); }
    if (e.target.id === 'ag-csv') L.csv('anciens-adhesions.csv', [['Nom', 'Classe', 'Promotion', 'Groupe', 'Date']].concat(adh.map(a => [a.nom, a.classe, a.promotion, a.groupe, window.fmtDate(a.createdAt)])));
  });
  groupes(); adhesions();
});

/* ---------- Centre de sécurité : vue d'ensemble construite à partir du journal d'activité et des comptes ---------- */
A.def('centre', 'Centre de sécurité', async el => {
  const J7 = 7 * 864e5, now = Date.now();
  el.innerHTML = '<div class="cs-tete"><div><h1>Tableau de bord Sécurité</h1><p class="sous" id="cs-maj">Chargement…</p></div><div class="cs-bts"><button class="btn gris s" id="cs-exp" type="button">⬇ Exporter le rapport</button><button class="btn dark s" id="cs-act" type="button">⟳ Actualiser</button></div></div><div id="cs-corps"><div class="vide-app">Chargement…</div></div>';
  let jr = [], ens = 0, ancien = false;
  try { const s = await DB.collection('journal').orderBy('date', 'desc').limit(200).get(); s.forEach(d => jr.push(d.data())); } catch(e){}
  let ech = []; try { const s = await DB.collection('connexions_echouees').orderBy('createdAt', 'desc').limit(200).get(); s.forEach(d => { const x = d.data(); ech.push({ email: x.email || '', espace: x.espace || '', code: x.code || '', date: x.createdAt && x.createdAt.toMillis ? x.createdAt.toMillis() : 0 }); }); } catch(e){}
  try { ens = (await DB.collection('enseignants').get()).size; } catch(e){}
  try { ancien = (await DB.collection('configuration').doc('admin').get()).exists; } catch(e){}
  const risque = x => /suppress|supprim|délié|delie/i.test(x.action || '') ? 'Élevé' : /mot de passe|enseignant|direction|proviseur|sauvegarde/i.test(x.action || '') ? 'Moyen' : 'Faible';
  const r7 = jr.filter(x => now - (x.date || 0) < J7), sup7 = r7.filter(x => /suppress|supprim/i.test(x.action || ''));
  const prec = jr.filter(x => { const a = now - (x.date || 0); return a >= J7 && a < 2 * J7; }).length;
  const evo = prec ? Math.round((r7.length - prec) / prec * 100) : null;
  const https = location.protocol === 'https:';
  const groupes = {}; r7.forEach(x => { const k = String(x.action || 'Autre').replace(/\s*:.*$/, '').trim(); groupes[k] = (groupes[k] || 0) + 1; });
  const top = Object.entries(groupes).sort((a, b) => b[1] - a[1]).slice(0, 5), tot = r7.length || 1;
  const jours = []; for (let i = 6; i >= 0; i--) { const d0 = new Date(now - i * 864e5); d0.setHours(0, 0, 0, 0); const a = d0.getTime(); jours.push({ l: d0.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', ''), n: jr.filter(x => x.date >= a && x.date < a + 864e5).length }); }
  const mx = Math.max(1, ...jours.map(j => j.n)), pts = jours.map((j, i) => (20 + i * 50) + ',' + (110 - Math.round(j.n / mx * 90))).join(' ');
  const sauv = jr.find(x => /sauvegarde t[ée]l[ée]charg/i.test(x.action || ''));
  const alertes = []; if (ancien) alertes.push('Un ancien mot de passe en clair est encore dans la base : supprimez-le (Sécurité du compte).');
  if (!sauv || now - sauv.date > 30 * 864e5) alertes.push(sauv ? 'Aucune sauvegarde téléchargée depuis plus de 30 jours.' : 'Aucune sauvegarde téléchargée n\'est enregistrée dans le journal.');
  { const e24 = ech.filter(x => now - x.date < 864e5), par = {}; e24.forEach(x => { par[x.email] = (par[x.email] || 0) + 1; }); Object.entries(par).filter(([, n]) => n >= 5).forEach(([m, n]) => alertes.push(n + ' échecs de connexion en 24 h pour ' + (m || '(adresse vide)') + '.')); }
  if (!https) alertes.push('Cette page n\'est pas servie en HTTPS.');
  let filtre = 'tous';
  const dessiner = () => {
    const lignes = (filtre === 'haut' ? jr.filter(x => risque(x) === 'Élevé') : jr).slice(0, 8);
    $('#cs-corps').innerHTML =
      '<div class="cs-kpis">' +
      '<div class="cs-k"><span class="cs-i">🛡</span><div><small>Actions sensibles (7 jours)</small><b>' + r7.length + '</b><em class="' + (evo != null && evo > 0 ? 'or' : 'vert') + '">' + (evo == null ? 'Journal des 200 dernières actions' : (evo >= 0 ? '↑ +' : '↓ ') + evo + '% vs 7 jours précédents') + '</em></div></div>' +
      '<div class="cs-k"><span class="cs-i or">🗑</span><div><small>Suppressions (7 jours)</small><b>' + sup7.length + '</b><em>Contenus et données supprimés</em></div></div>' +
      '<div class="cs-k"><span class="cs-i">👥</span><div><small>Comptes enseignants</small><b>' + ens + '</b><em>Déconnexion après 30 min d\'inactivité</em></div></div>' +
      '<div class="cs-k"><span class="cs-i or">🚫</span><div><small>Connexions échouées (24 h)</small><b>' + ech.filter(x => now - x.date < 864e5).length + '</b><em>' + (ech.length ? 'Dernière : ' + esc(L.dateFr(ech[0].date)) : 'Aucun échec enregistré') + '</em></div></div>' +
      '<div class="cs-k"><span class="cs-i vert">🔒</span><div><small>Connexion au site</small><b class="' + (https ? 'vert' : 'rouge') + '">' + (https ? 'HTTPS' : 'Non sécurisée') + '</b><em>' + esc(location.hostname || 'local') + '</em></div></div></div>' +
      '<div class="cs-grille"><div class="cs-g">' +
      '<div class="cs-trois"><section class="carte-app"><h3>Actions par type</h3>' + (top.length ? top.map(([k, n]) => '<div class="cs-br"><span>' + esc(k) + '</span><div><i style="width:' + Math.round(n / tot * 100) + '%"></i></div><b>' + Math.round(n / tot * 100) + '%</b></div>').join('') + '<p class="sous">Total : ' + r7.length + ' actions sur 7 jours</p>' : '<p class="sous">Aucune action sur 7 jours.</p>') + '</section>' +
      '<section class="carte-app"><h3>Activité (7 derniers jours)</h3><svg viewBox="0 0 340 130" class="cs-ligne" role="img" aria-label="Actions par jour"><polyline points="' + pts + '" fill="none" stroke="#1d4fd7" stroke-width="3"/>' + jours.map((j, i) => '<text x="' + (20 + i * 50) + '" y="126" font-size="11" text-anchor="middle" fill="#555">' + esc(j.l) + '</text><circle cx="' + (20 + i * 50) + '" cy="' + (110 - Math.round(j.n / mx * 90)) + '" r="3.5" fill="#1d4fd7"><title>' + j.n + '</title></circle>').join('') + '</svg></section></div>' +
      '<section class="carte-app"><h3 style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">Logs récents<span><button type="button" class="btn s ' + (filtre === 'tous' ? 'dark' : 'gris') + '" data-f="tous">Tous</button> <button type="button" class="btn s ' + (filtre === 'haut' ? 'dark' : 'gris') + '" data-f="haut">Risque élevé</button></span></h3>' +
      (lignes.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Horodatage</th><th>Administrateur</th><th>Action</th><th>Détail</th><th>Risque</th></tr></thead><tbody>' + lignes.map(x => { const r = risque(x); return '<tr><td>' + esc(L.dateFr(x.date)) + '</td><td>' + esc(x.email || '') + '</td><td>' + esc(x.action || '') + '</td><td>' + esc(x.detail || '') + '</td><td><span class="cs-r ' + (r === 'Élevé' ? 'rouge' : r === 'Moyen' ? 'or' : 'vert') + '">' + r + '</span></td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="vide-app">Aucune entrée.</div>') +
      '<section class="carte-app"><h3>Connexions échouées récentes</h3>' + (ech.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Horodatage</th><th>Adresse saisie</th><th>Espace</th><th>Motif</th></tr></thead><tbody>' + ech.slice(0, 8).map(x => '<tr><td>' + esc(L.dateFr(x.date)) + '</td><td>' + esc(x.email) + '</td><td>' + esc(x.espace || '—') + '</td><td>' + esc({ 'wrong-password': 'Mot de passe incorrect', 'invalid-credential': 'Identifiants incorrects', 'user-not-found': 'Compte inconnu', 'too-many-requests': 'Trop d\'essais', 'user-disabled': 'Compte désactivé' }[x.code] || x.code) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="sous">Aucun échec de connexion enregistré.</p>') + '</section>' +
      '<p class="sous">Affichage de ' + lignes.length + ' sur ' + jr.length + ' entrées • <a class="lien" href="#journal" data-go="journal">Voir tout le journal →</a></p></section></div>' +
      '<div class="cs-d"><section class="carte-app"><h3>Protection <span class="cs-r vert">Active</span></h3><ul class="cs-l"><li>✔ Déconnexion automatique après 30 minutes</li><li>✔ Mot de passe : 10 caractères, lettres et chiffres</li><li>' + (ancien ? '⚠ Ancien mot de passe en clair détecté' : '✔ Aucun mot de passe en clair dans la base') + '</li></ul><button class="btn gris s" type="button" data-go="securite">Gérer mon compte</button></section>' +
      '<section class="carte-app"><h3>Système</h3><p><b>Dernière sauvegarde téléchargée :</b><br>' + (sauv ? esc(L.dateFr(sauv.date)) : 'Aucune enregistrée') + '</p><button class="btn gris s" type="button" data-go="sauvegarde">Faire une sauvegarde</button></section>' +
      '<section class="carte-app cs-al ' + (alertes.length ? 'rouge' : 'vert') + '"><h3>' + (alertes.length ? '⚠ ' + alertes.length + ' alerte' + (alertes.length > 1 ? 's' : '') : '✔ Aucune alerte') + '</h3>' + (alertes.length ? '<ul class="cs-l">' + alertes.map(a => '<li>' + esc(a) + '</li>').join('') + '</ul>' : '<p class="sous">Tout est en ordre.</p>') + '</section></div></div>';
    $('#cs-maj').textContent = 'Vue d\'ensemble de la sécurité du site — mis à jour ' + new Date().toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
  };
  el.onclick = e => {
    const f = e.target.closest('[data-f]'); if (f) { filtre = f.dataset.f; dessiner(); return; }
    const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); window.ADM_SHOW && ADM_SHOW(g.dataset.go); return; }
    if (e.target.id === 'cs-act') ADM_SHOW('centre');
    if (e.target.id === 'cs-exp') L.csv('rapport-securite.csv', [['Date', 'Administrateur', 'Action', 'Détail', 'Risque']].concat(jr.map(x => [new Date(x.date || 0).toISOString(), x.email || '', x.action || '', x.detail || '', risque(x)])));
  };
  dessiner();
});

/* ---------- Dashboard Alumni : vue d'ensemble des anciens élèves (collections anciens, anciens_adhesions, temoignages) ---------- */
A.def('alumni', 'Dashboard Alumni', async el => {
  el.innerHTML = '<div class="cs-tete"><div><h1>Dashboard Alumni</h1><p class="sous" id="al-maj">Chargement…</p></div><div class="cs-bts"><input id="al-q" type="search" placeholder="Rechercher un ancien, une promo…" style="min-width:230px"><button class="btn dark s" id="al-exp" type="button">⬇ Exporter le rapport</button></div></div><div id="al-corps"><div class="vide-app">Chargement…</div></div>';
  let an = [], ad = [], tem = [];
  const ts = x => { const c = x.createdAt; return c && c.toMillis ? c.toMillis() : (c ? new Date(c).getTime() || 0 : 0); };
  try { const s = await DB.collection('anciens').get(); s.forEach(d => an.push(Object.assign({ id: d.id }, d.data()))); } catch(e){}
  try { const s = await DB.collection('anciens_adhesions').get(); s.forEach(d => ad.push(d.data())); } catch(e){}
  try { const s = await DB.collection('temoignages').get(); s.forEach(d => tem.push(Object.assign({ id: d.id }, d.data()))); } catch(e){}
  an.sort((a, b) => ts(b) - ts(a));
  const now = new Date(), m0 = new Date(now.getFullYear(), now.getMonth(), 1).getTime(), mp = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
  const ceMois = an.filter(x => ts(x) >= m0).length, moisPrec = an.filter(x => ts(x) >= mp && ts(x) < m0).length;
  const attente = tem.filter(x => !x.approuve);
  const compter = (l, f, n) => { const o = {}; l.forEach(x => { const k = f(x); if (k) o[k] = (o[k] || 0) + 1; }); return Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n); };
  const promos = compter(an, x => String(x.promotion || '').trim(), 6).sort((a, b) => b[0].localeCompare(a[0]));
  const pays = compter(an, x => String(x.ville || '').split(/[,;\/-]/).pop().trim(), 5);
  const metiers = compter(an, x => String(x.profession || '').trim().toLowerCase(), 5);
  const barres = (l, tot) => l.length ? l.map(([k, n]) => '<div class="cs-br"><span>' + esc(k) + '</span><div><i style="width:' + Math.round(n / Math.max(1, tot) * 100) + '%"></i></div><b>' + n + '</b></div>').join('') : '<p class="sous">Pas encore de données.</p>';
  let q = '';
  const dessiner = () => {
    const f = q ? an.filter(x => (x.nom + ' ' + x.promotion + ' ' + x.profession + ' ' + x.ville).toLowerCase().includes(q)) : an;
    const mx = Math.max(1, ...promos.map(p => p[1]));
    const msgs = an.filter(x => x.message).slice(0, 3);
    $('#al-corps').innerHTML =
      '<div class="cs-kpis">' +
      '<div class="cs-k"><span class="cs-i">👥</span><div><small>Total anciens inscrits</small><b>' + an.length + '</b><em class="vert">' + (ceMois ? '↑ +' + ceMois + ' ce mois' : 'Aucun nouvel inscrit ce mois') + '</em></div></div>' +
      '<div class="cs-k"><span class="cs-i vert">📈</span><div><small>Inscrits le mois dernier</small><b>' + moisPrec + '</b><em>' + (moisPrec ? (ceMois >= moisPrec ? '↑ ' : '↓ ') + Math.round((ceMois - moisPrec) / moisPrec * 100) + '% ce mois' : 'Pas de comparaison') + '</em></div></div>' +
      '<div class="cs-k"><span class="cs-i or">💬</span><div><small>Adhésions aux groupes WhatsApp</small><b>' + ad.length + '</b><em>Anciens ayant rejoint leur promotion</em></div></div>' +
      '<div class="cs-k"><span class="cs-i">📝</span><div><small>Témoignages à modérer</small><b>' + attente.length + '</b><em>' + (attente.length ? 'En attente de relecture' : 'Rien en attente') + '</em></div></div></div>' +
      '<div class="cs-trois" style="grid-template-columns:repeat(3,1fr)"><section class="carte-app"><h3>Répartition par promo</h3>' + barres(promos, mx) + '</section><section class="carte-app"><h3>Répartition par pays</h3>' + barres(pays, an.length) + '</section><section class="carte-app"><h3>Répartition par profession</h3>' + barres(metiers, an.length) + '</section></div>' +
      '<div class="cs-grille"><section class="carte-app"><h3 style="display:flex;justify-content:space-between">Inscriptions récentes des anciens<a class="lien" href="#anciens_groupes" data-go="anciens_groupes">Groupes WhatsApp →</a></h3>' +
      (f.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Nom</th><th>Promo</th><th>Profession</th><th>Ville et pays</th><th>Contact</th><th>Date</th></tr></thead><tbody>' + f.slice(0, 10).map(x => '<tr><td>' + esc(x.nom || '') + '</td><td>' + esc(x.promotion || '') + '</td><td>' + esc(x.profession || '') + '</td><td>' + esc(x.ville || '') + '</td><td>' + esc(x.contact || '') + '</td><td>' + (ts(x) ? esc(L.dateFr(ts(x))) : '') + '</td></tr>').join('') + '</tbody></table></div><p class="sous">Affichage de ' + Math.min(10, f.length) + ' sur ' + f.length + '</p>' : '<div class="vide-app">Aucun ancien inscrit.</div>') + '</section>' +
      '<div class="cs-d"><section class="carte-app"><h3>Messages récents <span class="cs-r">' + msgs.length + '</span></h3>' + (msgs.length ? msgs.map(x => '<p style="margin:8px 0"><b>' + esc(x.nom || '') + '</b><br><small>' + esc(String(x.message).slice(0, 140)) + '</small></p>').join('') : '<p class="sous">Aucun message d\'ancien.</p>') + '</section>' +
      '<section class="carte-app"><h3>Modération témoignages <span class="cs-r or">' + attente.length + ' en attente</span></h3>' + (attente.length ? attente.slice(0, 2).map(x => '<p style="margin:8px 0"><b>' + esc(x.nom || '') + '</b> · ' + esc(x.role || '') + '<br><small>« ' + esc(String(x.texte || '').slice(0, 200)) + ' »</small></p><p style="display:flex;gap:8px"><button class="btn dark s" data-ok="' + x.id + '" type="button">✔ Approuver</button><button class="btn gris s" data-no="' + x.id + '" type="button">Rejeter</button></p>').join('') : '<p class="sous">Aucun témoignage à modérer.</p>') + '<p class="sous"><a class="lien" href="#temoignages" data-go="temoignages">Tous les témoignages →</a></p></section></div></div>';
    $('#al-maj').textContent = 'Vue d\'ensemble des anciens — mis à jour ' + new Date().toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
  };
  el.oninput = e => { if (e.target.id === 'al-q') { q = e.target.value.trim().toLowerCase(); dessiner(); const i = $('#al-q'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } } };
  el.onclick = async e => {
    const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); window.ADM_SHOW && ADM_SHOW(g.dataset.go); return; }
    const ok = e.target.closest('[data-ok]'), no = e.target.closest('[data-no]');
    if (ok) { await DB.collection('temoignages').doc(ok.dataset.ok).update({ approuve: true }); A.log('Témoignage approuvé', ok.dataset.ok); ADM_SHOW('alumni'); }
    if (no && confirm('Rejeter et supprimer ce témoignage ?')) { await DB.collection('temoignages').doc(no.dataset.no).delete(); A.log('Témoignage rejeté', no.dataset.no); ADM_SHOW('alumni'); }
    if (e.target.id === 'al-exp') L.csv('anciens-rapport.csv', [['Nom', 'Promotion', 'Profession', 'Ville et pays', 'Contact', 'Date']].concat(an.map(x => [x.nom || '', x.promotion || '', x.profession || '', x.ville || '', x.contact || '', ts(x) ? new Date(ts(x)).toISOString() : ''])));
  };
  dessiner();
});

/* ---------- Vie sportive : chiffres, équipes, classements, matchs (administrateurs et professeur d'EPS) ---------- */
A.def('sport', 'Vie sportive', async el => {
  const SPORTS = [['foo', 'Football'], ['bas', 'Basketball'], ['han', 'Handball'], ['ath', 'Athlétisme'], ['vol', 'Volleyball']];
  const G = [
    ['Chiffres du haut de la page (laissez vide pour ne rien afficher)', [['sp_lic_n', 'Licenciés : nombre', '342'], ['sp_lic_d', 'Licenciés : petite phrase', '+12 cette année'], ['sp_eq_n', 'Équipes : nombre', '18'], ['sp_eq_d', 'Équipes : petite phrase', '5 disciplines actives'], ['sp_vic_n', 'Victoires : pourcentage', '67%'], ['sp_vic_d', 'Victoires : petite phrase', ''], ['sp_cmp_n', 'Compétitions : nombre', '12'], ['sp_cmp_d', 'Compétitions : petite phrase', 'Saison 2025-2026']]],
    ['Phrase sous « Nos Sports »', [['sp_sous', 'Phrase', 'Découvrez les disciplines sportives du lycée.']]]]
    .concat(SPORTS.map(([k, n]) => [n, [['sp_' + k + '_eq', 'Équipe', 'Équipe : U18 Garçons'], ['sp_' + k + '_coach', 'Coach', 'Coach : M. Nom'], ['sp_' + k + '_pal', 'Palmarès', 'Palmarès : finaliste 2025']]]))
    .concat([['Classements généraux (3 lignes maximum)', [1, 2, 3].reduce((a, i) => a.concat([['sp_cl' + i + '_t', 'N°' + i + ' : équipe', 'Football U18'], ['sp_cl' + i + '_d', 'N°' + i + ' : résultat', '1er / 8 équipes — 18 pts']]), [])],
      ['Inscriptions aux clubs (3 lignes)', [1, 2, 3].map(i => ['sp_ins' + i, 'Ligne ' + i, i === 1 ? 'Inscriptions ouvertes jusqu\'au 30 novembre' : i === 2 ? 'Certificat médical requis' : 'Équipement fourni par le lycée'])]]);
  let cfg = {}; try { const d = await DB.collection('sport_config').doc('page').get(); if (d.exists) cfg = d.data(); } catch(e){}
  el.innerHTML = '<h1>Vie sportive</h1><p class="sous">Ce que vous écrivez ici apparaît sur la page publique « Vie sportive ». Un champ vide n\'est pas affiché.</p>' +
    '<form class="form carte-app" id="sp-f" style="max-width:none">' + G.map(([t, f]) => '<h3 style="margin:18px 0 8px">' + esc(t) + '</h3>' + f.map(([k, l, ex]) => '<label>' + esc(l) + '<input name="' + k + '" maxlength="140" value="' + esc(cfg[k] || '') + '" placeholder="ex. ' + esc(ex) + '"></label>').join('')).join('') +
    '<p><button class="btn dark" type="submit">Enregistrer</button></p><div class="msg" role="status"></div></form>' +
    '<h2 style="margin-top:34px">Matchs et compétitions</h2><form class="form carte-app" id="sp-m" style="max-width:none"><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px"><label>Date<input type="date" name="date" required></label><label>Heure<input name="heure" maxlength="12" placeholder="15h00"></label><label>Rencontre<input name="titre" required maxlength="100" placeholder="Bahouan - Bamendjou"></label><label>Sport<select name="sport">' + SPORTS.map(x => '<option>' + x[1] + '</option>').join('') + '</select></label><label>Lieu<input name="lieu" maxlength="80" placeholder="Terrain du lycée"></label><label>Statut<select name="statut"><option>À venir</option><option>Terminé</option><option>Reporté</option><option>Annulé</option></select></label></div><p><button class="btn dark" type="submit">Ajouter le match</button></p><div class="msg" role="status"></div></form><div id="sp-l"></div>';
  $('#sp-f').onsubmit = async e => { e.preventDefault(); const f = e.target, m = f.querySelector('.msg'), data = {};
    G.forEach(([, fl]) => fl.forEach(([k]) => { data[k] = f.elements[k].value.trim(); }));
    try { await DB.collection('sport_config').doc('page').set(data); L.say(m, true, 'Enregistré : la page publique est à jour.'); } catch(err){ L.say(m, false, "Échec de l'enregistrement (droits insuffisants ?)."); } };
  const liste = async () => { let l = []; try { const s = await DB.collection('sport_matchs').orderBy('date', 'desc').get(); l = s.docs.map(d => Object.assign({ id: d.id }, d.data())); } catch(e){}
    $('#sp-l').innerHTML = l.length ? '<table class="tab"><thead><tr><th>Date</th><th>Rencontre</th><th>Sport</th><th>Lieu</th><th>Statut</th><th></th></tr></thead><tbody>' + l.map(x => '<tr><td>' + esc(L.dateFr ? L.dateFr(x.date) : x.date) + ' ' + esc(x.heure || '') + '</td><td>' + esc(x.titre) + '</td><td>' + esc(x.sport || '') + '</td><td>' + esc(x.lieu || '') + '</td><td>' + esc(x.statut || '') + '</td><td><button class="btn rouge s" data-x="' + x.id + '">Supprimer</button></td></tr>').join('') + '</tbody></table>' : '<p class="sous">Aucun match enregistré.</p>'; };
  $('#sp-m').onsubmit = async e => { e.preventDefault(); const f = e.target, m = f.querySelector('.msg');
    try { await DB.collection('sport_matchs').add({ date: f.elements.date.value, heure: f.elements.heure.value.trim(), titre: f.elements.titre.value.trim(), sport: f.elements.sport.value, lieu: f.elements.lieu.value.trim(), statut: f.elements.statut.value, createdAt: Date.now() }); f.reset(); L.say(m, true, 'Match ajouté.'); liste(); } catch(err){ L.say(m, false, "Échec de l'ajout (droits insuffisants ?)."); } };
  el.onclick = async e => { const x = e.target.closest('[data-x]'); if (x && confirm('Supprimer ce match ?')) { try { await DB.collection('sport_matchs').doc(x.dataset.x).delete(); } catch(err){ alert('Suppression impossible.'); } liste(); } };
  liste();
});

/* ---------- Modifier le site : mode édition, historique des modifications, brochure PDF ---------- */
A.def('edition', 'Modifier le site', async el => {
  if (!A.estSuper()) return reserve(el);
  const pages = PAGES.concat([['index', 'Accueil'], ['le-lycee', 'Le lycée'], ['apropos', 'À propos'], ['valeurs', 'Nos valeurs'], ['vie-scolaire', 'Vie scolaire'], ['langue', 'Langues'], ['faq', 'FAQ'], ['equipe', 'Équipe'], ['galerie', 'Galerie'], ['temoignages', 'Témoignages'], ['visite', 'Visite']]);
  const vus = {}; const lp = pages.filter(p => !vus[p[0]] && (vus[p[0]] = 1));
  el.innerHTML = '<h1>Modifier le site</h1><p class="sous">Pour changer <b>n\'importe quel texte ou n\'importe quelle image</b> du site (y compris ceux des cours d\'espagnol, d\'allemand, d\'EPS…) : ouvrez la page, cliquez sur « Modifier cette page », puis cliquez directement sur le texte ou l\'image à changer. Tout est enregistré pour tous les visiteurs, sur tous les appareils.</p>' +
    '<div class="carte-app" style="padding:16px 18px"><div class="filtres"><label>Page à modifier<select id="ed-p">' + lp.map(p => '<option value="' + p[0] + '">' + esc(p[1]) + '</option>').join('') + '</select></label><button class="btn dark s" id="ed-go" type="button">Ouvrir en mode édition</button></div></div>' +
    '<h2 style="margin-top:24px">Brochure d\'admission (PDF)</h2><p class="sous">Facultatif. Sans fichier, le site compose lui-même la brochure à partir de la page Admissions. Avec un fichier, c\'est lui qui est téléchargé.</p><div class="carte-app" style="padding:16px 18px"><p id="br-etat" class="sous"></p><input type="file" id="br-f" accept="application/pdf"> <button class="btn dark s" id="br-ok" type="button">Envoyer la brochure</button> <button class="btn gris s" id="br-raz" type="button">Revenir à la brochure automatique</button></div>' +
    '<h2 style="margin-top:24px">Photos des matières (espaces élève et parent)</h2><p class="sous">Une photo par matière (mathématiques, physique, EPS, espagnol, allemand, travail manuel…). Elle remplace l\'image d\'origine pour tous les élèves.</p><div id="mt-l" class="carte-app" style="padding:14px 18px;display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:14px"></div>' +
    '<h2 style="margin-top:24px">Modifications enregistrées</h2><div id="ed-liste"><p class="sous">Chargement…</p></div>';
  $('#ed-go').onclick = () => window.open($('#ed-p').value + '.html?edition=1', '_blank');
  const etatBr = async () => { try { const d = await DB.collection('informations_site').doc('brochure').get(); $('#br-etat').innerHTML = d.exists && d.data().url ? 'Brochure actuelle : <a href="' + esc(d.data().url) + '" target="_blank" rel="noopener">voir le fichier</a>' : 'Aucun fichier : brochure automatique.'; } catch(e){} };
  etatBr();
  $('#br-ok').onclick = async () => { const f = $('#br-f').files[0]; if (!f) return alert('Choisissez un fichier PDF.'); try { const u = await uploadToCloudinary(f); await DB.collection('informations_site').doc('brochure').set({ url: u, date: Date.now() }); A.log('Brochure PDF', f.name); etatBr(); alert('Brochure enregistrée.'); } catch(e){ alert('Échec : ' + (e.message || e)); } };
  $('#br-raz').onclick = async () => { try { await DB.collection('informations_site').doc('brochure').set({ url: '' }); etatBr(); } catch(e){ alert('Échec : ' + (e.message || e)); } };
  const liste = async () => {
    let t = {}, im = {}; try { const [a, b] = await Promise.all([DB.collection('contenu_site').doc('remplacements').get(), DB.collection('contenu_site').doc('images_remplacees').get()]); t = a.exists ? a.data() : {}; im = b.exists ? b.data() : {}; } catch(e){}
    const kt = Object.keys(t).sort((x, y) => (t[y].t || 0) - (t[x].t || 0)), ki = Object.keys(im).sort((x, y) => (im[y].t || 0) - (im[x].t || 0));
    $('#ed-liste').innerHTML = (kt.length || ki.length) ? kt.map(k => '<div class="carte-app" style="padding:12px 16px"><small style="color:var(--gris)">Texte · page « ' + esc(t[k].p || '') + ' »</small><div><s style="color:#8a8f9c">' + esc(String(t[k].o || '').slice(0, 160)) + '</s></div><div><b>' + String(t[k].n || '').replace(/</g, '&lt;') + '</b></div><button class="btn gris s" data-t="' + k + '" type="button">Rétablir l\'original</button></div>').join('') +
      ki.map(k => '<div class="carte-app" style="padding:12px 16px;display:flex;gap:14px;align-items:center;flex-wrap:wrap"><small style="color:var(--gris);width:100%">Image · page « ' + esc(im[k].p || '') + ' »</small><img alt="" src="' + esc(im[k].o) + '" style="height:64px;border-radius:8px"> → <img alt="" src="' + esc(im[k].n) + '" style="height:64px;border-radius:8px"><button class="btn gris s" data-i="' + k + '" type="button">Rétablir l\'originale</button></div>').join('') : '<div class="vide-app">Aucune modification pour le moment.</div>';
  };
  el.addEventListener('click', async e => { const b = e.target.closest('[data-t],[data-i]'); if (!b) return; const doc = b.dataset.t ? 'remplacements' : 'images_remplacees', k = b.dataset.t || b.dataset.i; try { await DB.collection('contenu_site').doc(doc).update({ [k]: FV().delete() }); try { sessionStorage.removeItem('bhn_ed'); } catch(x){} A.log('Rétablir', k); liste(); } catch(err){ alert('Échec : ' + (err.message || err)); } });
  liste();
  const mats = Object.entries(S.matiereImages || {}).filter(([k, f]) => !/^https?:/.test(f)); const h = k => window.BHN_EDITION ? BHN_EDITION.hach(k) : '';
  const matDessin = async () => { let im = {}; try { const d = await DB.collection('contenu_site').doc('images_remplacees').get(); im = d.exists ? d.data() : {}; } catch(e){}
    $('#mt-l').innerHTML = mats.map(([k, f]) => { const src = 'images/matieres/' + f + '.jpg', e = im['i' + h(src)]; return '<div style="text-align:center"><img alt="" src="' + esc(e && e.n || src) + '" style="width:100%;height:90px;object-fit:cover;border-radius:10px;background:#e8ecf5" onerror="this.style.opacity=.25"><b style="display:block;margin:6px 0 2px">' + esc(k.replace(/^eleve-/, '')) + '</b><input type="file" accept="image/*" data-mu="' + esc(src) + '" style="width:100%;font-size:.8rem">' + (e ? '<button class="btn gris s" data-mr="' + esc(src) + '" type="button" style="margin-top:4px">Rétablir</button>' : '') + '</div>'; }).join(''); };
  matDessin();
  $('#mt-l').addEventListener('change', async e => { const src = e.target.getAttribute && e.target.getAttribute('data-mu'); if (!src || !e.target.files[0]) return; try { const u = await uploadToCloudinary(e.target.files[0]); await DB.collection('contenu_site').doc('images_remplacees').set({ ['i' + h(src)]: { o: src, n: u, p: 'matieres', t: Date.now() } }, { merge: true }); try { sessionStorage.removeItem('bhn_ed'); } catch(x){} A.log('Photo de matière', src); matDessin(); liste(); } catch(err){ alert('Échec : ' + (err.message || err)); } });
  $('#mt-l').addEventListener('click', async e => { const src = e.target.getAttribute && e.target.getAttribute('data-mr'); if (!src) return; try { await DB.collection('contenu_site').doc('images_remplacees').update({ ['i' + h(src)]: FV().delete() }); try { sessionStorage.removeItem('bhn_ed'); } catch(x){} matDessin(); liste(); } catch(err){ alert('Échec : ' + (err.message || err)); } });
});

/* ---------- Assistant du site : questions et réponses ajoutées par l'administration ---------- */
A.def('assistant', 'Assistant du site', async el => {
  if (!A.estSuper()) return reserve(el);
  let items = []; const lire = async () => { try { const d = await DB.collection('contenu_site').doc('assistant').get(); items = d.exists && Array.isArray(d.data().items) ? d.data().items : []; } catch(e){} };
  const sauver = async () => { await DB.collection('contenu_site').doc('assistant').set({ items }); A.log('Assistant du site', items.length + ' réponses'); };
  const dessin = () => { $('#as-l').innerHTML = items.length ? items.map((x, i) => '<div class="carte-app" style="padding:12px 16px"><b>' + esc(x.q) + '</b>' + (x.autres && x.autres.length ? '<div><small style="color:var(--gris)">Autres formulations : ' + esc(x.autres.join(' · ')) + '</small></div>' : '') + '<div>' + esc(x.a) + '</div>' + (x.lien ? '<small>Lien : ' + esc(x.lien) + '</small><br>' : '') + '<button class="btn gris s" data-d="' + i + '" type="button">Supprimer</button></div>').join('') : '<div class="vide-app">Aucune réponse ajoutée : l\'assistant utilise sa base de connaissances du site.</div>'; };
  el.innerHTML = '<h1>Assistant du site</h1><p class="sous">L\'assistant connaît déjà plus de 240 sujets tirés du site. Ajoutez ici vos propres questions et réponses (elles passent en priorité) : par exemple la date de rentrée, les frais, un nouvel événement.</p>' +
    '<form id="as-f" class="form carte-app" style="padding:16px 18px"><label>Question type *<input name="q" required maxlength="200" placeholder="Quand est la rentrée ?"></label><label>Autres façons de la poser (séparées par des points-virgules)<input name="autres" maxlength="400" placeholder="date de rentrée; reprise des cours"></label><label>Mots-clés (séparés par des espaces)<input name="mots" maxlength="300" placeholder="rentree reprise cours septembre"></label><label>Réponse *<textarea name="a" required rows="3" maxlength="800"></textarea></label><label>Lien (facultatif)<input name="lien" maxlength="200" placeholder="calendrier.html"></label><label>Texte du lien<input name="lienTexte" maxlength="60" placeholder="Voir le calendrier"></label><button class="btn dark" type="submit">Ajouter</button></form><h2 style="margin-top:20px">Réponses ajoutées</h2><div id="as-l"></div>';
  await lire(); dessin();
  $('#as-f').onsubmit = async e => { e.preventDefault(); const f = e.target.elements; items.push({ q: f.q.value.trim(), autres: f.autres.value.split(';').map(x => x.trim()).filter(Boolean), mots: f.mots.value.trim(), a: f.a.value.trim(), lien: f.lien.value.trim(), lienTexte: f.lienTexte.value.trim() }); try { await sauver(); e.target.reset(); dessin(); } catch(err){ items.pop(); alert('Échec : ' + (err.message || err)); } };
  $('#as-l').onclick = async e => { const b = e.target.closest('[data-d]'); if (!b || !confirm('Supprimer cette réponse ?')) return; const sv = items.slice(); items.splice(+b.dataset.d, 1); try { await sauver(); dessin(); } catch(err){ items = sv; alert('Échec : ' + (err.message || err)); } };
});
})();
