# CLAUDE.md — PlanRepas PWA

> Fichier de référence pour Claude Code. Contient l'architecture, les conventions, les commandes et le contexte métier du projet.

---

## Vue d'ensemble du projet

**PlanRepas** est une Progressive Web App (PWA) permettant à un foyer de gérer collaborativement la présence aux repas (midi/soir, 2 semaines glissantes) et de générer automatiquement une liste de courses catégorisée.

- **Type** : PWA installable (iOS, Android, Windows, macOS)
- **Langue de l'UI** : Français
- **Utilisateurs** : foyer domestique (Amande + Isma)
- **Repo** : https://github.com/olivierchaval/planrepas
- **App déployée** : https://olivierchaval.github.io/planrepas/
- **Code local** : `C:\Users\chava\OneDrive\Dev\PlanRepas`

---

## Stack technique

| Couche | Choix retenu |
|---|---|
| Framework UI | **React 18 + TypeScript** (strict) |
| Build tool | **Vite 5** + `vite-plugin-pwa` |
| CSS | **CSS custom properties** (`--mp-*`) — pas de Tailwind |
| Base de données | **Firebase Firestore** (NoSQL cloud + cache offline persistant) |
| Sync temps réel | **Firestore `onSnapshot`** |
| Authentification | **Firebase Auth anonyme** (session technique exigée par les règles) |
| Service Worker | **Workbox** via vite-plugin-pwa |
| Routing | **react-router-dom v6** |
| CI/CD | **GitHub Actions** → deploy sur push `main` |
| Hébergement | **GitHub Pages** (`/planrepas/`) |

---

## Infrastructure

### Firebase
- **Procédure de setup** : `FIREBASE-SETUP.md` à la racine du repo
- **Règles de sécurité** : `firestore.rules` — accès limité aux trois collections, `request.auth != null` exigé
- **Auth** : connexion anonyme automatique au démarrage (fournisseur « Anonyme » à activer dans la console)
- **App Check** : reCAPTCHA Enterprise, palier Essentials (gratuit). Atteste que les requêtes viennent de l'app — c'est le vrai contrôle d'accès, la règle `request.auth != null` n'en est pas un. Jeton de debug requis en dev (`localhost` n'est pas attestable)
- **Plan** : Spark (gratuit). Contrairement à Supabase, aucun projet n'est mis en pause pour inactivité — c'est le motif de la migration d'août 2026.

### Variables d'environnement
Gabarit dans `.env.example`. Cinq variables à définir à la fois dans `.env.local`
(local, ignoré par git) et dans les GitHub Secrets (build CI) :
`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, `VITE_RECAPTCHA_SITE_KEY`

Ces valeurs ne sont pas des secrets — elles sont incluses dans le bundle public.
La protection repose sur `firestore.rules` et App Check.

Une sixième, `VITE_APPCHECK_DEBUG_TOKEN`, est **strictement locale** : elle
contourne App Check pour permettre le développement sur `localhost`. Ne jamais
la définir en GitHub Secret.

---

## Structure du dépôt

```
C:\Users\chava\OneDrive\Dev\PlanRepas\
├── .github/
│   └── workflows/
│       └── deploy.yml          # Build + deploy GitHub Pages sur push main
├── doc/
│   ├── ARCHITECTURE.md         # Architecture technique détaillée
│   └── PlanRepas-Maquette.md   # Specs fonctionnelles
├── public/
│   └── icons/                  # Icônes PWA
├── src/
│   ├── components/
│   │   ├── AppHeader.tsx        # Header sticky + navigation (Planning / Synthèse / Courses)
│   │   ├── GroceryDoneToggle.tsx
│   │   ├── NoteButton.tsx
│   │   ├── PlanningGrid.tsx     # Grille principale du planning
│   │   └── StatusSelect.tsx
│   ├── hooks/
│   │   ├── useAppConfig.ts      # Config (personnes) — Firestore + onSnapshot
│   │   ├── useInstallPrompt.ts
│   │   ├── useLocking.ts        # Verrouillage + courses faites — Firestore + onSnapshot
│   │   ├── useMealEntries.ts    # CRUD entrées repas — Firestore + onSnapshot
│   │   ├── useOnlineStatus.ts
│   │   └── useWeeks.ts          # Structure 2 semaines glissantes
│   ├── lib/
│   │   └── firebase.ts          # Init Firebase, auth anonyme, collections, whenAuthed()
│   ├── pages/
│   │   ├── PlanningPage.tsx     # Route /
│   │   ├── ShoppingListPage.tsx # Route /courses (placeholder étape 5)
│   │   └── SynthesisPage.tsx    # Route /synthese — tableau synthèse imprimable
│   ├── styles/
│   │   └── global.css           # Design tokens, reset, app shell
│   ├── types/
│   │   └── index.ts             # Types TS + constantes
│   ├── utils/
│   │   └── dates.ts             # Utilitaires date (semaines, verrouillage)
│   ├── App.tsx
│   └── main.tsx
├── FIREBASE-SETUP.md            # Procédure de création du backend Firebase
├── firestore.rules              # Règles de sécurité Firestore
├── .env.example                 # Gabarit des variables Firebase
├── .env.local                   # Config locale (ignoré par git)
├── CLAUDE.md
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## Modèle de données (Firestore)

```
meal_entries/{date}_{slot}_{personId}
    date, slot, personId, status, updatedAt

grocery_done_marks/{date}
    date, markedAt

app_config/main                       ← singleton
    persons[], lockHoursBefore
```

L'id du document porte la clé métier : il remplace les contraintes `UNIQUE` de
Postgres et rend l'upsert trivial (`setDoc` sur un id déterministe, sans lecture
préalable). Aucun index composite n'est requis.

