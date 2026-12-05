/* Lycée de Bahouan - Cloud Functions : envoi des notifications sur les téléphones, même application fermée.
   Chaque nouveau document dans une des 4 collections de notifications déclenche un envoi (Firebase Cloud Messaging)
   aux appareils concernés, enregistrés dans la collection « appareils » (voir assets/notif.js).
   Nécessite l'offre Blaze de Firebase (le quota gratuit mensuel suffit largement pour un lycée).
   Déploiement : voir SECURITE.txt, section « Notifications téléphone fermé ». */
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { defineSecret } = require('firebase-functions/params');
const nodemailer = require('nodemailer');
const admin = require('firebase-admin');
admin.initializeApp();
const db = admin.firestore();
const REGION = { region: 'europe-west1' };

async function envoyer(tokens, d) {
  tokens = [...new Set(tokens)];
  for (let i = 0; i < tokens.length; i += 500) {
    const lot = tokens.slice(i, i + 500);
    const r = await admin.messaging().sendEachForMulticast({
      tokens: lot,
      notification: { title: String(d.titre || 'Lycée de Bahouan'), body: String(d.texte || '') },
      data: { lien: String(d.lien || 'index.html') },
      webpush: { fcmOptions: { link: String(d.lien || 'index.html') } }
    });
    /* jetons périmés : supprimés */
    const morts = [];
    r.responses.forEach((x, k) => { if (!x.success && x.error && /registration-token-not-registered|invalid-registration-token|invalid-argument/.test(x.error.code || '')) morts.push(lot[k]); });
    await Promise.all(morts.map(t => db.collection('appareils').doc(t).delete().catch(() => {})));
  }
}
const jetons = async q => (await q.get()).docs.map(d => d.id);

/* une personne (validation de compte…) */
exports.notifPersonnelle = onDocumentCreated({ document: 'utilisateurs/{uid}/notifs/{id}', ...REGION }, async e => {
  await envoyer(await jetons(db.collection('appareils').where('uid', '==', e.params.uid)), e.data.data());
});
/* un élève et ses parents (code de suivi) */
exports.notifFamille = onDocumentCreated({ document: 'familles/{code}/notifs/{id}', ...REGION }, async e => {
  await envoyer(await jetons(db.collection('appareils').where('codes', 'array-contains', e.params.code)), e.data.data());
});
/* annonces à tous ou à une classe */
exports.notifPublique = onDocumentCreated({ document: 'notifs_publiques/{id}', ...REGION }, async e => {
  const d = e.data.data(), c = String(d.cible || 'tous');
  const q = c.indexOf('classe:') === 0 ? db.collection('appareils').where('classes', 'array-contains', c.slice(7)) : db.collection('appareils');
  await envoyer(await jetons(q), d);
});
/* alertes pour l'administration : le rôle est VÉRIFIÉ dans admins/{uid}, jamais pris sur parole */
exports.notifPersonnel = onDocumentCreated({ document: 'notifs_staff/{id}', ...REGION }, async e => {
  const d = e.data.data(), snap = await db.collection('appareils').get(), ok = {}, tokens = [];
  for (const t of snap.docs) {
    const uid = t.data().uid; if (!uid) continue;
    if (!(uid in ok)) { const a = await db.collection('admins').doc(uid).get(); ok[uid] = a.exists ? (a.data().role === 'super' ? 'super' : 'admin') : ''; }
    if (ok[uid] === 'super' || (ok[uid] === 'admin' && d.pour !== 'super')) tokens.push(t.id);
  }
  await envoyer(tokens, d);
});

/* ---------- E-mails de la « Demande d'information » ----------
   Chaque document créé dans « demandes » : (1) e-mail de confirmation à la famille si elle a laissé une adresse,
   (2) e-mail d'alerte à l'administration. Compte d'envoi : un compte Gmail avec « mot de passe d'application ».
   Secrets à créer avant le déploiement (voir LISEZMOI-EMAIL.md) : GMAIL_USER, GMAIL_APP_PASSWORD. */
const GMAIL_USER = defineSecret('GMAIL_USER'), GMAIL_PASS = defineSecret('GMAIL_APP_PASSWORD');
const h = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
exports.emailDemande = onDocumentCreated({ document: 'demandes/{id}', secrets: [GMAIL_USER, GMAIL_PASS], ...REGION }, async e => {
  const x = e.data && e.data.data(); if (!x) return;
  const tr = nodemailer.createTransport({ service: 'gmail', auth: { user: GMAIL_USER.value(), pass: GMAIL_PASS.value() } });
  const de = '"Lycée de Bahouan" <' + GMAIL_USER.value() + '>';
  const genre = { information: "demande d'information", 'demande-information': "demande d'information", visite: 'demande de visite', contact: 'message' }[x.type] || 'demande';
  const lignes = [['Nom', ((x.nom || '') + ' ' + (x.prenom || '')).trim()], ['Statut', x.statut], ['Sujet', x.sujet], ['Type de demande', x.type_demande], ['Téléphone', x.telephone], ['E-mail', x.email], ['Niveau', x.niveau], ['Date de visite', x.dateVisite], ['Personnes', x.personnes], ['Message', x.message]].filter(l => l[1]);
  const envois = [];
  envois.push(tr.sendMail({ from: de, to: GMAIL_USER.value(), subject: 'Nouvelle ' + genre + ' : ' + String(x.nom || '').slice(0, 60),
    html: '<p>Une nouvelle ' + h(genre) + ' vient d\'arriver sur le site.</p><ul>' + lignes.map(l => '<li><b>' + h(l[0]) + ' :</b> ' + h(l[1]) + '</li>').join('') + '</ul><p>Retrouvez-la dans Administration → Demandes reçues.</p>' }));
  if (x.email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x.email)) {
    envois.push(tr.sendMail({ from: de, to: x.email, subject: 'Lycée de Bahouan : nous avons bien reçu votre ' + genre,
      html: '<p>Bonjour ' + h(x.nom) + ',</p><p>Nous avons bien reçu votre ' + h(genre) + '. Le secrétariat vous répondra dans les meilleurs délais.</p><p>Cordialement,<br>Le secrétariat du Lycée de Bahouan</p>' }));
  }
  await Promise.allSettled(envois);
});
