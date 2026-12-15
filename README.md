# Satchel
Satchel is een file compiler en verzender

## GUI

De GUI staat in `gui/` en is een statische webpagina zonder installatie of build-stap:
open `gui/index.html` in een browser.

1. Sleep bestanden of mappen in het venster, of kies ze met de knoppen.
2. Vul naam, ontvanger en bericht in.
3. **Verzenden** maakt een zip, downloadt die en opent een e-mailconcept voor de ontvanger.
   **Downloaden** maakt en downloadt alleen de zip.

Het pakket wordt volledig in de browser gemaakt (`gui/zip.js`); er gaan geen bestanden naar een server.
Echt verzenden vanuit de app zelf vraagt een backend: de plek om die aan te sluiten is `send()` in `gui/app.js`.
