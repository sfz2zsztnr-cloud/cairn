# Mettre Cairn en ligne gratuitement (Cloudflare), depuis le téléphone

Cairn tourne sur **Cloudflare Workers, offre gratuite** : toujours en ligne, HTTPS, rien à
payer, pas d'ordinateur à laisser allumé. Les données (historique, biens saisis,
consentements bancaires) sont dans **Cloudflare KV**, gratuit lui aussi. Une **synchronisation
automatique** tourne chaque jour à 7 h (heure de Paris en hiver), même si vous n'ouvrez pas l'app.

Tout se fait depuis le navigateur du téléphone.

## 1. Le code sur GitHub
Le dépôt GitHub privé `cairn` contient ce code (Cloudflare le lit pour publier l'app).

## 2. Brancher Cloudflare (5 minutes)
1. Créez un compte gratuit sur **dash.cloudflare.com**.
2. Menu **Compute (Workers)** → **Workers & Pages** → **Create** → **Import a repository**.
3. Connectez GitHub et choisissez le dépôt `cairn`.
4. Réglages de build :
   - Build command : `npm run build`
   - Deploy command : `npx wrangler deploy`
5. Lancez le déploiement. Cloudflare crée tout seul le stockage KV et vous donne une adresse
   du type `https://cairn.VOTRE-NOM.workers.dev`.

## 3. Vos réglages secrets
Dans le Worker **cairn** → **Settings** → **Variables and Secrets**, ajoutez (type *Secret*) :

| Nom | Valeur |
|---|---|
| `ACCESS_CODE` | Votre code d'accès : **12 caractères minimum** (une phrase, par ex. `tortue-bleue-montagne-42`). Obligatoire. |
| `APP_URL` | Facultatif : l'adresse de l'app est détectée toute seule |
| `KRAKEN_API_KEY`, `KRAKEN_API_SECRET` | Si vous avez Kraken (clé « Query Funds » seulement) |
| `BINANCE_API_KEY`, `BINANCE_API_SECRET` | Si vous avez Binance (« Enable Reading » seulement) |
| `ENABLEBANKING_APP_ID`, `ENABLEBANKING_PRIVATE_KEY` | Pour les banques (voir plus bas) |

Puis **Deployments** → redéployez pour que les réglages soient pris en compte.

## 4. Sur le téléphone
Ouvrez l'adresse, entrez votre code, puis :
- **iPhone** : Safari → Partager → « Sur l'écran d'accueil »
- **Android** : Chrome → ⋮ → « Installer l'application »

L'app s'ouvre en plein écran avec son icône, et reste connectée 180 jours.

## Banques (facultatif, gratuit)
1. Créez un compte sur **enablebanking.com** → *Control panel* → *Applications* → *Register new application*,
   environnement **Production**, en mode **restricted** (gratuit, limité à vos propres comptes).
2. URL de redirection : `https://VOTRE-ADRESSE/api/banks/callback`.
3. Le site génère une clé privée `.pem` : copiez tout son contenu dans `ENABLEBANKING_PRIVATE_KEY`,
   et l'identifiant de l'application dans `ENABLEBANKING_APP_ID`.
4. Dans Cairn → **Connexions**, choisissez votre banque : vous vous identifiez sur le site de la
   banque, jamais dans Cairn. Le consentement dure 90 jours et se révoque depuis Cairn.

## Sécurité
- Le code d'accès est exigé pour toute donnée ; après 10 codes faux en une heure, plus aucun
  essai n'est accepté pendant 15 minutes (vos appareils déjà connectés continuent de marcher).
- Cookie de session `HttpOnly`, `Secure`, `SameSite=Strict` ; HTTPS imposé (HSTS).
- Aucun identifiant bancaire n'est stocké ; les clés crypto sont en lecture seule et restent
  dans les secrets Cloudflare, jamais dans le code ni dans GitHub.

## Limites de l'offre gratuite
100 000 requêtes et 1 000 écritures KV par jour : un usage personnel en consomme quelques dizaines.
