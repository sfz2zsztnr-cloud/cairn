# Cairn — suivi de patrimoine en lecture seule

Application web personnelle qui centralise tous vos comptes (banque, livrets, PEA/CTO,
assurance-vie, crypto, immobilier, crédits) dans un seul tableau de bord : patrimoine net,
évolution, répartition par classe d'actifs, lignes détenues et plus-values latentes.

**Lecture seule par construction.** Aucune source ne peut déplacer d'argent :

| Source | Mécanisme | Ce que l'app peut faire |
|---|---|---|
| Banques, livrets, crédits | DSP2 / AIS via [Enable Banking](https://enablebanking.com) (agréé) | Lire soldes. Consentement donné sur le site de la banque, 90 jours, révocable. Vos identifiants bancaires ne transitent jamais par l'app. |
| Kraken | Clé API « Query Funds » seulement | Lire les soldes |
| Binance | Clé API « Enable Reading » seulement | Lire les soldes. L'app **refuse** une clé qui autorise trading ou retrait. |
| Immobilier, courtier non couvert, prêt perso | Saisie manuelle | — |

Immobilier : estimation automatique à partir de l'adresse et de la surface (géocodage
IGN/BAN, puis médiane du prix au m² des ventes réelles DVF à moins d'1 km, ou de la commune),
rafraîchie chaque mois. Objets (montres, véhicules, vin, art) : liens de recherche vers
Chrono24, eBay, La Centrale, Wine-Searcher, Catawiki, Drouot ; ces sites n'ont pas d'API
publique et interdisent la collecte automatique, la valeur se recopie donc en un geste.

Les cours crypto viennent de l'API publique CoinGecko. En local, tout est stocké dans
`data/store.json` (droits 600) ; en ligne, dans Cloudflare KV.

## Démarrer

```bash
npm install
npm run dev        # API sur :3001, interface sur http://localhost:5173
```

### En ligne, gratuitement (téléphone sans ordinateur)

Voir **[DEPLOIEMENT.md](DEPLOIEMENT.md)** : Cloudflare Workers (gratuit, HTTPS, synchronisation
automatique quotidienne), installable sur l'écran d'accueil du téléphone.

### Sur le téléphone, via l'ordinateur (Wi-Fi local)

```bash
npm run mobile
```

L'ordinateur affiche une adresse, un **QR code** et un **code d'accès à 6 chiffres**.
Le téléphone doit être sur le même Wi-Fi : scannez le QR code, saisissez le code, puis
ajoutez l'app à l'écran d'accueil (iPhone : Safari → Partager → « Sur l'écran d'accueil » ;
Android : Chrome → ⋮ → « Ajouter à l'écran d'accueil »). Elle s'ouvre alors en plein écran
avec son icône. Le code reste le même d'un lancement à l'autre (`data/access-code.txt`,
ou `ACCESS_CODE` dans `.env`) et le téléphone reste connecté 180 jours.

Sécurité : en mode réseau, le serveur refuse de démarrer sans code d'accès, bloque 1 minute
après 5 codes faux, et utilise un cookie HttpOnly/SameSite=Strict. L'ordinateur doit rester
allumé avec la fenêtre ouverte. Ne redirigez pas ce port vers Internet depuis votre box.

Sans configuration, l'app tourne en **mode démo** avec un patrimoine fictif et 3 ans d'historique.

Pour vos vrais comptes : `cp .env.example .env`, remplissez ce qui vous concerne
(les étapes détaillées sont aussi affichées sur la page **Connexions**), puis relancez.

```bash
npm test           # tests unitaires et API
npm run build && npm start   # version de production sur http://localhost:3001
```

## Limites connues (v0.1)

- La DSP2 ne couvre que les comptes de paiement : les PEA/CTO/assurances-vie ne remontent pas
  par ce canal chez la plupart des établissements. En attendant un agrégateur qui les couvre
  (Powens ou Bridge, offres payantes pour professionnels), saisissez-les manuellement.
- L'historique réel commence au premier lancement (un point par jour de synchronisation).
- Les comptes en devise étrangère sont affichés sans conversion.
- Le trafic sur le Wi-Fi local est en HTTP (non chiffré) : à n'utiliser que sur un réseau de confiance, pas un Wi-Fi public.

## Architecture

```
shared/     types et calculs purs (répartition, totaux, plus-values, historique)
server/     API (Hono) : la même app tourne sous Node (node.ts) et Cloudflare Workers (worker.ts)
  providers/  une classe par source, toutes derrière l'interface AccountProvider (lecture seule)
  services/   stockage (fichier ou KV), cours crypto, agrégation + historique
src/        interface React (Vite, Recharts)
tests/      Vitest
```

Ajouter une source = écrire une classe `AccountProvider` et l'enregistrer dans `server/app.ts`.
Toute la cryptographie passe par WebCrypto (`server/crypto.ts`) pour fonctionner aux deux endroits.
