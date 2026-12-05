/* Lycée de Bahouan - cerveau de l'assistant : compréhension des phrases (fautes, synonymes, contexte), conversation courante,
   réponses du site + contenu modifiable par l'administration + données en direct (événements, annonces). */
(function(){
const S = window.SITE || {};
const sans = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ' ');
const VIDES = new Set('le la les un une des de du d l et ou a au aux en dans pour par sur est sont suis es etes je tu il elle nous vous on que qui quoi quel quelle quels quelles ce cet cette ces mon ma mes ton ta tes son sa ses y ne pas se si comment combien quand ou pourquoi peut peux puis pouvez voudrais veux vouloir voulez aimerais savoir svp stp merci bonjour salut bonsoir hello ai as avez avons ont fait faire etre avoir cest jai moi lui leur leurs ca marche fonctionne tres bien plus moins aussi alors donc car mais'.split(' '));
const stem = w => w.length > 4 ? w.replace(/(s|x)$/, '').replace(/(ation|ations)$/, 'at').replace(/(er|es|e)$/, '') : w.replace(/s$/, '');
const mots = s => sans(s).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 1 && !VIDES.has(w)).map(stem);
function dist(a, b){ if (a === b) return 0; if (Math.abs(a.length - b.length) > 2) return 9; const m = []; for (let i = 0; i <= a.length; i++) { m[i] = [i]; } for (let j = 1; j <= b.length; j++) m[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i-1][j] + 1, m[i][j-1] + 1, m[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1)); return m[a.length][b.length]; }
const proche = (w, x) => { if (w === x) return 1; if (w.length >= 4 && x.length >= 4 && (x.indexOf(w) === 0 || w.indexOf(x) === 0)) return .85; const t = Math.max(w.length, x.length); if (t >= 5) { const d = dist(w, x); if (d <= (t >= 9 ? 2 : 1)) return .7; } return 0; };

