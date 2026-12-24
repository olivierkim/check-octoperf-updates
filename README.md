# OctoPerf version monitor

Ce dépôt public surveille chaque jour à 07:17 UTC la dernière version stable
OctoPerf, puis vérifie que le chart Helm `kubernetes-agent` correspondant existe.
Une issue mentionnant @olivierkim et @tlarmier est créée pour chaque nouvelle
version détectée. Une issue déjà créée, même fermée, n'est pas recréée.

Le workflow peut aussi être lancé manuellement depuis l'onglet Actions. Il ne
lit ni ne modifie aucun autre dépôt. Une issue signale une publication, pas
nécessairement une mise à jour à appliquer à une installation donnée.

Les notifications dépendent des paramètres GitHub de chaque utilisateur. En cas
d'erreur de récupération ou de publication, le workflow échoue ; consultez son
historique dans Actions. Le workflow utilise uniquement le `GITHUB_TOKEN` fourni
par GitHub, avec accès en écriture aux issues du dépôt.
