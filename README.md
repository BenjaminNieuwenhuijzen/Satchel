# Satchel
Satchel is een file compiler en verzender

## GUI

Satchel is een Windows-app (Electron). De schermen staan in `gui/` als gewone webpagina,
`main.js` zet ze in een eigen venster.

1. Sleep bestanden of mappen in het venster, of kies ze met de knoppen.
2. Vul naam, ontvanger en bericht in.
3. **Verzenden** maakt een zip, downloadt die en opent een e-mailconcept voor de ontvanger.
   **Downloaden** maakt en downloadt alleen de zip.

De zip komt in de map Downloads en wordt daarna in de Verkenner getoond.

Het pakket wordt volledig in de browser gemaakt (`gui/zip.js`); er gaan geen bestanden naar een server.
Echt verzenden vanuit de app zelf vraagt een backend: de plek om die aan te sluiten is `send()` in `gui/app.js`.

## Windows-app bouwen

GitHub Actions bouwt bij elke push het installatiebestand (`Satchel-Setup-<versie>.exe`) en een losse
versie zonder installatie (`Satchel-<versie>.exe`). Ze staan als artifact `Satchel-Windows` bij de run
van de workflow "Windows-app".

Zelf bouwen op Windows, met Node.js 22:

```bash
npm ci
```

```bash
npm run dist
```

De bestanden komen in `dist/`. Tijdens het ontwikkelen start `npm start` de app direct.