/* synonymes : un mot de la question ajoute ses équivalents (mots déjà racinisés) */
const SYN = {
  cre: ['concepteur', 'createur', 'developpeur'], cree: ['concepteur', 'createur', 'developpeur'], concu: ['concepteur', 'createur'], fabrique: ['concepteur'], cree: ['concepteur', 'createur', 'developpeur'], conc: ['concepteur', 'createur'], realis: ['concepteur', 'createur'], fabriqu: ['concepteur', 'createur'], auteur: ['concepteur', 'createur'], programm: ['developpeur'],
  proprietair: ['concepteur'], webmaster: ['concepteur', 'developpeur'],
  prof: ['enseignant'], professeur: ['enseignant'], maitr: ['enseignant'], instituteur: ['enseignant'],
  proviseur: ['direction', 'directeur'], directeur: ['direction', 'proviseur'], directric: ['direction', 'proviseur'], principal: ['direction', 'proviseur'],
  samedi: ['horaire', 'secretariat'], dimanche: ['horaire'], weekend: ['horaire'], 'week-end': ['horaire'], ouvr: ['horaire', 'ouvert'], ferm: ['horaire'], heur: ['horaire'], rentr: ['calendrier', 'rentree'],
  cout: ['frais', 'scolarite'], prix: ['frais', 'scolarite'], tarif: ['frais', 'scolarite'], pay: ['frais', 'paiement'], regl: ['frais', 'paiement'], scolarit: ['frais'], mensualit: ['frais'], bours: ['frais', 'aide'],
  moyen: ['notes', 'bulletin'], bulletin: ['notes', 'resultat'], not: ['notes'], resultat: ['resultats', 'examen'], bac: ['examen', 'resultat'], probatoire: ['examen'], bepc: ['examen'], concours: ['examen'], examen: ['examen'],
  inscr: ['inscription', 'admission'], entr: ['inscription', 'admission'], rejoindr: ['inscription', 'admission'], integr: ['inscription', 'admission'], candidat: ['inscription', 'admission'], transfer: ['transfert', 'admission'], changement: ['transfert'],
  tel: ['telephone', 'contact'], appel: ['telephone', 'contact'], mail: ['email', 'contact'], joindr: ['contact'], ecrir: ['contact'], adress: ['adresse', 'situe'], itineraire: ['adresse', 'situe'], plan: ['adresse'], localis: ['adresse', 'situe'], carte: ['adresse'],
  absent: ['absence'], retard: ['absence'], malad: ['absence'], exclu: ['discipline'], sanction: ['discipline'], punit: ['discipline'], reglement: ['discipline'],
  telecharg: ['application', 'installer'], install: ['application', 'installer'], app: ['application'], mobile: ['application'],
  oubli: ['mot', 'passe', 'oublie'], perdu: ['oublie'], bloqu: ['probleme', 'connexion'], connect: ['connexion'], login: ['connexion'], identifiant: ['connexion'],
  espagnol: ['langue', 'espagnol'], allemand: ['langue', 'allemand'], anglais: ['langue', 'anglais'], bilingu: ['langue'],
  foot: ['sport'], football: ['sport'], basket: ['sport'], hand: ['sport'], volley: ['sport'], eps: ['sport'],
  sci: ['club', 'scientifique'], robot: ['club', 'scientifique'], informatique: ['club', 'scientifique'], ordinateur: ['informatique'],
  don: ['soutien', 'don'], aid: ['soutien'], sponsor: ['soutien'], parrain: ['soutien'], mecen: ['soutien'],
  ancien: ['anciens', 'alumni'], alumni: ['anciens'], diplom: ['anciens'],
  histoire: ['lycee', 'historique'], cré: ['historique'], fond: ['historique'], 
};
const etendre = (qm, n) => { const out = qm.slice(); qm.forEach(w => (SYN[w] || []).forEach(x => { const sx = stem(x); if (out.indexOf(sx) < 0) out.push(sx); })); if (/\bou (est|se trouve|se situe|se localise|habite|etes vous)\b/.test(n)) ['adresse', 'situe'].forEach(x => out.indexOf(x) < 0 && out.push(x)); if (/qui a (fait|developpe|realise|cree|concu|programme|construit)/.test(n)) ['concepteur', 'createur'].forEach(x => out.indexOf(x) < 0 && out.push(x)); if (/combien/.test(n) && /(eleve|enseignant|prof|classe|etudiant)/.test(n)) ['effectif', 'nombre'].forEach(x => out.indexOf(x) < 0 && out.push(x)); return out; };

let base = null, indexe = null;
function indexer(){
  const L = (window.KB || []).concat(window.KB_EXTRA || []);
  indexe = L.map(e => ({ e, mots: (e.mots || []).map(m => stem(sans(m))), q: (e.q || []).map(mots), a: new Set(mots(e.a || '')) }));
}
function noter(qm, it){
  let s = 0; const vus = new Set();
  qm.forEach(w => { let best = 0;
    it.mots.forEach(x => { const p = proche(w, x); if (p * 3 > best) best = p * 3; });
    it.q.forEach(qq => qq.forEach(x => { const p = proche(w, x); if (p * 2 > best) best = p * 2; }));
    if (best < 2 && it.a.has(w)) best = .6;
    if (best) { s += best; vus.add(w); } });
  /* bonus : une des questions-types recouvre presque toute la question posée */
  let rec = 0; it.q.forEach(qq => { if (!qq.length) return; const c = qm.filter(w => qq.some(x => proche(w, x) >= .85)).length; rec = Math.max(rec, c / Math.max(qm.length, qq.length)); });
  s += rec * 4;
  return { s: s / Math.max(1, Math.sqrt(qm.length)), couvert: vus.size / Math.max(1, qm.length) };
}

