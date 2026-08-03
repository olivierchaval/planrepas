# Setup Firebase — PlanRepas

Procédure de création du backend Firestore. Remplace `supabase-setup.sql`.
Compter une quinzaine de minutes.

---

## 1. Créer le projet Firebase

1. Aller sur [console.firebase.google.com](https://console.firebase.google.com) → **Ajouter un projet**
2. Nom : `planrepas` (ou autre)
3. Google Analytics : **désactiver** (inutile ici)

## 2. Créer la base Firestore

1. Menu **Build → Firestore Database** → **Créer une base de données**
2. Mode : **production** (les règles de l'étape 4 prennent le relais)
3. Emplacement : `eur3 (europe-west)` ou `europe-west1` — un emplacement européen,
   **non modifiable ensuite**

## 3. Activer la connexion anonyme

1. Menu **Build → Authentication** → **Commencer**
2. Onglet **Sign-in method** → **Anonyme** → **Activer**

Sans cette étape, l'app reste bloquée : les règles exigent une session authentifiée.

## 4. Publier les règles de sécurité

Dans **Firestore Database → Règles**, coller le contenu de
[`firestore.rules`](firestore.rules), puis **Publier**.

Ces règles limitent l'accès aux trois collections de l'app et exigent
`request.auth != null`. La config client étant publique (elle est dans le bundle
JS), c'est ce qui empêche un tiers d'écrire dans la base.

## 5. Déclarer l'application web

1. **Paramètres du projet** (roue dentée) → section **Vos applications** → icône **`</>`**
2. Surnom : `planrepas-pwa`. **Ne pas** cocher Firebase Hosting (on reste sur GitHub Pages)
3. Recopier les valeurs de l'objet `firebaseConfig` affiché

## 6. Configurer l'environnement local

Copier `.env.example` en `.env.local` et renseigner les quatre valeurs :

```
VITE_FIREBASE_API_KEY=AIza...
VITE_FIREBASE_AUTH_DOMAIN=planrepas-xxxx.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=planrepas-xxxx
VITE_FIREBASE_APP_ID=1:123...:web:abc...
```

Puis vérifier en local :

```bash
npm run dev
```

## 7. Configurer le déploiement

Dans le repo GitHub → **Settings → Secrets and variables → Actions**, créer les
quatre secrets portant les mêmes noms et les mêmes valeurs qu'à l'étape 6.

Les anciens secrets `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` peuvent être
supprimés.

## 8. Autoriser le domaine de production

Dans **Authentication → Settings → Domaines autorisés**, ajouter
`olivierchaval.github.io`.

⚠️ Le compte GitHub a été renommé `olivier-danse` → `olivierchaval`. GitHub
redirige l'ancienne URL, mais Firebase compare le domaine réel : autoriser
`olivier-danse.github.io` ne suffirait pas et l'auth échouerait en production.

`localhost` y est déjà par défaut, d'où le fonctionnement en dev sans rien faire.

## 9. App Check (reCAPTCHA Enterprise)

App Check atteste que les requêtes proviennent bien de cette app. C'est ce qui
empêche un tiers d'utiliser la config Firebase du bundle public pour ouvrir une
session anonyme et lire ou écrire la base.

Gratuit : sans compte de facturation, le palier **Essentials** s'applique
automatiquement, avec 10 000 vérifications par mois. L'app en consomme quelques
dizaines.

### 9.1 Créer la clé reCAPTCHA

1. [Console Google Cloud → reCAPTCHA](https://console.cloud.google.com/security/recaptcha),
   en sélectionnant **le projet Firebase** en haut de page
2. **Créer une clé** → type **Site web**
3. Domaines : `olivierchaval.github.io` **et** `localhost`
4. Ne pas cocher « Utiliser une case à cocher » — on veut le score, invisible
5. Copier l'**ID de la clé** (c'est la clé de site)

### 9.2 Enregistrer l'app dans App Check

1. Firebase Console → **Build → App Check** → onglet **Apps**
2. Sur l'app web, **reCAPTCHA Enterprise** → coller l'ID de la clé → **Enregistrer**

### 9.3 Renseigner la clé

Ajouter dans `.env.local` **et** dans les GitHub Secrets :

```
VITE_RECAPTCHA_SITE_KEY=6Lc...
```

Sans cette variable, l'app démarre quand même mais journalise un avertissement
et n'envoie aucun jeton — utile pour ne pas bloquer le développement.

### 9.4 Jeton de debug pour le développement local

`localhost` n'est pas attestable par reCAPTCHA. En mode dev, le code active
automatiquement le fournisseur de debug : au premier lancement, un jeton
s'affiche dans la console du navigateur sous la forme

```
App Check debug token: 1a2b3c4d-... . You will need to add it to your app's App Check settings...
```

Le copier dans Firebase → App Check → onglet **Apps** → menu ⋮ de l'app →
**Gérer les jetons de debug** → **Ajouter un jeton**.

Ce jeton est propre à ton navigateur et n'a pas à être partagé ni committé.

### 9.5 N'activer l'application forcée qu'en dernier

⚠️ **Ne pas activer l'application forcée tout de suite.**

Firebase → App Check → onglet **APIs** : laisser Firestore et Authentication sur
« Non appliqué » pendant quelques jours, le temps que les métriques montrent
100 % de requêtes vérifiées. Activer trop tôt casse l'app pour tout le monde,
y compris toi.

Quand les métriques sont vertes : **Firestore** → **Appliquer**, puis
**Authentication** → **Appliquer**.

Pour revenir en arrière, le même écran permet de désactiver l'application forcée
immédiatement.

---

## Données initiales

Rien à créer à la main.

- `app_config/main` est créé au premier changement de configuration. Tant qu'il
  n'existe pas, l'app utilise `DEFAULT_CONFIG` (Amande + Isma, verrouillage 24 h)
  défini dans [`src/types/index.ts`](src/types/index.ts).
- `meal_entries` et `grocery_done_marks` se remplissent à l'usage. Un repas sans
  document vaut `absent`.

Pour figer les personnes dès le départ, créer manuellement dans la console le
document `app_config/main` :

| Champ | Type | Valeur |
|---|---|---|
| `persons` | array | deux objets `{ id, name, color, order }` |
| `lockHoursBefore` | number | `24` |

---

## Structure des données

```
meal_entries/{date}_{slot}_{personId}
  date: "2026-08-03"   slot: "midi" | "soir"   personId: "amande"
  status: "absent" | "present" | "gamelle"     updatedAt: ISO 8601

grocery_done_marks/{date}
  date: "2026-08-03"   markedAt: ISO 8601

app_config/main
  persons: [{ id, name, color, order }]        lockHoursBefore: 24
```

L'identifiant de document porte la clé métier : il remplace les contraintes
`UNIQUE` de Postgres et rend l'upsert trivial (`setDoc` sur un id déterministe).

Aucun index composite n'est nécessaire : les requêtes ne filtrent que sur `date`,
et Firestore indexe les champs simples automatiquement.

---

## Quotas

Plan Spark (gratuit) : 50 000 lectures, 20 000 écritures et 20 000 suppressions
par jour, 1 Go stocké. L'app en consomme quelques centaines par jour au plus.

Contrairement au plan gratuit Supabase, **un projet Firebase n'est pas mis en
pause après une période d'inactivité** — c'est la raison de cette migration.
