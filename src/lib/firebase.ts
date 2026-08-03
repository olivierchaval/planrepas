import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getAuth, onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import {
  collection,
  doc,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Unsubscribe,
} from 'firebase/firestore';
import type { MealSlot } from '@/types';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const app = initializeApp(firebaseConfig);

// ─── App Check ─────────────────────────────────────────
// Atteste que les requêtes viennent bien de cette app. Sans cela, la config
// Firebase étant publique (elle est dans le bundle), n'importe qui pourrait
// ouvrir une session anonyme et lire ou écrire la base.
//
// Doit être initialisé AVANT tout usage d'Auth ou de Firestore.

const recaptchaSiteKey = import.meta.env.VITE_RECAPTCHA_SITE_KEY;

if (import.meta.env.DEV) {
  // `localhost` n'est pas attestable par reCAPTCHA : en dev on passe par le
  // fournisseur de debug.
  //
  // Avec un jeton fixe fourni par `.env.local`, il suffit de le déclarer une
  // seule fois dans Firebase > App Check > Apps > Gérer les jetons de debug,
  // et il vaut pour tous les navigateurs et toutes les machines.
  //
  // Sans cette variable, on retombe sur `true` : le SDK tire alors un UUID au
  // hasard, propre à chaque navigateur, et l'affiche en `console.log` — il faut
  // le déclarer à nouveau pour chacun.
  (
    self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string | boolean }
  ).FIREBASE_APPCHECK_DEBUG_TOKEN = import.meta.env.VITE_APPCHECK_DEBUG_TOKEN || true;
}

if (recaptchaSiteKey) {
  initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(recaptchaSiteKey),
    isTokenAutoRefreshEnabled: true,
  });
} else {
  // Volontairement non bloquant : l'app reste utilisable tant que l'application
  // forcée n'est pas activée côté console. Une fois activée, Firebase rejettera
  // les requêtes non attestées — c'est le backend qui tranche, pas ce garde-fou.
  console.warn(
    '[firebase] VITE_RECAPTCHA_SITE_KEY absente : App Check désactivé. ' +
      'Les requêtes seront rejetées si l\'application forcée est active.'
  );
}

const auth = getAuth(app);

// Cache local persistant : lectures offline + écritures rejouées à la reconnexion.
// `persistentMultipleTabManager` autorise plusieurs onglets sur le même cache.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

/**
 * Connexion anonyme — les règles Firestore exigent `request.auth != null`.
 * La session est restaurée depuis le stockage local (donc sans réseau) aux
 * lancements suivants ; seul le tout premier démarrage nécessite une connexion.
 * Toute lecture ou écriture doit attendre cette promesse.
 */
export const authReady: Promise<void> = new Promise((resolve, reject) => {
  onAuthStateChanged(
    auth,
    (user) => {
      if (user) resolve();
      else signInAnonymously(auth).catch(reject);
    },
    reject
  );
});

// ─── Collections et document singleton ─────────────────

export const mealEntriesCol = collection(db, 'meal_entries');
export const groceryDoneMarksCol = collection(db, 'grocery_done_marks');
export const appConfigDoc = doc(db, 'app_config', 'main');

// ─── Identifiants de documents ─────────────────────────

/**
 * L'identifiant porte la clé métier : il remplace la contrainte
 * `UNIQUE(date, slot, person_id)` de Postgres et rend l'upsert trivial
 * (un `setDoc` sur un id déterministe).
 */
export function mealEntryId(date: string, slot: MealSlot, personId: string): string {
  return `${date}_${slot}_${personId}`;
}

// Les marqueurs « courses faites » utilisent directement la date comme id.

// ─── Abonnement temps réel après authentification ──────

/**
 * Diffère `subscribe` jusqu'à ce que la connexion anonyme soit établie, et
 * renvoie un désabonnement utilisable tel quel dans le cleanup d'un `useEffect`
 * (y compris si le composant est démonté avant la fin de l'authentification).
 */
export function whenAuthed(subscribe: () => Unsubscribe): () => void {
  let unsubscribe: Unsubscribe | undefined;
  let cancelled = false;

  authReady
    .then(() => {
      if (!cancelled) unsubscribe = subscribe();
    })
    .catch((error) => {
      console.error('[firebase] connexion anonyme échouée', error);
    });

  return () => {
    cancelled = true;
    unsubscribe?.();
  };
}
