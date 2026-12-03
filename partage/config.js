// La config web du projet Firebase de RaidReport (console Firebase → Paramètres du projet → Vos applications → Config).
// Ce ne sont pas des secrets : la sécurité vient des règles Firestore (firebase/firestore.rules). Tant que c'est null,
// « Load your logs » reste caché. Exemple : { apiKey: '…', authDomain: 'raidreport-xxxx.firebaseapp.com', projectId: 'raidreport-xxxx', appId: '…' }
export const FIREBASE = {
  apiKey: 'AIzaSyBWN8TZpeep-xIsUbkeBEjNIKSF4rcEIp0',
  authDomain: 'raidreport-548c1.firebaseapp.com',
  projectId: 'raidreport-548c1',
  appId: '1:141735265541:web:5686f3b28c9ce0cb5fa36c',
};
// La clé du site Fraud Defense (reCAPTCHA Enterprise) d'App Check : publique, elle aussi.
export const APP_CHECK = '6LdtfD4uAAAAAOUMDugwyl7R7-QTIr9WGhwTfr9Q';
// Le SDK se charge de gstatic à la demande (la CSP d'index.html l'autorise) : rien à installer.
export const VERSION_SDK = '13.4.0';
