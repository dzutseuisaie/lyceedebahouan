/* Lycée de Bahouan - brochure d'admission (PDF).
   1) Si l'administration a publié une brochure (Firestore informations_site/brochure : { url }) ou si SITE.brochureUrl est renseigné, ce fichier est téléchargé.
   2) Sinon, la brochure est composée sur le moment à partir du contenu de la page Admissions (étapes, pièces, dates, questions, horaires, contact) :
      elle est donc toujours à jour avec ce que l'administration a modifié. */
(function(){
const bt = document.getElementById('ad-brochure'); if (!bt) return;
const S = window.SITE || {}, JSPDF = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
const charger = () => new Promise((ok, ko) => { if (window.jspdf) return ok(); const s = document.createElement('script'); s.src = JSPDF; s.onload = ok; s.onerror = ko; document.head.appendChild(s); });
const txt = el => (el ? el.textContent : '').replace(/\s+/g, ' ').trim();
const tous = (sel) => [...document.querySelectorAll(sel)];
async function urlPubliee(){
  if (S.brochureUrl) return S.brochureUrl;
  try { if (window.DB) { const d = await DB.collection('informations_site').doc('brochure').get(); if (d.exists && d.data().url) return d.data().url; } } catch(e){}
  return '';
}
function telecharger(url){ const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.download = 'brochure-lycee-de-bahouan.pdf'; document.body.appendChild(a); a.click(); a.remove(); }
async function composer(){
  await charger();
  const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' }), W = 210, L = 18, R = W - 18, BAS = 280; let y = 0;
  const entete = () => { doc.setFillColor(10, 42, 92); doc.rect(0, 0, W, 26, 'F'); doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.text('Lycée de Bahouan', L, 12); doc.setFont('helvetica', 'normal'); doc.setFontSize(10); const an = txt(document.querySelector('[data-annee]')); doc.text('Brochure d\'admission' + (an ? ' - Rentrée ' + an : ''), L, 20); doc.setTextColor(20); y = 40; };
  const place = h => { if (y + h > BAS) { doc.addPage(); entete(); } };
  const titre = t => { place(16); doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(10, 42, 92); doc.text(t, L, y); doc.setDrawColor(201, 162, 39); doc.line(L, y + 2, L + 30, y + 2); y += 9; doc.setTextColor(20); };
  const para = (t, puce) => { if (!t) return; doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5); const lg = doc.splitTextToSize((puce ? '- ' : '') + t, R - L - (puce ? 4 : 0)); place(lg.length * 5 + 2); doc.text(lg, L + (puce ? 4 : 0), y); y += lg.length * 5 + 2; };
  entete();
  para(txt(document.querySelector('.ad-hero .lead, .lead')));
  y += 4; titre('Étapes d\'inscription');
  tous('.ad-etapes li').forEach((li, i) => para((i + 1) + '. ' + txt(li.querySelector('b')).replace(/^\d+/, '') + ' : ' + txt(li.querySelector('span')), true));
  y += 4; titre('Pièces à fournir');
  const pieces = tous('.ad-pieces li').map(txt); const comment = tous('.etapes li').map(li => { const b = txt(li.querySelector('b')); return b + ' : ' + txt(li).slice(b.length).trim(); });
  (pieces.length ? pieces : []).forEach(p => para(p, true)); comment.forEach(p => para(p, true));
  const dates = tous('.ad-dates p').map(txt); if (dates.length) { y += 4; titre('Dates importantes'); dates.forEach(p => para(p, true)); }
  const faq = tous('.ad-faq details'); if (faq.length) { y += 4; titre('Questions fréquentes'); faq.forEach(d => { doc.setFont('helvetica', 'bold'); para(txt(d.querySelector('summary'))); para(txt(d.querySelector('p'))); }); }
  const frais = tous('#frais p').map(txt); if (frais.length) { y += 4; titre('Frais de scolarité'); frais.forEach(p => para(p)); }
  y += 4; titre('Contact et horaires');
  para('Téléphone : ' + (S.telephoneAffiche || S.telephone || '')); if (S.email) para('E-mail : ' + S.email); if (S.adresse) para('Adresse : ' + S.adresse);
  const hor = tous('.ad-plus .ad-carte p').map(txt).filter(t => /h\d|lundi/i.test(t)); hor.slice(0, 1).forEach(p => para('Horaires du secrétariat : ' + p));
  doc.setFontSize(9); doc.setTextColor(110); const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i); doc.text('Lycée de Bahouan - Page ' + i + ' / ' + n, L, 289); }
  doc.save('brochure-lycee-de-bahouan.pdf');
}
bt.addEventListener('click', async e => {
  e.preventDefault(); const t0 = bt.innerHTML; bt.setAttribute('aria-busy', 'true');
  try { const u = await urlPubliee(); if (u) telecharger(u); else await composer(); }
  catch(err){ alert('La brochure n\'a pas pu être préparée (connexion ?). Réessayez, ou demandez-la au secrétariat : ' + (S.telephoneAffiche || '')); }
  bt.removeAttribute('aria-busy'); bt.innerHTML = t0;
});
})();
