/* Lycée de Bahouan - formulaire d'inscription sportive : les champs saisis sur le site remplissent un PDF téléchargeable (rien n'est envoyé nulle part). */
(function(){
const S = window.SITE || {}, esc = window.esc || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
const JSPDF = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
const sock = document.querySelector('.sp-ins'); if (!sock) return;
const classes = (S.classes || []);
const annee = (() => { const d = new Date(), y = d.getFullYear(), m = d.getMonth(); return m >= 8 ? y + '-' + (y + 1) : (y - 1) + '-' + y; })();
const sports = [...document.querySelectorAll('.sp-sport .sp-badge')].map(b => (b.textContent || '').trim()).filter(Boolean);
const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'btn gris sp-pdfb'; bt.textContent = 'Télécharger le formulaire (PDF)';
sock.appendChild(bt);
const dlg = document.createElement('dialog'); dlg.className = 'sp-dlg';
dlg.innerHTML = '<form method="dialog" id="sp-pf" class="form"><h3>Formulaire d\'inscription sportive ' + annee + '</h3><p class="gris">Remplissez les champs : ils seront inscrits dans le PDF à imprimer, signer et remettre au professeur d\'EPS. Rien n\'est envoyé en ligne.</p>' +
 '<label>Nom<input name="nom" required maxlength="60"></label><label>Prénom(s)<input name="prenom" maxlength="60"></label>' +
 '<label>Date de naissance<input name="naiss" type="date"></label><label>Sexe<select name="sexe"><option></option><option>Garçon</option><option>Fille</option></select></label>' +
 '<label>Classe<select name="classe"><option></option>' + classes.map(c => '<option>' + esc(c) + '</option>').join('') + '</select></label>' +
 '<label>Discipline souhaitée<input name="sport" list="sp-dl" maxlength="60" required></label><datalist id="sp-dl">' + [...new Set(sports)].map(x => '<option value="' + esc(x) + '">').join('') + '</datalist>' +
 '<label>Nom du parent / tuteur<input name="parent" maxlength="80" required></label><label>Téléphone du parent<input name="tel" type="tel" maxlength="30" required></label>' +
 '<label>Problème de santé ou allergie à signaler (facultatif)<textarea name="sante" rows="2" maxlength="200"></textarea></label>' +
 '<div class="sp-dlg-b"><button class="btn dark" type="submit" value="ok">Générer le PDF</button> <button class="btn gris" type="button" id="sp-ann">Annuler</button></div><div class="msg" role="status"></div></form>';
document.body.appendChild(dlg);
bt.onclick = () => { if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', ''); };
dlg.querySelector('#sp-ann').onclick = () => dlg.close();
const charger = () => new Promise((ok, ko) => { if (window.jspdf) return ok(); const s = document.createElement('script'); s.src = JSPDF; s.onload = ok; s.onerror = ko; document.head.appendChild(s); });
const dateFr = v => { if (!v) return ''; const [a, m, j] = v.split('-'); return j + '/' + m + '/' + a; };
dlg.querySelector('form').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, m = f.querySelector('.msg'); m.className = 'msg'; m.textContent = 'Préparation du PDF…';
  const v = n => (f[n].value || '').trim();
  try { await charger(); } catch(err){ m.className = 'msg err'; m.textContent = 'Le générateur de PDF n\'a pas pu se charger (connexion ?). Réessayez.'; return; }
  const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' }), W = 210, L = 18;
  doc.setFillColor(10, 42, 92); doc.rect(0, 0, W, 30, 'F'); doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.text('Lycée de Bahouan', L, 14);
  doc.setFontSize(11); doc.setFont('helvetica', 'normal'); doc.text('Formulaire d\'inscription sportive - Année scolaire ' + annee, L, 22);
  doc.setTextColor(20); let y = 46;
  const ligne = (lib, val) => { doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text(lib, L, y); doc.setFont('helvetica', 'normal'); doc.text(String(val || '').slice(0, 70) || '', L + 62, y); doc.setDrawColor(180); doc.line(L + 60, y + 1.5, W - L, y + 1.5); y += 12; };
  doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(10, 42, 92); doc.text('Élève', L, y); y += 10; doc.setTextColor(20);
  ligne('Nom', v('nom').toUpperCase()); ligne('Prénom(s)', v('prenom')); ligne('Date de naissance', dateFr(v('naiss'))); ligne('Sexe', v('sexe')); ligne('Classe', v('classe'));
  y += 4; doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(10, 42, 92); doc.text('Inscription', L, y); y += 10; doc.setTextColor(20);
  ligne('Discipline souhaitée', v('sport'));
  y += 4; doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(10, 42, 92); doc.text('Parent / tuteur', L, y); y += 10; doc.setTextColor(20);
  ligne('Nom', v('parent')); ligne('Téléphone', v('tel'));
  y += 4; doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(10, 42, 92); doc.text('Santé', L, y); y += 8; doc.setTextColor(20); doc.setFont('helvetica', 'normal'); doc.setFontSize(11);
  doc.text(doc.splitTextToSize(v('sante') || 'Rien à signaler.', W - 2 * L), L, y); y += 8 + 6 * Math.max(0, doc.splitTextToSize(v('sante') || 'x', W - 2 * L).length - 1) + 6;
  doc.setFontSize(10); doc.text(doc.splitTextToSize('Je soussigné(e), parent / tuteur de l\'élève ci-dessus, l\'autorise à pratiquer la discipline indiquée au sein du lycée, et atteste qu\'il / elle est apte à la pratique sportive.', W - 2 * L), L, y); y += 20;
  doc.setFontSize(11); doc.text('Fait à ______________________, le ____ / ____ / ________', L, y); y += 18;
  doc.text('Signature du parent / tuteur', L, y); doc.text('Visa du professeur d\'EPS', W / 2 + 10, y);
  doc.setFontSize(9); doc.setTextColor(110); doc.text('Document à remettre signé au professeur d\'EPS du Lycée de Bahouan.', L, 285);
  const nom = ('inscription-sport-' + (v('nom') || 'eleve')).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-');
  doc.save(nom + '.pdf'); m.className = 'msg ok'; m.textContent = 'PDF téléchargé.'; setTimeout(() => dlg.close(), 900);
});
})();
