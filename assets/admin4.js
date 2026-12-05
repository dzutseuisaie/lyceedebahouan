/* Lycée de Bahouan - administration (partie 4) : répartition des classes.
   1) Entrée en 6e : liste du concours (photo → lecture automatique → vérification) répartie entre 6e A et 6e B.
   2) Passage en 4e : choix espagnol / allemand fait en 5e → listes 4e A (Allemand) et 4e B (Espagnol).
   3) Suivi : le passage change la classe de la même fiche (même code de suivi) et garde l'historique des classes. */
(function(){
const S = window.SITE, esc = window.esc, A = window.ADM;
const $ = (s, r) => (r || document).querySelector(s);
const nomAff = x => ((x.nom || '') + ' ' + (x.prenom || '')).trim();
const cle = x => L.roster.jetons(nomAff(x));
const anneeSuiv = a => { const y = +String(a).slice(0, 4); return (y + 1) + '/' + (y + 2); };

/* ---------- Répartition équilibrée ----------
   rang      : serpentin A B B A A B B A… selon l'ordre de la liste (les meilleurs rangs sont répartis à parts égales)
   alpha     : tri alphabétique puis serpentin
   hasard    : mélange puis serpentin
   Si « équilibrer garçons/filles » est coché, chaque sexe est réparti séparément, en commençant par la classe la moins fournie. */
A.repartir = (eleves, methode, parSexe) => {
  let l = eleves.slice();
  if (methode === 'alpha') l.sort((a, b) => nomAff(a).localeCompare(nomAff(b), 'fr'));
  if (methode === 'hasard') for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  const A_ = [], B_ = [];
  const serp = (liste, dest) => { liste.forEach((x, i) => { const aA = (i % 4 === 0 || i % 4 === 3); dest(x, aA); }); };
  const aSexe = parSexe && l.some(x => x.sexe === 'M' || x.sexe === 'F');
  if (!aSexe) serp(l, (x, a) => (a ? A_ : B_).push(x));
  else {
    const groupes = [l.filter(x => x.sexe === 'F'), l.filter(x => x.sexe === 'M'), l.filter(x => x.sexe !== 'F' && x.sexe !== 'M')];
    groupes.forEach(g => { const debutA = A_.length <= B_.length; g.forEach((x, i) => { const a = debutA ? (i % 4 === 0 || i % 4 === 3) : !(i % 4 === 0 || i % 4 === 3); (a ? A_ : B_).push(x); }); });
  }
  return [A_, B_];
};

const imprimer = (titre, colonnes) => {
  const w = window.open('', '_blank'); if (!w) return alert('Autorisez les fenêtres pour imprimer.');
  w.document.write('<!doctype html><meta charset="utf-8"><title>' + esc(titre) + '</title><style>body{font:15px Georgia,serif;margin:30px;color:#111}h1{margin:0 0 4px}h2{margin:24px 0 6px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:4px 8px;text-align:left}p{color:#555;margin:0 0 10px}@media print{h2{break-before:page}h2:first-of-type{break-before:auto}}</style><h1>Lycée de Bahouan</h1><p>' + esc(titre) + '</p>' +
    colonnes.map(c => '<h2>' + esc(c.nom) + ' · ' + c.liste.length + ' élève(s)</h2><table><tr><th>N°</th><th>Nom et prénom</th><th>Sexe</th></tr>' + c.liste.map((x, i) => '<tr><td>' + (i + 1) + '</td><td>' + esc(nomAff(x)) + '</td><td>' + esc(x.sexe || '') + '</td></tr>').join('') + '</table>').join('') + '<script>onload=function(){print()}<\/script>');
  w.document.close();
};
const exporter = (nom, colonnes) => L.csv(nom + '.csv', [['Classe', 'N°', 'Nom', 'Prénom', 'Sexe']].concat(...colonnes.map(c => c.liste.map((x, i) => [c.nom, i + 1, x.nom || '', x.prenom || '', x.sexe || '']))));

/* crée les fiches d'élèves d'une classe (comme l'import d'une fiche de classe) */
async function creerEleves(rows, classe, annee){
  const faits = [];
  for (let i = 0; i < rows.length; i += 100) {
    const b = DB.batch(), lot = [];
    for (const r of rows.slice(i, i + 100)) {
      const ref = DB.collection('eleves').doc(), code = Session.nouveauCode(), d = { nom: r.nom, prenom: r.prenom || '', classe, annee, code, statut: 'valide', dateInscription: new Date().toLocaleString() };
      if (r.sexe) d.sexe = r.sexe;
      b.set(ref, d); b.set(DB.collection('suivi').doc(code), { eleveId: ref.id, nom: r.nom, prenom: r.prenom || '', classe, annee, updated: Date.now() });
      lot.push({ id: ref.id, nom: r.nom, prenom: r.prenom || '', classe, annee });
    }
    await b.commit(); faits.push(...lot);
    try { await A.rosterLot(lot, true); } catch(e){ console.warn('Liste d\'inscription', e); }
  }
  return faits.length;
}

const colonnesHtml = (cols, mobile) => '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;margin:12px 0">' + cols.map((c, k) =>
  '<div class="carte-app" style="margin:0"><h3 style="margin-top:0">' + esc(c.nom) + ' <small>(' + c.liste.length + ')</small></h3>' +
  (c.liste.length ? '<ol style="margin:0;padding-left:22px">' + c.liste.map((x, i) => '<li>' + esc(nomAff(x)) + (x.sexe ? ' <small>(' + esc(x.sexe) + ')</small>' : '') + (mobile ? ' <button type="button" class="petit-lien" data-mv="' + k + ':' + i + '" title="Changer de classe">⇄</button>' : '') + '</li>').join('') + '</ol>' : '<p class="sous">Aucun élève.</p>') + '</div>').join('') + '</div>';

A.def('repartition', 'Répartition des classes', async el => {
  if (Session.role !== 'super' && Session.role !== 'admin') { el.innerHTML = '<h1>Réservé</h1><div class="vide-app">Cette section est réservée à l\'administration.</div>'; return; }
  el.innerHTML = '<h1>Répartition des classes</h1><p class="sous">Entrée en 6e (liste du concours) et passage en 4e (choix espagnol ou allemand). Les classes proposées viennent de la configuration du site ; l\'évolution de chaque élève est conservée d\'une année à l\'autre.</p>' +
    '<div class="tabs-mini" style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0"><button class="btn dark s" id="rp-t1" type="button">Entrée en 6e</button><button class="btn s" id="rp-t2" type="button">Passage en 4e</button><button class="btn s" id="rp-t3" type="button">Passage de classe</button></div><div id="rp-c"></div>';
  const C = $('#rp-c'), tabs = ['rp-t1', 'rp-t2', 'rp-t3'];
  const onglet = n => { tabs.forEach((t, i) => $('#' + t).className = 'btn s' + (i === n ? ' dark' : '')); [entree, quatrieme, passage][n](); };
  tabs.forEach((t, i) => $('#' + t).onclick = () => onglet(i));

  /* ---------- 1. Entrée en 6e ---------- */
  function entree(){
    C.innerHTML = '<div class="carte-app"><h3>1. Liste du concours d\'entrée</h3>' +
      '<div class="filtres"><label>Année académique d\'entrée' + L.anneeField({ name: 'annee', value: L.anneeCourante(), id: 'en-a' }) + '</label>' +
      '<button class="btn dark s" id="en-ocr" type="button">📷 Photographier la liste</button></div>' +
      '<label style="display:block;margin-top:10px">Liste lue (un élève par ligne : « NOM Prénom », dans l\'ordre du concours). Vous pouvez aussi la taper ou la coller.<textarea id="en-txt" rows="8" style="width:100%" placeholder="1. ABENA Marie&#10;2. TCHOUA Paul&#10;…"></textarea></label>' +
      '<p style="display:flex;gap:8px;flex-wrap:wrap;align-items:end"><label>Méthode<select id="en-m"><option value="rang">Par rang du concours (serpentin A B B A)</option><option value="alpha">Par ordre alphabétique</option><option value="hasard">Au hasard</option></select></label>' +
      '<label class="case"><input type="checkbox" id="en-s"> Équilibrer garçons/filles (si le sexe est indiqué)</label><button class="btn dark s" id="en-go" type="button">Vérifier et répartir</button></p></div><div id="en-res"></div>';
    $('#en-ocr').onclick = async () => {
      const t = await L.ocr.scanner('Liste du concours d\'entrée en 6e', 'Cadrez la liste : un élève par ligne, dans l\'ordre. Si elle a plusieurs pages, capturez-les l\'une après l\'autre.'); L.ocr.fin(); if (t == null) return;
      $('#en-txt').value = ($('#en-txt').value ? $('#en-txt').value + '\n' : '') + String(t).trim(); };
    $('#en-go').onclick = () => {
      const a = $('#en-a').value; if (!L.anneeOk(a)) return alert(L.MSG_ANNEE);
      let txt = $('#en-txt').value; let l = L.roster.analyserListe(txt);
      if (!l.length) l = L.roster.analyserListe(txt.split(/\r?\n/).filter(x => x.trim()).map((x, i) => (i + 1) + '. ' + x.replace(/^\s*\d+\s*[.)\-:]?\s*/, '')).join('\n'));
      if (!l.length) return alert('Aucun nom lu. Collez ou tapez la liste, un élève par ligne.');
      verif(l, a);
    };
  }
  function verif(l, annee){
    const ligne = (r, i) => '<tr><td>' + (i + 1) + '</td><td><input class="rv-n" style="width:100%;min-width:180px" value="' + esc(r.nom) + '"></td><td><input class="rv-p" style="width:100%;min-width:120px" value="' + esc(r.prenom) + '"></td><td><select class="rv-s"><option value="">—</option><option' + (r.sexe === 'M' ? ' selected' : '') + '>M</option><option' + (r.sexe === 'F' ? ' selected' : '') + '>F</option></select></td><td><button class="petit-lien rv-x" type="button">Retirer</button></td></tr>';
    $('#en-res').innerHTML = '<div class="carte-app"><h3>2. Vérification des noms (' + l.length + ')</h3><p class="sous">Corrigez les noms comme sur la liste officielle. Le sexe est facultatif mais permet d\'équilibrer garçons et filles.</p>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Rang</th><th>Nom</th><th>Prénom</th><th>Sexe</th><th></th></tr></thead><tbody id="rv-tb">' + l.map(ligne).join('') + '</tbody></table></div>' +
      '<p><button class="btn gris s" id="rv-add" type="button">+ Ajouter une ligne</button> <button class="btn dark" id="rv-ok" type="button">3. Répartir entre 6e A et 6e B</button></p></div><div id="rv-out"></div>';
    const tb = $('#rv-tb'), renum = () => [...tb.rows].forEach((tr, i) => tr.cells[0].textContent = i + 1);
    tb.onclick = e => { if (e.target.closest('.rv-x')) { e.target.closest('tr').remove(); renum(); } };
    $('#rv-add').onclick = () => { tb.insertAdjacentHTML('beforeend', ligne({ nom: '', prenom: '' }, tb.rows.length)); };
    $('#rv-ok').onclick = () => {
      const rows = [], vus = new Set();
      for (const tr of tb.rows) { const nom = tr.querySelector('.rv-n').value.trim().replace(/\s+/g, ' ').slice(0, 80), prenom = tr.querySelector('.rv-p').value.trim().replace(/\s+/g, ' ').slice(0, 80); if (!nom) continue;
        const k = L.roster.jetons(nom + ' ' + prenom); if (k.length < 3) return alert('Ligne ' + tr.cells[0].textContent + ' : nom trop court.'); if (vus.has(k)) return alert('« ' + nom + ' ' + prenom + ' » apparaît deux fois : retirez une ligne.'); vus.add(k);
        rows.push({ nom, prenom, sexe: tr.querySelector('.rv-s').value }); }
      if (rows.length < 2) return alert('Il faut au moins deux élèves.');
      let cols = A.repartir(rows, $('#en-m').value, $('#en-s').checked).map((liste, k) => ({ nom: k ? '6e B' : '6e A', liste }));
      const dessiner = () => { $('#rv-out').innerHTML = '<div class="carte-app"><h3>Résultat</h3><p class="sous">Effectifs : 6e A = ' + cols[0].liste.length + ', 6e B = ' + cols[1].liste.length + ' (écart ' + Math.abs(cols[0].liste.length - cols[1].liste.length) + '). Le bouton ⇄ déplace un élève dans l\'autre classe.</p>' + colonnesHtml(cols, true) +
        '<p style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn gris s" id="ro-p" type="button">Imprimer les listes</button><button class="btn gris s" id="ro-c" type="button">Exporter (CSV)</button><button class="btn dark" id="ro-s" type="button">Enregistrer les élèves dans 6e A et 6e B</button></p><div class="msg" role="status"></div></div>';
        $('#rv-out').onclick = e => { const b = e.target.closest('[data-mv]'); if (!b) return; const [k, i] = b.dataset.mv.split(':').map(Number); cols[1 - k].liste.push(cols[k].liste.splice(i, 1)[0]); dessiner(); };
        $('#ro-p').onclick = () => imprimer('Entrée en 6e · ' + annee, cols); $('#ro-c').onclick = () => exporter('6e-' + annee.replace('/', '-'), cols);
        $('#ro-s').onclick = async () => { const m = $('#rv-out .msg'), b = $('#ro-s'); b.disabled = true;
          try { const deja = new Set(); for (const c of cols) (await L.eleves(c.nom, annee)).forEach(x => deja.add(cle(x)));
            let n = 0, ig = 0; for (const c of cols) { const nv = c.liste.filter(x => { if (deja.has(cle(x))) { ig++; return false; } return true; }); if (nv.length) n += await creerEleves(nv, c.nom, annee); }
            try { A.log('Répartition 6e', annee + ' : ' + n + ' élèves (' + cols[0].liste.length + '/' + cols[1].liste.length + ')'); } catch(e){}
            L.say(m, true, n + ' élève(s) enregistré(s)' + (ig ? ', ' + ig + ' déjà présent(s) ignoré(s)' : '') + '. Retrouvez-les dans « Élèves ».'); }
          catch(err){ L.say(m, false, 'Échec : ' + (err.code ? '[' + err.code + '] ' : '') + (err.message || err)); b.disabled = false; } };
      };
      dessiner(); $('#rv-out').scrollIntoView({ behavior: 'smooth' });
    };
  }

  /* ---------- 2. Passage en 4e selon la langue vivante 2 ---------- */
  async function quatrieme(){
    const cinq = S.classes.filter(c => L.niveau(c) === 5);
    C.innerHTML = '<div class="carte-app"><h3>Choix de langue des élèves de 5e</h3><p class="sous">Chaque élève choisit Espagnol ou Allemand dans « Mon profil » (espace élève). Vous pouvez aussi saisir ou corriger le choix ici.</p>' +
      '<div class="filtres"><label>Année académique de la 5e' + L.anneeField({ name: 'annee', value: L.anneeCourante(), id: 'q-a' }) + '</label><button class="btn dark s" id="q-go" type="button">Afficher</button></div></div><div id="q-res"></div>';
    $('#q-go').onclick = async () => {
      const a = $('#q-a').value; if (!L.anneeOk(a)) return alert(L.MSG_ANNEE);
      const res = $('#q-res'); res.innerHTML = '<p class="sous">Chargement…</p>';
      let tous = []; try { for (const c of cinq) tous.push(...await L.eleves(c, a)); } catch(e){ res.innerHTML = '<div class="vide-app">Chargement impossible.</div>'; return; }
      tous = tous.filter(x => (x.statut || 'valide') === 'valide');
      if (!tous.length) { res.innerHTML = '<div class="vide-app">Aucun élève de 5e pour ' + esc(a) + '. Enregistrez d\'abord les élèves de 5e (rubrique « Élèves »).</div>'; return; }
      const dessiner = () => {
        const al = tous.filter(x => x.lv2 === 'Allemand'), es = tous.filter(x => x.lv2 === 'Espagnol'), sans = tous.filter(x => x.lv2 !== 'Allemand' && x.lv2 !== 'Espagnol');
        const cols = [{ nom: '4e A Allemand', liste: al }, { nom: '4e B Espagnol', liste: es }];
        res.innerHTML = '<div class="carte-app"><h3>Choix saisis (' + (al.length + es.length) + ' sur ' + tous.length + ')</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Élève</th><th>Classe de 5e</th><th>Langue vivante 2</th></tr></thead><tbody>' +
          tous.map((x, i) => '<tr><td>' + esc(nomAff(x)) + '</td><td>' + esc(x.classe) + '</td><td><select data-lv="' + i + '"><option value="">À choisir…</option><option' + (x.lv2 === 'Allemand' ? ' selected' : '') + '>Allemand</option><option' + (x.lv2 === 'Espagnol' ? ' selected' : '') + '>Espagnol</option></select></td></tr>').join('') + '</tbody></table></div></div>' +
          '<div class="carte-app"><h3>Listes de 4e pour ' + esc(anneeSuiv(a)) + '</h3>' + (sans.length ? '<p class="sous" style="color:#9a3412">' + sans.length + ' élève(s) n\'ont pas encore choisi : ' + esc(sans.map(nomAff).join(', ')) + '.</p>' : '') + colonnesHtml(cols, false) +
          '<p style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn gris s" id="q-p" type="button">Imprimer les listes</button><button class="btn gris s" id="q-c" type="button">Exporter (CSV)</button><button class="btn dark" id="q-ok" type="button">Faire passer ces élèves en 4e (' + esc(anneeSuiv(a)) + ')</button></p><div class="msg" role="status"></div></div>';
        res.onchange = async e => { const s = e.target.closest('[data-lv]'); if (!s) return; const x = tous[+s.dataset.lv]; try { await DB.collection('eleves').doc(x.id).set({ lv2: s.value }, { merge: true }); x.lv2 = s.value; dessiner(); } catch(err){ alert('Enregistrement impossible : ' + (err.code || err.message)); } };
        $('#q-p').onclick = () => imprimer('Passage en 4e · ' + anneeSuiv(a), cols); $('#q-c').onclick = () => exporter('4e-' + anneeSuiv(a).replace('/', '-'), cols);
        $('#q-ok').onclick = async () => { const m = res.querySelector('.carte-app:last-child .msg'); if (!al.length && !es.length) return L.say(m, false, 'Aucun choix enregistré.');
          if (!confirm('Faire passer ' + (al.length + es.length) + ' élève(s) en 4e pour ' + anneeSuiv(a) + ' ? Leur fiche et leur code de suivi sont conservés ; l\'historique des classes est mis à jour.')) return;
          $('#q-ok').disabled = true; try { const n = await A.passer(es.map(x => [x, '4e B Espagnol']).concat(al.map(x => [x, '4e A Allemand'])), a, anneeSuiv(a)); L.say(m, true, n + ' élève(s) passé(s) en 4e.'); try { A.log('Passage en 4e', n + ' élèves, ' + anneeSuiv(a)); } catch(e){} }
          catch(err){ L.say(m, false, 'Échec : ' + (err.code ? '[' + err.code + '] ' : '') + (err.message || err)); $('#q-ok').disabled = false; } };
      };
      dessiner();
    };
  }

  /* ---------- 3. Passage de classe (6e → 5e, 3e → Seconde, etc.) ---------- */
  function passage(){
    C.innerHTML = '<div class="carte-app"><h3>Passage de classe à la fin de l\'année</h3><p class="sous">Les élèves choisis gardent leur fiche et leur code de suivi : leurs notes de chaque année restent consultables. Seuls la classe et l\'année changent, et l\'historique est conservé.</p>' +
      '<div class="filtres"><label>Classe actuelle<select id="p-c">' + L.options(S.classes, '', 'Choisir…') + '</select></label><label>Année actuelle' + L.anneeField({ name: 'annee', value: L.anneeCourante(), id: 'p-a' }) + '</label><label>Nouvelle classe<select id="p-n">' + L.options(S.classes, '', 'Choisir…') + '</select></label><button class="btn dark s" id="p-go" type="button">Afficher</button></div></div><div id="p-res"></div>';
    $('#p-go').onclick = async () => {
      const c = $('#p-c').value, n = $('#p-n').value, a = $('#p-a').value; if (!c || !n) return alert('Choisissez la classe actuelle et la nouvelle classe.'); if (!L.anneeOk(a)) return alert(L.MSG_ANNEE);
      const l = (await L.eleves(c, a)).filter(x => (x.statut || 'valide') === 'valide'), res = $('#p-res');
      if (!l.length) { res.innerHTML = '<div class="vide-app">Aucun élève dans ' + esc(c) + ' pour ' + esc(a) + '.</div>'; return; }
      res.innerHTML = '<div class="carte-app"><h3>' + esc(c) + ' → ' + esc(n) + ' (' + esc(anneeSuiv(a)) + ')</h3><p class="sous">Décochez les redoublants : ils restent dans leur classe.</p>' + l.map((x, i) => '<label class="case" style="display:block"><input type="checkbox" checked data-i="' + i + '"> ' + esc(nomAff(x)) + '</label>').join('') +
        '<p><button class="btn dark" id="p-ok" type="button">Faire passer les élèves cochés</button></p><div class="msg" role="status"></div></div>';
      $('#p-ok').onclick = async () => { const ch = [...res.querySelectorAll('input[data-i]:checked')].map(i => l[+i.dataset.i]), m = res.querySelector('.msg');
        if (!ch.length) return L.say(m, false, 'Aucun élève coché.'); if (!confirm('Faire passer ' + ch.length + ' élève(s) en ' + n + ' pour ' + anneeSuiv(a) + ' ?')) return;
        $('#p-ok').disabled = true; try { const k = await A.passer(ch.map(x => [x, n]), a, anneeSuiv(a)); L.say(m, true, k + ' élève(s) passé(s) en ' + n + '.'); try { A.log('Passage de classe', c + ' → ' + n + ' (' + k + ')'); } catch(e){} }
        catch(err){ L.say(m, false, 'Échec : ' + (err.code ? '[' + err.code + '] ' : '') + (err.message || err)); $('#p-ok').disabled = false; } };
    };
  }
  onglet(0);
});

/* change la classe et l'année de la même fiche (même code) et ajoute une ligne à l'historique */
A.passer = async (paires, annee, anneeN) => {
  let n = 0;
  for (let i = 0; i < paires.length; i += 150) {
    const b = DB.batch(), lot = [];
    paires.slice(i, i + 150).forEach(([x, cl]) => {
      const hist = (x.historique || []).concat([{ annee, classe: x.classe, passage: new Date().toISOString().slice(0, 10) }]).slice(-15);
      b.set(DB.collection('eleves').doc(x.id), { classe: cl, annee: anneeN, historique: hist }, { merge: true });
      if (x.code) b.set(DB.collection('suivi').doc(x.code), { classe: cl, annee: anneeN, updated: Date.now() }, { merge: true });
      lot.push({ id: x.id, nom: x.nom, prenom: x.prenom, classe: cl, annee: anneeN }); });
    await b.commit(); n += lot.length;
    try { await A.rosterLot(lot, true); } catch(e){ console.warn('Liste d\'inscription', e); }
  }
  return n;
};

/* ---------- Coefficients : chaque enseignant règle ceux de sa matière, dans ses salles ---------- */
A.def('coefficients', 'Coefficients', async el => {
  const ens = A.estEns(), classes = A.classesPerm();
  el.innerHTML = '<h1>Coefficients</h1><p class="sous">' + (ens ? 'Réglez le coefficient de votre matière, salle par salle. Il est appliqué aux moyennes et aux bulletins.' : 'Réglez le coefficient de chaque matière, salle par salle (les enseignants peuvent aussi régler le leur).') + ' Un coefficient enregistré ici vaut pour toutes les années ; un coefficient enregistré pour une classe et une année dans « Notes » reste prioritaire.</p>' +
    '<div class="filtres"><label>Salle de classe<select id="cf-c">' + L.options(classes, '', 'Choisir…') + '</select></label></div><div id="cf-r"></div>';
  $('#cf-c').onchange = () => {
    const c = $('#cf-c').value, r = $('#cf-r'); if (!c) { r.innerHTML = ''; return; }
    const cols = A.cols(c);
    if (!cols.length) { r.innerHTML = '<div class="vide-app">Aucune matière à régler dans cette salle.</div>'; return; }
    r.innerHTML = '<div class="carte-app"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Matière</th><th>Coefficient</th></tr></thead><tbody>' + cols.map(([m, v]) => '<tr><td>' + esc(m) + '</td><td><input class="cf-i" type="number" min="0" max="20" step="0.5" data-m="' + esc(m) + '" value="' + v + '" style="width:80px"></td></tr>').join('') + '</tbody></table></div>' +
      '<p><button class="btn dark" id="cf-ok" type="button">Enregistrer</button></p><div class="msg" role="status"></div></div>';
    $('#cf-ok').onclick = async () => {
      const m = r.querySelector('.msg'), co = {};
      for (const i of r.querySelectorAll('.cf-i')) { const v = parseFloat(i.value); if (isNaN(v) || v < 0 || v > 20) return L.say(m, false, 'Coefficient invalide pour ' + i.dataset.m + ' (0 à 20).'); co[i.dataset.m] = v; }
      try { await DB.collection('coefs_matieres').doc(L.profId(c)).set({ classe: c, c: co, maj: Date.now() }, { merge: true });
        S.coefOv = S.coefOv || {}; S.coefOv[c] = Object.assign({}, S.coefOv[c] || {}, co); try { A.log('Coefficients modifiés', c); } catch(e){}
        L.say(m, true, 'Coefficients enregistrés pour ' + c + '.'); }
      catch(err){ L.say(m, false, 'Enregistrement impossible' + (err.code ? ' [' + err.code + ']' : '') + '. Publiez d\'abord les nouvelles règles Firestore (firestore.rules).'); }
    };
  };
});

/* ---------- Classes et matières (super administrateur) ---------- */
A.def('structure', 'Classes et matières', async el => {
  if (Session.role !== 'super') { el.innerHTML = '<h1>Réservé</h1><div class="vide-app">Cette section est réservée au super administrateur.</div>'; return; }
  const nrm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const slug = t => nrm(t).replace(/ /g, '-').slice(0, 30);
  const d0 = S.structure || {};
  const E = { classes: S.classes.slice(), plus: (d0.matieresPlus || []).map(x => Object.assign({}, x)), moins: (d0.matieresMoins || []).slice(), par: JSON.parse(JSON.stringify(d0.parClasse || {})), img: Object.assign({}, d0.images || {}) };
  const tous = () => (S.matieresBase || S.matieres).concat(E.plus.filter(p => !(S.matieresBase || []).some(b => b.k === p.k)).map(p => ({ k: p.k, l: p.l, n: p.n || [p.l], s: ['__perso'], perso: true, coef: p.coef })));
  const coefDe = m => { if (m.perso) return m.coef || 1; const c = (S.notesMatieres.find(x => (m.n || [])[0] === x[0]) || [0, ''])[1]; return c; };
  const imgDe = m => { const v = E.img[m.k] || (m.perso ? (E.plus.find(p => p.k === m.k) || {}).img : '') || (S.matiereImages || {})[m.k]; return !v ? '' : (/^https?:/.test(v) ? v : 'images/matieres/' + v + '.jpg'); };
  const sauver = async (msg) => { const o = { classes: E.classes, matieresPlus: E.plus, matieresMoins: E.moins, parClasse: E.par, images: E.img, maj: Date.now() };
    try { await DB.collection('contenu_site').doc('structure').set(o); try { A.log('Classes et matières modifiées', msg || ''); } catch(e){} S.structure = o; return true; }
    catch(err){ alert('Enregistrement impossible' + (err.code ? ' [' + err.code + ']' : '') + '.'); return false; } };
  const photo = async f => { if (!f) return ''; if (!/^image\//.test(f.type)) throw new Error('Choisissez une image.'); return window.uploadToCloudinary(f); };
  const ini = m => esc((m.l || '?').trim().slice(0, 2));

  el.innerHTML = '<h1>Classes et matières</h1><p class="sous">Ajoutez ou retirez des salles de classe et des matières, choisissez les matières de chaque salle et leur photo. Les pages déjà ouvertes montrent les changements après rechargement.</p>' +
    '<div class="carte-app"><h3>Salles de classe</h3><div id="st-cl"></div><div class="filtres"><label>Nouvelle salle<input id="st-nc" placeholder="Exemple : 6e C, Seconde D, 4e C Allemand" maxlength="30"></label><button class="btn dark s" id="st-addc" type="button">Ajouter la salle</button></div><p class="sous">Le nom doit commencer par 6e, 5e, 4e, 3e, Seconde, Première ou Terminale. En 4e/3e et en série A, terminez par Allemand ou Espagnol. Retirer une salle la cache des listes ; les élèves déjà enregistrés gardent leur fiche.</p></div>' +
    '<div class="carte-app"><h3>Matières</h3><div id="st-mt"></div><div class="filtres"><label>Nouvelle matière<input id="st-nm" maxlength="40" placeholder="Exemple : Latin, Mathématiques"></label><label>Coefficient<input id="st-co" type="number" min="0" max="20" step="0.5" value="2" style="width:80px"></label><label>Photo (facultative)<input id="st-ph" type="file" accept="image/*"></label><button class="btn dark s" id="st-addm" type="button">Ajouter la matière</button></div><p class="sous">Si la matière existe déjà (Mathématiques, Anglais…), sa photo du site est réutilisée. Sans photo, les initiales s\'affichent ; vous pourrez en ajouter une plus tard.</p></div>' +
    '<div class="carte-app"><h3>Matières de chaque salle</h3><div class="filtres"><label>Salle<select id="st-sc"></select></label></div><div id="st-sm"></div></div>';

  const dClasses = () => { $('#st-cl').innerHTML = '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px">' + E.classes.map((c, i) => '<span class="puce" style="display:inline-flex;gap:8px;align-items:center;background:#eef2fb;border-radius:999px;padding:6px 12px">' + esc(c) + ' <button type="button" class="petit-lien" data-rc="' + i + '" title="Retirer" aria-label="Retirer ' + esc(c) + '">✕</button></span>').join('') + '</div>';
    $('#st-sc').innerHTML = L.options(E.classes, $('#st-sc').value || '', 'Choisir…'); };
  const dMat = () => { $('#st-mt').innerHTML = '<div class="tbl-wrap"><table class="tbl"><thead><tr><th></th><th>Matière</th><th>Coef.</th><th>Photo</th><th></th></tr></thead><tbody>' + tous().map(m => { const mas = E.moins.includes(m.k), u = imgDe(m);
    return '<tr' + (mas ? ' style="opacity:.5"' : '') + '><td>' + (u ? '<img src="' + esc(u) + '" alt="" style="width:46px;height:34px;object-fit:cover;border-radius:6px" onerror="this.replaceWith(Object.assign(document.createElement(\'b\'),{textContent:this.dataset.i}))" data-i="' + ini(m) + '">' : '<b>' + ini(m) + '</b>') + '</td><td>' + esc(m.l) + (m.perso ? ' <small>(ajoutée)</small>' : '') + (mas ? ' <small>(retirée)</small>' : '') + '</td><td>' + coefDe(m) + '</td>' +
      '<td><label class="btn gris s" style="cursor:pointer">Changer<input type="file" accept="image/*" hidden data-ph="' + esc(m.k) + '"></label></td><td>' + (mas ? '<button class="btn gris s" type="button" data-ra="' + esc(m.k) + '">Rétablir</button>' : '<button class="btn gris s" type="button" data-rm="' + esc(m.k) + '">Retirer</button>') + '</td></tr>'; }).join('') + '</tbody></table></div>'; };
  const dSalle = () => { const c = $('#st-sc').value, r = $('#st-sm'); if (!c) { r.innerHTML = ''; return; }
    const base = L.matieresBase(c).map(m => m.k), pc = E.par[c] || {}, act = new Set(base.filter(k => !(pc.moins || []).includes(k)).concat(pc.plus || []));
    r.innerHTML = '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:6px;margin:10px 0">' + tous().filter(m => !E.moins.includes(m.k)).map(m => '<label class="case"><input type="checkbox" data-sm="' + esc(m.k) + '"' + (act.has(m.k) ? ' checked' : '') + '> ' + esc(m.l) + '</label>').join('') + '</div><p><button class="btn dark" id="st-svs" type="button">Enregistrer les matières de ' + esc(c) + '</button></p>'; };
  const tout = () => { dClasses(); dMat(); dSalle(); }; tout();

  $('#st-addc').onclick = async () => { const c = $('#st-nc').value.trim().replace(/\s+/g, ' ');
    if (!/^([3-6]e|Seconde|Première|Terminale)\b/i.test(c)) return alert('Le nom doit commencer par 6e, 5e, 4e, 3e, Seconde, Première ou Terminale.');
    if (E.classes.some(x => nrm(x) === nrm(c))) return alert('Cette salle existe déjà.');
    E.classes.push(c); if (await sauver('salle ajoutée : ' + c)) { $('#st-nc').value = ''; tout(); } else E.classes.pop(); };
  $('#st-cl').onclick = async e => { const b = e.target.closest('[data-rc]'); if (!b) return; const i = +b.dataset.rc, c = E.classes[i];
    if (E.classes.length < 2) return alert('Gardez au moins une salle.'); if (!confirm('Retirer la salle « ' + c + ' » des listes ? Les élèves enregistrés gardent leur fiche.')) return;
    E.classes.splice(i, 1); if (await sauver('salle retirée : ' + c)) tout(); else E.classes.splice(i, 0, c); };
  $('#st-addm').onclick = async () => { const nom = $('#st-nm').value.trim().replace(/\s+/g, ' '), co = parseFloat($('#st-co').value), b = $('#st-addm'); if (!nom) return alert('Écrivez le nom de la matière.'); if (isNaN(co) || co < 0 || co > 20) return alert('Coefficient entre 0 et 20.');
    const n1 = nrm(nom); let ex = tous().find(m => nrm(m.l) === n1);
    if (!ex) { const pr = tous().find(m => { const n2 = nrm(m.l); return n1.length >= 4 && n2.length >= 4 && n1.slice(0, 4) === n2.slice(0, 4); }); if (pr && confirm('« ' + nom + ' » est-elle la même matière que « ' + pr.l + ' » ? OK = oui (sa photo du site est réutilisée), Annuler = non, créer une nouvelle matière.')) ex = pr; }
    b.disabled = true;
    try { const u = await photo($('#st-ph').files[0]);
      if (ex) { E.moins = E.moins.filter(k => k !== ex.k); if (u) E.img[ex.k] = u; alert('« ' + ex.l + ' » existe déjà : elle est réutilisée avec sa photo. Cochez-la pour les salles voulues plus bas.'); }
      else { if (E.plus.length >= 40) throw new Error('Trop de matières ajoutées.'); E.plus.push({ k: 'x-' + slug(nom), l: nom.slice(0, 40), n: [nom.slice(0, 40)], coef: co, img: u || '' }); }
      if (await sauver('matière : ' + nom)) { $('#st-nm').value = ''; $('#st-ph').value = ''; tout(); } }
    catch(err){ alert('Échec : ' + (err.message || err)); } b.disabled = false; };
  $('#st-mt').onclick = async e => { const rm = e.target.closest('[data-rm]'), ra = e.target.closest('[data-ra]');
    if (rm) { const k = rm.dataset.rm, p = E.plus.findIndex(x => x.k === k), m = tous().find(x => x.k === k);
      if (!confirm('Retirer « ' + m.l + ' » ? Elle disparaît des salles ; vous pourrez la rétablir.')) return;
      if (p >= 0) { const sv = E.plus.splice(p, 1)[0]; Object.values(E.par).forEach(o => { o.plus = (o.plus || []).filter(x => x !== k); }); if (await sauver('matière retirée')) tout(); else E.plus.splice(p, 0, sv); }
      else { E.moins.push(k); if (await sauver('matière retirée')) tout(); else E.moins.pop(); } }
    if (ra) { const k = ra.dataset.ra; E.moins = E.moins.filter(x => x !== k); if (await sauver('matière rétablie')) tout(); } };
  $('#st-mt').onchange = async e => { const k = e.target.dataset && e.target.dataset.ph; if (!k || !e.target.files[0]) return;
    try { const u = await photo(e.target.files[0]), p = E.plus.find(x => x.k === k); if (p) p.img = u; else E.img[k] = u; if (await sauver('photo : ' + k)) dMat(); } catch(err){ alert('Photo non envoyée : ' + (err.message || err)); } };
  $('#st-sc').onchange = dSalle;
  $('#st-sm').onclick = async e => { if (e.target.id !== 'st-svs') return; const c = $('#st-sc').value, base = new Set(L.matieresBase(c).map(m => m.k)), plus = [], moins = [];
    el.querySelectorAll('[data-sm]').forEach(i => { const k = i.dataset.sm; if (i.checked && !base.has(k)) plus.push(k); if (!i.checked && base.has(k)) moins.push(k); });
    const avant = E.par[c]; if (plus.length || moins.length) E.par[c] = { plus, moins }; else delete E.par[c];
    if (await sauver('matières de ' + c)) alert('Matières de ' + c + ' enregistrées.'); else { if (avant) E.par[c] = avant; else delete E.par[c]; } };
});

})();