### Types TypeScript correspondants

```typescript
MealStatus  = 'absent' | 'present' | 'gamelle'
MealSlot    = 'midi' | 'soir'

Person      { id: string; name: string; color: string; order: number }
MealEntry   { id?: string; date: string; slot: MealSlot; personId: string; status: MealStatus; updatedAt: string }
GroceryDoneMark { id?: string; date: string; markedAt: string }
AppConfig   { id: 1; persons: Person[]; lockHoursBefore: number }
```

### Catégories de courses

```typescript
type GroceryCategory =
  | 'boucherie-poissonnerie-traiteur'
  | 'produits-frais-surgeles'
  | 'conserves-feculents'
  | 'gateaux-brioche-cereales'
  | 'divers'
```

---

## Commandes du projet

```bash
# Installation
npm install

# Développement local (hot reload)
npm run dev

# Build de production
npm run build

# Preview du build (avec SW actif)
npm run preview

# Tests unitaires
npm run test

# Tests E2E (Playwright)
npm run test:e2e

# Lint
npm run lint

# Déploiement manuel
npm run deploy
```

---

## Règles de développement

### Conventions de code
- **TypeScript strict** activé (`strict: true`)
- Pas de `any` explicite — utiliser des types précis ou `unknown`
- Composants React en **function components** uniquement
- Chaque composant dans son propre fichier `.tsx`
- Exports nommés préférés aux exports par défaut (sauf `App.tsx`)

### Conventions de nommage
- Composants : `PascalCase` (`PlanningGrid.tsx`)
- Hooks : `camelCase` préfixé `use` (`useMealEntries.ts`)
- Types / interfaces : `PascalCase`
- Constantes globales : `SCREAMING_SNAKE_CASE`
- CSS co-localisé avec son composant

### Firestore — règles
- Les champs sont en `camelCase` de bout en bout : aucun mapper n'est nécessaire
- Ne jamais appeler Firestore directement dans les composants — toujours passer par les hooks
- Les hooks utilisent `useState` + `useEffect` + `onSnapshot` (pattern uniforme)
- **Toute lecture ou écriture doit attendre l'authentification** : `whenAuthed(...)` pour un abonnement, `await authReady` avant une écriture. Sans cela, les règles renvoient `permission-denied`
- Chaque snapshot porte l'intégralité du résultat : on remplace l'état, on ne réconcilie pas événement par événement
- Firestore rejette les valeurs `undefined` — ne transmettre que les clés réellement fournies

### Gestion des dates
- Toutes les dates en **ISO 8601** (`YYYY-MM-DD`) en interne
- Affichage via fonctions de `src/utils/dates.ts`
- **Ne jamais stocker d'objets `Date`** dans Firestore ou le state — uniquement des strings ISO (pas de `Timestamp` Firestore non plus)
- La semaine commence le **lundi**

### Verrouillage des repas
- Centralisé dans `useLocking.ts`
- Trois mécanismes combinés par OR : temporel (24h avant) + courses faites + propagation
- Les cellules verrouillées affichent un affichage statique (pas de `<select>`)

---

## Routes

| Route | Page | Description |
|-------|------|-------------|
| `/` | `PlanningPage` | Grille éditable 2 semaines |
| `/synthese` | `SynthesisPage` | Tableau synthèse présences (lecture + impression) |
| `/courses` | `ShoppingListPage` | Liste de courses par catégorie (étape 5) |

---

## Avancement

| Étape | Intitulé | Statut |
|-------|----------|--------|
| 1 | Scaffolding PWA | ✅ |
| 2 | Modèle de données + hooks | ✅ |
| 3 | Grille de planning | ✅ |
| — | Migration Supabase (sync temps réel) | ✅ (remplacée) |
| — | Migration Firestore (sortie du plan gratuit Supabase) | ✅ |
| — | Page Synthèse (tableau imprimable) | ✅ |
| 4 | Verrouillage avancé (UI config) | ⬜ |
| 5 | Notes de repas + liste de courses | ⬜ |
| 6 | Archivage Google Drive | ⬜ |
| 7 | Tests, polish, déploiement | ⬜ |

---

## Données initiales (Firestore)

Rien à amorcer. Tant que `app_config/main` n'existe pas, `DEFAULT_CONFIG`
(`src/types/index.ts`) fait foi côté client ; le document est créé au premier
changement de configuration.

```typescript
app_config/main: {
  persons: [
    { id: 'amande', name: 'Amande', color: '#e07a5f', order: 0 },
    { id: 'isma',   name: 'Isma',   color: '#3d5a80', order: 1 },
  ],
  lockHoursBefore: 24,
}
// meal_entries vide par défaut (statut implicite = 'absent')
// grocery_done_marks vide
```

---

## Références

- Specs fonctionnelles : `doc/PlanRepas-Maquette.md`
- Architecture détaillée : `doc/ARCHITECTURE.md`
- Procédure de setup backend : `FIREBASE-SETUP.md`
- [Firestore — client Web](https://firebase.google.com/docs/firestore/quickstart)
- [Firestore — règles de sécurité](https://firebase.google.com/docs/firestore/security/get-started)
- [Vite PWA Plugin](https://vite-pwa-org.netlify.app/)
- [Workbox](https://developer.chrome.com/docs/workbox/)
