# Contribuer à Shiori

Les corrections de bugs, traductions, améliorations d'accessibilité et idées sont les bienvenues.

1. Pour un changement important, ouvrez d'abord une *issue* afin d'en discuter.
2. Créez un fork, puis une branche dédiée.
3. Installez le projet en suivant la section [Installation](./README.md#-installation-et-démarrage) du README.
4. Ajoutez ou adaptez les tests si le comportement change.
5. Vérifiez votre travail avant d'ouvrir la *pull request* :

   ```bash
   npm run typecheck && npm run lint && npm test
   ```

6. Décrivez dans la *pull request* le problème résolu et la façon de le tester.

Ne publiez jamais de clé, de jeton ni de fichier `.env`.

En contribuant, vous acceptez que votre contribution soit distribuée sous la [licence MIT](./LICENSE).