/* ---------- conversation courante ---------- */
const hasard = a => a[Math.floor(Math.random() * a.length)];
const SALUT = /^(bonjour|bonsoir|salut|hello|hey|coucou|bjr|bsr|yo|allo|hi)\b/;
function bavardage(n){
  if (SALUT.test(n) && n.split(' ').length <= 4) { const h = new Date().getHours(); return hasard(['Bonjour et bienvenue au Lycée de Bahouan ! 😊 Que puis-je faire pour vous ?', (h >= 18 ? 'Bonsoir' : 'Bonjour') + ' ! Je suis l\'assistant du lycée. Posez-moi votre question, je vous guide.']); }
  if (/(comment (ca|tu) va|comment allez vous|ca va\b|la forme)/.test(n) && n.split(' ').length <= 6) return 'Très bien, merci ! 😊 Et vous ? Dites-moi ce que vous cherchez sur le lycée.';
  if (/^(merci|thanks|thank you|super|parfait|genial|top|ok merci|d accord|ok|okay|cool|nickel)/.test(n) && n.split(' ').length <= 6) return hasard(['Avec plaisir ! N\'hésitez pas si vous avez une autre question. 😊', 'Je vous en prie ! Autre chose que je puisse faire pour vous ?']);
  if (/^(au revoir|bye|a bientot|a plus|bonne journee|bonne soiree|salut a plus|ciao)/.test(n)) return 'Au revoir et à bientôt au Lycée de Bahouan ! 👋';
  if (/(qui es tu|tu es qui|tu t appelles|ton nom|vous etes qui|c est quoi ce chat|tu es un robot|tu es une ia|es tu humain|es tu un robot)/.test(n)) return 'Je suis l\'assistant du site du Lycée de Bahouan. Je ne suis pas une personne : je réponds à partir des informations du site (admissions, horaires, résultats, espaces en ligne…). Pour un cas particulier, le secrétariat vous répondra au ' + (S.telephoneAffiche || '') + '.';
  if (/(que sais tu|que peux tu|tu peux m aider|aide moi|aide\b|comment ca marche|a quoi tu sers|que fais tu)/.test(n) && !mots(n.replace(/(que sais tu|que peux tu|tu peux m aider|aide moi|aide|comment ca marche|a quoi tu sers|que fais tu|faire)/g, ' ')).length) return 'Je peux vous renseigner sur : l\'inscription et les documents, les horaires et l\'adresse, les classes et matières, les résultats et examens, l\'espace élève / parent / enseignant, le calendrier, les actualités, les clubs et le sport, et comment contacter le lycée. Essayez par exemple : « Quels documents pour l\'inscription ? » ou « Où se trouve le lycée ? ».';
  if (/^(oui|non|peut etre|pourquoi|et alors)\??$/.test(n)) return 'Pouvez-vous préciser votre question ? Je vous aiderai volontiers.';
  if (/(insulte|connard|idiot|nul|merde|con\b)/.test(n)) return 'Restons courtois, s\'il vous plaît. Je suis là pour vous renseigner sur le lycée. 🙂';
  return null;
}

