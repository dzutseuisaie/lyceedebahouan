/* Lycée de Bahouan - Devoirs à rendre en version numérique.
   L'enseignant crée un devoir (classe, matière, date limite). Les élèves de la classe déposent leur fichier (PDF ou photo).
   Les fichiers sont gardés dans Firestore (découpés en morceaux) et SUPPRIMÉS TOTALEMENT quelques jours après la date limite.
   Le nom de l'élève reste coché (collection remises) même après la suppression du fichier.
   - devoirs/{id}                 : le devoir
   - remises/{devoir}_{code}      : « cet élève a rendu » (reste)       - remises/{…}/morceaux/{n} : le fichier (supprimé) */
(function(){
const S = window.SITE, esc = window.esc, $ = (s, r) => (r || document).querySelector(s);
const D = window.BHN_DEVOIRS = {};
const MORCEAU = 600000, MAX = 6 * 1024 * 1024, JOUR = 864e5;
const TS = ms => firebase.firestore.Timestamp.fromMillis(ms);
const quand = ms => ms ? new Date(ms).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
const taille = n => n > 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' Mo' : Math.max(1, Math.round(n / 1024)) + ' Ko';
const b64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
const deB64 = t => { const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
const safe = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.\- ]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'fichier';
const rid = (devoir, code) => devoir + '_' + code;

/* photo → JPEG réduit (un téléphone fait des photos de plusieurs Mo) */
const reduire = file => new Promise((res, rej) => { const img = new Image(), u = URL.createObjectURL(file);
  img.onload = () => { const k = Math.min(1, 1800 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(b => b ? res(b) : rej(new Error('Photo illisible')), 'image/jpeg', .8); };
  img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Photo illisible')); }; img.src = u; });

/* ---------- Dépôt par l'élève ---------- */
D.deposer = async (ctx, devoir, file, progres) => {
  let blob = file, nom = file.name || 'devoir', type = file.type || '';
  if (/^image\//.test(type)) { blob = await reduire(file); type = 'image/jpeg'; nom = nom.replace(/\.[^.]+$/, '') + '.jpg'; }
  else if (type !== 'application/pdf' && !/\.pdf$/i.test(nom)) throw new Error('Déposez un fichier PDF ou une photo.');
  else type = 'application/pdf';
  if (blob.size > MAX) throw new Error('Fichier trop lourd (' + taille(blob.size) + '). Maximum : 6 Mo. Réduisez-le puis recommencez.');
  const buf = await blob.arrayBuffer(), n = Math.ceil(buf.byteLength / MORCEAU), id = rid(devoir.id, ctx.code), ref = DB.collection('remises').doc(id), purge = TS(devoir.purgeAt || (Date.now() + 5 * JOUR));
  const base = { devoir: devoir.id, code: ctx.code, eleveId: ctx.uid, nom: String(ctx.nom || '').slice(0, 80), classe: devoir.classe, fichier: safe(nom.replace(/\.[^.]+$/, '')) + (type === 'application/pdf' ? '.pdf' : '.jpg'), type, taille: buf.byteLength, morceaux: n };
  await ref.set(Object.assign({}, base, { complet: false, date: Date.now() }));
  let fait = 0;
  for (let i = 0; i < n; i += 3) {
    await Promise.all([0, 1, 2].filter(j => i + j < n).map(j => ref.collection('morceaux').doc(String(i + j)).set({ i: i + j, d: b64(buf.slice((i + j) * MORCEAU, (i + j + 1) * MORCEAU)), purgeAt: purge }).then(() => { fait++; if (progres) progres(fait / n); })));
  }
  await ref.set(Object.assign({}, base, { complet: true, date: Date.now() }));
  /* ancien fichier plus long que le nouveau : on retire les morceaux en trop */
  try { const vieux = await ref.collection('morceaux').get(); vieux.forEach(d => { if (+d.id >= n) d.ref.delete(); }); } catch(e){}
  return Object.assign({ complet: true, date: Date.now() }, base);
};

/* ---------- Téléchargement (enseignant) ---------- */
D.lireFichier = async r => { const s = await DB.collection('remises').doc(rid(r.devoir, r.code)).collection('morceaux').get(), m = []; s.forEach(d => m.push(d.data()));
  m.sort((a, b) => a.i - b.i); if (!m.length || m.length !== r.morceaux) throw new Error('Fichier incomplet ou déjà supprimé.'); return new Blob(m.map(x => deB64(x.d)), { type: r.type || 'application/pdf' }); };
const telecharger = (blob, nom) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nom; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4e4); };

/* ZIP sans compression (les PDF et JPEG sont déjà compressés) */
const crcT = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = crcT[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
D.zip = async fichiers => {   /* [{ nom, octets: Uint8Array }] */
  const enc = new TextEncoder(), parts = [], centr = []; let pos = 0; const d = new Date(), dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF, dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
  for (const f of fichiers) { const nm = enc.encode(f.nom), c = crc(f.octets), h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, dt, true); h.setUint16(12, dd, true); h.setUint32(14, c, true); h.setUint32(18, f.octets.length, true); h.setUint32(22, f.octets.length, true); h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
    parts.push(h.buffer, nm, f.octets);
    const e = new DataView(new ArrayBuffer(46)); e.setUint32(0, 0x02014b50, true); e.setUint16(4, 20, true); e.setUint16(6, 20, true); e.setUint16(8, 0x0800, true); e.setUint16(10, 0, true); e.setUint16(12, dt, true); e.setUint16(14, dd, true); e.setUint32(16, c, true); e.setUint32(20, f.octets.length, true); e.setUint32(24, f.octets.length, true); e.setUint16(28, nm.length, true); e.setUint32(42, pos, true);
    centr.push(e.buffer, nm); pos += 30 + nm.length + f.octets.length; }
  const taille0 = centr.reduce((n, p) => n + (p.byteLength || p.length), 0), fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, fichiers.length, true); fin.setUint16(10, fichiers.length, true); fin.setUint32(12, taille0, true); fin.setUint32(16, pos, true);
  return new Blob(parts.concat(centr, [fin.buffer]), { type: 'application/zip' }); };

/* ---------- Suppression totale des fichiers expirés ---------- */
D.purger = async dv => {
  const rs = await DB.collection('remises').where('devoir', '==', dv.id).get(); let n = 0;
  for (const d of rs.docs || (() => { const a = []; rs.forEach(x => a.push(x)); return a; })()) {
    const ms = await d.ref.collection('morceaux').get(); const l = []; ms.forEach(x => l.push(x.ref));
    for (let i = 0; i < l.length; i += 400) { const b = DB.batch(); l.slice(i, i + 400).forEach(r => b.delete(r)); await b.commit(); }
    if (l.length || !d.data().fichierSupprime) { await d.ref.update({ fichierSupprime: true, morceaux: 0 }); n++; }
  }
  await DB.collection('devoirs').doc(dv.id).update({ purge: true }); return n;
};
D.purgeAuto = async () => {   /* à l'ouverture de l'administration : efface ce qui a dépassé le délai */
  try { const ens = Session.role === 'enseignant', s = await DB.collection('devoirs').get(), l = [];
    s.forEach(d => { const x = Object.assign({ id: d.id }, d.data()); if (x.purge || !x.purgeAt || x.purgeAt > Date.now()) return; if (ens && !(Session.ens && (Session.ens.classes || []).includes(x.classe) && (Session.ens.matiereIds || []).includes(x.matiere))) return; l.push(x); });
    for (const x of l) await D.purger(x); return l.length; } catch(e){ console.warn('Nettoyage des devoirs', e); return 0; }
};

/* ---------- Vue élève ---------- */
D.vueEleve = async (el, ctx) => {
  el.innerHTML = '<h1>Devoirs à rendre</h1><p class="sous">Quand votre enseignant demande un devoir en version numérique, déposez-le ici avant la date limite : PDF ou photo, 6 Mo maximum. Votre nom est coché dès que le dépôt est terminé. Les fichiers sont effacés du site quelques jours après la date limite : gardez votre copie.</p><div id="dv-l"><p class="sous">Chargement…</p></div>';
  if (!ctx.classe) { $('#dv-l').innerHTML = '<div class="vide-app">Renseignez votre classe dans « Mon profil » pour voir vos devoirs.</div>'; return; }
  let liste = [], rem = {};
  try { const s = await DB.collection('devoirs').where('classe', '==', ctx.classe).get(); s.forEach(d => liste.push(Object.assign({ id: d.id }, d.data())));
    liste.sort((a, b) => (b.limite || 0) - (a.limite || 0)); liste = liste.slice(0, 30);
    await Promise.all(liste.map(async d => { try { const r = await DB.collection('remises').doc(rid(d.id, ctx.code)).get(); if (r.exists && r.data().complet) rem[d.id] = r.data(); } catch(e){} }));
  } catch(e){ $('#dv-l').innerHTML = '<div class="vide-app">Impossible de charger les devoirs. Vérifiez votre connexion.</div>'; return; }
  const dessiner = () => { const l = $('#dv-l'); if (!liste.length) { l.innerHTML = '<div class="vide-app">Aucun devoir à rendre pour le moment.</div>'; return; }
    l.innerHTML = liste.map((d, i) => { const r = rem[d.id], clos = d.limite && Date.now() > d.limite;
      return '<article class="carte-app dv-c" data-i="' + i + '"><div class="dv-t"><span class="dv-mat">' + esc(d.matiereNom || '') + '</span><h3>' + esc(d.titre) + '</h3>' + (d.consigne ? '<p>' + esc(d.consigne).replace(/\n/g, '<br>') + '</p>' : '') +
        '<small>' + (d.limite ? 'À rendre avant le <b>' + esc(quand(d.limite)) + '</b>' : 'Sans date limite') + (d.ens ? ' · ' + esc(d.ens) : '') + '</small></div>' +
        (r ? '<div class="dv-ok"><span class="dv-coche" aria-hidden="true">✓</span><div><b>Devoir remis</b><small>' + esc(quand(r.date)) + ' · ' + esc(r.fichier || '') + ' (' + esc(taille(r.taille || 0)) + ')</small></div></div>' : '') +
        (clos && !r ? '<div class="dv-clos">Délai dépassé : le dépôt est fermé.</div>' : '') +
        (!clos && !ctx.apercu ? '<div class="dv-zone" tabindex="0" role="button" data-z="' + i + '"><input type="file" accept="application/pdf,image/*" hidden data-f="' + i + '"><b>' + (r ? 'Remplacer mon fichier' : 'Déposer mon devoir') + '</b><span>Touchez pour choisir un PDF ou une photo, ou glissez-le ici</span><div class="dv-pr" hidden><i></i></div><small class="dv-m" role="status"></small></div>' : '') + '</article>'; }).join(''); };
  dessiner();
  const el2 = $('#dv-l'), envoyer = async (i, f) => { const z = el2.querySelector('[data-z="' + i + '"]'), pr = z.querySelector('.dv-pr'), m = z.querySelector('.dv-m'); if (!f) return;
    pr.hidden = false; m.textContent = 'Envoi de ' + f.name + '…'; z.classList.add('occupe');
    try { const r = await D.deposer(ctx, liste[i], f, p => { pr.firstElementChild.style.width = Math.round(p * 100) + '%'; }); rem[liste[i].id] = r; dessiner(); const m2 = el2.querySelector('[data-z="' + i + '"] .dv-m'); if (m2) m2.textContent = 'Devoir déposé. Votre nom est coché.'; }
    catch(err){ pr.hidden = true; z.classList.remove('occupe'); m.textContent = (err && err.code === 'permission-denied') ? 'Dépôt refusé (délai dépassé ou règles Firestore non publiées).' : (err.message || 'Échec du dépôt.'); } };
  el2.addEventListener('click', e => { const z = e.target.closest('[data-z]'); if (z && !e.target.matches('input') && !z.classList.contains('occupe')) z.querySelector('input').click(); });
  el2.addEventListener('keydown', e => { const z = e.target.closest && e.target.closest('[data-z]'); if (z && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); z.querySelector('input').click(); } });
  el2.addEventListener('change', e => { if (e.target.matches('[data-f]')) { const f = e.target.files[0]; e.target.value = ''; envoyer(+e.target.dataset.f, f); } });
  el2.addEventListener('dragover', e => { const z = e.target.closest('[data-z]'); if (z) { e.preventDefault(); z.classList.add('sur'); } });
  el2.addEventListener('dragleave', e => { const z = e.target.closest('[data-z]'); if (z) z.classList.remove('sur'); });
  el2.addEventListener('drop', e => { const z = e.target.closest('[data-z]'); if (!z) return; e.preventDefault(); z.classList.remove('sur'); if (e.dataTransfer.files[0]) envoyer(+z.dataset.z, e.dataTransfer.files[0]); });
};

/* ---------- Côté enseignant et administration ---------- */
const A = window.ADM; if (!A) return;
A.def('devoirs', 'Devoirs à rendre', async el => {
  const ens = A.estEns(), classes = A.classesPerm();
  el.innerHTML = '<h1>Devoirs à rendre</h1><p class="sous">Créez un devoir numérique : les élèves de la salle le déposent depuis leur espace. Vous téléchargez les fichiers (un par un ou tous ensemble). Les fichiers sont supprimés du site après le délai choisi ; la liste des élèves qui ont rendu reste cochée.</p>' +
    '<form class="form carte-app" id="dv-f" style="max-width:none"><h3>Nouveau devoir</h3><div class="form" style="grid-template-columns:repeat(auto-fit,minmax(190px,1fr));max-width:none"><label>Salle de classe<select name="classe" id="dv-c" required>' + L.options(classes, '', 'Choisir…') + '</select></label><label>Matière<select name="matiere" id="dv-m" required><option value="">Choisir…</option></select></label>' +
    '<label>Date limite de dépôt<input type="datetime-local" name="limite" required></label><label>Fichiers conservés après la date limite<select name="conservation"><option value="2">2 jours</option><option value="3" selected>3 jours</option><option value="5">5 jours</option></select></label></div>' +
    '<label>Titre du devoir<input name="titre" required maxlength="100" placeholder="Exemple : Devoir n°2 : Suites numériques"></label><label>Consigne (facultative)<textarea name="consigne" rows="2" maxlength="400"></textarea></label><button class="btn dark" type="submit">Publier le devoir</button><div class="msg" role="status"></div></form>' +
    '<div class="carte-app"><h3>Devoirs publiés</h3><div id="dv-lst"><p class="sous">Chargement…</p></div></div><div id="dv-det"></div>';
  $('#dv-c').onchange = () => { const c = $('#dv-c').value, ok = c ? A.matPerm().filter(m => L.matieresDe(c).includes(m)) : []; $('#dv-m').innerHTML = '<option value="">Choisir…</option>' + ok.map(m => '<option value="' + esc(m.k) + '">' + esc(m.l) + '</option>').join(''); if (ok.length === 1) $('#dv-m').value = ok[0].k; };
  let tous = [];
  const lister = async () => { try { const s = await DB.collection('devoirs').get(); tous = []; s.forEach(d => { const x = Object.assign({ id: d.id }, d.data()); if (!ens || ((Session.ens.classes || []).includes(x.classe) && (Session.ens.matiereIds || []).includes(x.matiere))) tous.push(x); });
      tous.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)); tous = tous.slice(0, 40);
      $('#dv-lst').innerHTML = tous.length ? tous.map((d, i) => '<div class="dv-ligne"><div><b>' + esc(d.titre) + '</b><small>' + esc(d.classe) + ' · ' + esc(d.matiereNom || '') + ' · limite ' + esc(quand(d.limite)) + (d.purge ? ' · fichiers supprimés' : ' · fichiers conservés jusqu\'au ' + esc(quand(d.purgeAt))) + '</small></div><span><button class="btn dark s" type="button" data-o="' + i + '">Ouvrir</button> <button class="btn gris s" type="button" data-x="' + i + '">Supprimer</button></span></div>').join('') : '<div class="vide-app">Aucun devoir publié.</div>'; }
    catch(e){ $('#dv-lst').innerHTML = '<div class="vide-app">Chargement impossible.</div>'; } };
  await D.purgeAuto(); lister();
  $('#dv-f').onsubmit = async e => { e.preventDefault(); const f = e.target, m = f.querySelector('.msg'), b = f.querySelector('button[type=submit]'), c = f.classe.value, k = f.matiere.value, mat = S.matieres.find(x => x.k === k); b.disabled = true;
    try { const lim = new Date(f.limite.value).getTime(); if (!lim || lim < Date.now()) throw new Error('Choisissez une date limite à venir.');
      const niv = L.niveau(c), cons = +f.conservation.value, o = { classe: c, matiere: k + niv, k, niveau: niv, matiereNom: mat.l, titre: f.titre.value.trim().slice(0, 100), consigne: (f.consigne.value || '').trim().slice(0, 400), limite: lim, conservation: cons, purgeAt: lim + cons * JOUR, ens: ens ? ((Session.ens && Session.ens.nom) || '') : 'Administration', createdAt: Date.now(), annee: L.anneeCourante() };
      await DB.collection('devoirs').add(o); try { A.log('Devoir publié', c + ' · ' + mat.l + ' · ' + o.titre); } catch(x){}
      if (window.Notif) { try { Notif.envoyer({ public: 'classe:' + c }, 'Nouveau devoir à rendre', mat.l + ' : ' + o.titre + ' (avant le ' + quand(lim) + ')', 'espace-eleve.html#devoirs'); } catch(x){} }
      f.reset(); $('#dv-m').innerHTML = '<option value="">Choisir…</option>'; L.say(m, true, 'Devoir publié : les élèves de ' + c + ' sont prévenus.'); lister(); }
    catch(err){ L.say(m, false, 'Échec : ' + (err.code ? '[' + err.code + '] ' : '') + (err.message || err)); } b.disabled = false; };
  el.addEventListener('click', async e => {
    const x = e.target.closest('[data-x]'); if (x) { const d = tous[+x.dataset.x]; if (!confirm('Supprimer le devoir « ' + d.titre + ' » et tous les fichiers rendus ?')) return;
      try { await D.purger(d); await DB.collection('devoirs').doc(d.id).delete(); const rs = await DB.collection('remises').where('devoir', '==', d.id).get(); const b = DB.batch(); rs.forEach(r => b.delete(r.ref)); await b.commit(); try { A.log('Devoir supprimé', d.titre); } catch(y){} $('#dv-det').innerHTML = ''; lister(); } catch(err){ alert('Suppression impossible : ' + (err.code || err.message)); } return; }
    const o = e.target.closest('[data-o]'); if (!o) return; const d = tous[+o.dataset.o], det = $('#dv-det'); det.innerHTML = '<p class="sous">Chargement…</p>'; det.scrollIntoView({ behavior: 'smooth' });
    try { const [eleves, rs] = await Promise.all([L.eleves(d.classe, d.annee || L.anneeCourante()), DB.collection('remises').where('devoir', '==', d.id).get()]), rem = {}; rs.forEach(r => { const v = r.data(); if (v.complet) rem[v.code] = v; });
      const l = eleves.filter(v => (v.statut || 'valide') === 'valide'), rendus = l.filter(v => rem[v.code]).length, dispo = !d.purge;
      det.innerHTML = '<div class="carte-app"><h3>' + esc(d.titre) + ' · ' + esc(d.classe) + '</h3><p><b>' + rendus + '</b> élève(s) sur ' + l.length + ' ont rendu' + (dispo ? ' · fichiers disponibles jusqu\'au ' + esc(quand(d.purgeAt)) : ' · <b>fichiers supprimés du site</b> (les noms restent cochés)') + '</p>' +
        (dispo && rendus ? '<p><button class="btn dark s" id="dv-zip" type="button">⬇ Tout télécharger (ZIP)</button> <small id="dv-zm"></small></p>' : '') +
        '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Élève</th><th>Rendu</th><th>Date</th><th>Fichier</th></tr></thead><tbody>' + l.map((v, i) => { const r = rem[v.code];
          return '<tr><td>' + esc(L.fullName(v)) + '</td><td>' + (r ? '<b style="color:#1f7a3d">✓ Oui</b>' : '<span style="color:#b3261e">✗ Non</span>') + '</td><td>' + (r ? esc(quand(r.date)) : '—') + '</td><td>' + (r ? (r.fichierSupprime || d.purge ? '<small>Supprimé du site</small>' : '<button class="btn gris s" type="button" data-t="' + esc(v.code) + '">Télécharger (' + esc(taille(r.taille || 0)) + ')</button>') : '') + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
      det.onclick = async ev => { const t = ev.target.closest('[data-t]'), z = ev.target.closest('#dv-zip');
        const nomDe = v => safe(L.fullName(v)) + ' - ' + safe(d.titre) + (rem[v.code].type === 'application/pdf' ? '.pdf' : '.jpg');
        if (t) { t.disabled = true; try { const v = l.find(x => x.code === t.dataset.t); telecharger(await D.lireFichier(rem[v.code]), nomDe(v)); } catch(err){ alert(err.message || 'Téléchargement impossible.'); } t.disabled = false; }
        if (z) { z.disabled = true; const zm = $('#dv-zm'); const fich = []; let k = 0;
          try { for (const v of l.filter(x => rem[x.code] && !rem[x.code].fichierSupprime)) { zm.textContent = 'Lecture ' + (++k) + '…'; const bl = await D.lireFichier(rem[v.code]); fich.push({ nom: nomDe(v), octets: new Uint8Array(await bl.arrayBuffer()) }); }
            if (!fich.length) throw new Error('Aucun fichier à télécharger.'); telecharger(await D.zip(fich), safe(d.classe + ' ' + d.titre) + '.zip'); zm.textContent = fich.length + ' fichier(s) téléchargé(s).'; try { A.log('Devoirs téléchargés', d.classe + ' · ' + d.titre); } catch(y){} }
          catch(err){ zm.textContent = err.message || 'Échec.'; } z.disabled = false; } };
    } catch(err){ det.innerHTML = '<div class="vide-app">Chargement impossible' + (err.code ? ' [' + err.code + ']' : '') + '.</div>'; }
  });
});
})();
