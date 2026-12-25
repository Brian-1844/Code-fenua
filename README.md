# Code Fenua
Apprendre le code de la route au fenua, hors ligne : 11 étapes, 158 questions, 68 panneaux et 12 voyants, 15 fiches techniques, lexique, recherche par mot, situations en 3D, examen blanc, 3 simulateurs.

## Première installation
1. Crée le dépôt **public** `Brian-1844/code-fenua` et dépose tout le contenu de ce dossier (y compris `.github`).
2. Dans Settings, Secrets and variables, Actions : ajoute `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD` et `KEY_ALIAS` (valeurs dans le fichier privé reçu à part).
3. Dans Releases, crée une version avec le tag `v1.0.0`. L'APK apparaît dans la release quelques minutes plus tard.

Garde toujours la même clé : sinon le téléphone refuse la mise à jour et il faut désinstaller (la progression est alors perdue). Ne dépose jamais la clé dans le dépôt.

## Mettre à jour
**Les questions, sans nouvel APK** : modifie `www/data/banque.json`, augmente `"version"` (1, 2, 3…), change `"date"` et `"note"`, puis enregistre sur la branche `main`. L'app les prend toute seule une fois par jour, ou avec le bouton « Chercher une mise à jour ».

**L'application** : dépose les fichiers modifiés et publie un nouveau tag (`v1.0.1`). Le même bouton propose l'APK.

**Les proverbes de la poule** sont dans `banque.json`, liste `proverbes` : ajoute une phrase, augmente `version`. Ce sont des parodies inventées, pas de vrais proverbes polynésiens.

### Une question
`{"id":"pri17","t":"pri","o":"C","q":"…","r":["réponse 1","réponse 2"],"b":[1],"e":"explication","p":"AB4"}`
- `id` unique (ne change jamais un ancien : la progression en dépend) ; `t` étape ; `o` : F fenua, C général, M métropole
- `b` : numéro des bonnes réponses, en comptant à partir de 0 ; `p` : un panneau ; ou `s` : une scène 3D
- Scène : `{"r":"croix","vit":35,"ego":17,"v":[{"t":"auto","f":"E","g":"t","c":"rouge","d":14}]}` (voir le haut de `www/scene.js`)

## À faire vérifier par une auto-école
Vitesse, pluie, dépassement, ligne continue, croisement en pente, enfants, téléphone, écrans et contrôle médical ont été comparés au code polynésien consolidé au 30 janvier 2025 (lien dans Options). Restent à confirmer : montants des amendes, triangle et gilet, vitres teintées (presse, 2014), âge de début de la conduite accompagnée (16 ans selon la FAQ de la DTT, 15 ans selon l'article LP 144-2).
Les questions sont originales : ce ne sont pas celles de l'examen officiel.

## Licence tierce
three.js (MIT), voir `www/lib/three.LICENSE.txt`.