/* ---------- données en direct ---------- */
const aujourdhui = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
async function direct(n){
  const DB = window.DB; if (!DB) return null;
  const date = s => { try { return new Date(s + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }); } catch(e){ return s; } };
  if (/(prochain|a venir|agenda|programme).*(evenement|evenement|activite|sortie|reunion|examen)|(evenement|activite)s? (a venir|prevu)|qu est ce qui est prevu|calendrier des evenements/.test(n)) {
    try { const s = await DB.collection('evenements').orderBy('date').get(); const l = []; s.forEach(d => { const x = d.data(); if ((x.fin || x.date) >= aujourdhui()) l.push(x); });
      if (!l.length) return { txt: 'Aucun événement à venir n\'est publié pour le moment.', liens: [['Calendrier', 'calendrier.html']] };
      return { txt: 'Prochains événements : ' + l.slice(0, 4).map(x => '« ' + x.titre + ' » le ' + date(x.date) + (x.lieu ? ' (' + x.lieu + ')' : '')).join(' ; ') + '.', liens: [['Voir le calendrier', 'calendrier.html']] }; } catch(e){ return null; } }
  if (/(derniere|derniers|nouvelle|recente|recent|dernier).*(annonce|information|communique|avis)|(annonce|avis|communique)s? (recent|du moment|en cours)|y a t il des annonces/.test(n)) {
    try { const s = await DB.collection('annonces').where('public', '==', true).limit(10).get(); const l = []; s.forEach(d => l.push(d.data())); l.sort((a, b) => (b.createdAt && b.createdAt.seconds || 0) - (a.createdAt && a.createdAt.seconds || 0));
      if (!l.length) return { txt: 'Aucune annonce publique pour le moment.', liens: [['Annonces', 'annonces.html']] };
      return { txt: 'Dernières annonces : ' + l.slice(0, 3).map(x => '« ' + String(x.texte || x.titre || '').slice(0, 140) + ' »').join(' ; '), liens: [['Toutes les annonces', 'annonces.html']] }; } catch(e){ return null; } }
  if (/(derniere|derniers|recente|recent|nouveaute).*(actualite|nouvelle|article)|(actualite)s? (recente|du lycee)|quoi de neuf/.test(n)) {
    try { const s = await DB.collection('actualites').limit(20).get(); const l = []; s.forEach(d => l.push(d.data())); l.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
      if (!l.length) return { txt: 'Aucune actualité publiée pour le moment.', liens: [['Actualités', 'actualites.html']] };
      return { txt: 'À la une : ' + l.slice(0, 3).map(x => '« ' + (x.titre || '') + ' »').join(' ; ') + '.', liens: [['Toutes les actualités', 'actualites.html']] }; } catch(e){ return null; } }
  return null;
}

/* ---------- API ---------- */
let dernier = null;
function charger(){
  if (base) return base;
  base = (async () => {
    try { if (window.DB) { const d = await Promise.race([DB.collection('contenu_site').doc('assistant').get(), new Promise((_, ko) => setTimeout(ko, 2500))]); if (d.exists && Array.isArray(d.data().items)) window.KB_EXTRA = d.data().items.map(x => ({ id: 'adm-' + Math.random().toString(36).slice(2), theme: 'Ajout', q: [x.q].concat(x.autres || []), mots: String(x.mots || '').split(/[ ,;]+/).filter(Boolean).concat(mots(x.q)), a: x.a, liens: x.lien ? [[x.lienTexte || 'En savoir plus', x.lien]] : [] })); } } catch(e){}
    indexer();
  })();
  return base;
}
const finir = (e, extra) => ({ txt: e.a, liens: e.liens || [], id: e.id, theme: e.theme });
async function repondre(q){
  await charger(); const n = sans(q).trim().replace(/\s+/g, ' ');
  const b = bavardage(n); if (b) return { txt: b, bavard: true };
  const dyn = await direct(n); if (dyn) return { txt: dyn.txt, liens: dyn.liens };
  let qm = mots(q);
  /* question courte de suite (« et les frais ? ») : on garde le thème de la réponse précédente */
  if (dernier && qm.length <= 2 && /^(et|alors|aussi|pour|mais|dans ce cas)\b/.test(n)) qm = qm.concat(dernier.slice(0, 3));
  if (!qm.length) return null;
  qm = etendre(qm, n);
  const rs = indexe.map(it => { const r = noter(qm, it); if (/^adm-/.test(it.e.id)) { r.s *= 1.3; r.s += .5; } return { it, r }; }).sort((a, b) => b.r.s - a.r.s);
  const top = rs[0];
  if (top && top.r.s >= 2.2 && top.r.couvert >= .34) {
    dernier = qm; const rep = finir(top.it.e);
    /* deux réponses très proches : on propose aussi la deuxième */
    const sec = rs[1]; if (sec && sec.r.s >= top.r.s * .9 && sec.it.e.id !== top.it.e.id && sec.r.s >= 2.6) rep.aussi = sec.it.e;
    return rep;
  }
  const sug = rs.filter(x => x.r.s >= 1).slice(0, 3).map(x => x.it.e);
  return { inconnu: true, suggestions: sug };
}
window.BHN_ASSIST = { repondre, charger, themes: () => { const s = {}; (window.KB || []).forEach(e => s[e.theme] = 1); return Object.keys(s); } };
})();
