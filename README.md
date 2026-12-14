# Satchel

Satchel is een file compiler en verzender: upload een bestand, zet het om naar het
formaat dat je nodig hebt en stuur het met een beveiligde link naar iemand anders.

## Wat het kan

- **Bestanden beheren** – uploaden met voortgang (slepen of kiezen), downloaden en
  verwijderen, met een overzicht van opslag en verbruik.
- **Omzetten** – documenten, spreadsheets, presentaties, pdf, afbeeldingen, audio,
  video en databestanden. Conversies lopen op de achtergrond; het resultaat
  verschijnt als nieuw bestand naast het origineel.
- **Versturen** – één of meer bestanden delen via een link, met optioneel een
  wachtwoord, een verloopdatum, een bericht en e-mail naar maximaal tien ontvangers.
  De afzender ziet het aantal downloads en kan de link intrekken.
- **Accounts** – registreren, inloggen, profiel en wachtwoord wijzigen, account
  verwijderen. Twee abonnementen (Gratis en Pro) met eigen limieten; er is nog geen
  betaalkoppeling.

### Ondersteunde conversies

| Van | Naar | Programma |
| --- | --- | --- |
| jpg, png, webp, avif, gif, tiff, svg | jpg, png, webp, avif, gif, tiff, pdf | ingebouwd (sharp) |
| gif | mp4, webm | ffmpeg |
| pdf | png of jpg (één per pagina, als zip), txt | poppler |
| pdf | docx | LibreOffice |
| docx, doc, odt, rtf, txt | pdf, docx, odt, rtf, txt | LibreOffice |
| xlsx, xls, ods, csv | pdf, xlsx, ods, csv | LibreOffice |
| pptx, ppt, odp | pdf, pptx, odp | LibreOffice |
| md, html, rst, epub | pdf | pandoc + LibreOffice |
| md, html, rst, epub, docx, odt | docx, odt, epub, html, md, txt, rst | pandoc |
| mp3, wav, ogg, opus, flac, m4a, aac, wma, aiff | mp3, wav, ogg, flac, m4a, opus | ffmpeg |
| mp4, mov, mkv, webm, avi | mp4, webm, mkv, mov, gif, mp3, wav, m4a | ffmpeg |
| json, yaml, csv | json, yaml, csv | ingebouwd |

Satchel kijkt bij het opstarten welke programma's op de server staan en biedt alleen
conversies aan die ook echt kunnen. Zonder externe programma's werken de afbeeldings-
en dataconversies nog steeds.

## Lokaal draaien

Nodig: Node.js 22 of nieuwer. Voor alle conversies ook LibreOffice, ffmpeg,
poppler-utils en pandoc.

```bash
npm install
```

```bash
cp .env.example .env
```

```bash
npm run dev
```

De app staat daarna op http://localhost:3000. De database en bestanden komen in `./data`.

> **Pandoc:** gebruik de officiële release van <https://github.com/jgm/pandoc/releases>.
> Satchel start pandoc altijd met `--sandbox`, zodat een document geen bestanden van de
> server kan insluiten. Het pandoc-pakket van Debian en Ubuntu kan in die modus geen
> docx, odt of epub schrijven; Satchel merkt dat en biedt die conversies dan niet aan.

Overige opdrachten:

| Opdracht | Doet |
| --- | --- |
| `npm test` | unit tests (vitest) |
| `npm run lint` | ESLint |
| `npm run typecheck` | routetypes genereren en TypeScript controleren |
| `npm run build` | productiebuild in `.next/standalone` |

## Draaien met Docker

De image bevat alle conversieprogramma's.

```bash
docker compose up --build
```

De app luistert op poort 3000 (alleen op localhost; zie `docker-compose.yml`) en
bewaart alles in het volume `satchel-data`. Zet voor gebruik op internet een reverse
proxy met HTTPS ervoor en stel `APP_URL` in op het publieke adres.

## Instellingen

| Variabele | Standaard | Betekenis |
| --- | --- | --- |
| `APP_URL` | – | Publiek adres, gebruikt in deellinks. Bij `https://` worden cookies alleen over HTTPS verstuurd. |
| `DATA_DIR` | `./data` | Map voor de database, bestanden en tijdelijke werkmappen. |
| `SMTP_URL` | – | Mailserver, bijvoorbeeld `smtps://gebruiker:wachtwoord@smtp.example.com:465`. Zonder deze instelling wordt er niets verstuurd: berichten komen als `.eml` in `DATA_DIR/outbox` en de afzender krijgt de vraag de link zelf door te sturen. |
| `MAIL_FROM` | `Satchel <no-reply@localhost>` | Afzender van e-mails. |
| `REGISTRATION_OPEN` | `1` | Zet op `0` om nieuwe registraties te blokkeren. |
| `CONVERT_CONCURRENCY` | `2` | Aantal conversies tegelijk (per gebruiker altijd één). |
| `TRUSTED_PROXY_HOPS` | `1` | Aantal reverse proxy's voor de app; bepaalt welk adres uit `X-Forwarded-For` telt voor de limieten op inloggen en downloaden. |

Limieten per abonnement staan in `src/lib/plans.ts`. Een account op Pro zetten gaat
voorlopig rechtstreeks in de database: `UPDATE users SET plan = 'pro' WHERE email = '…'`.

## Opbouw

Eén Next.js-app (App Router) met SQLite en bestanden op schijf, bedoeld voor één server.

```
src/app            pagina's, server actions en API-routes
  (auth)           inloggen en registreren
  (app)            bestanden, verzendingen en account (alleen na inloggen)
  t/[token]        publieke downloadpagina van een verzending
  api              uploads, downloads en conversies
src/server         database, sessies, opslag, e-mail en verzendingen
  convert          wachtrij, routes per formaat en de koppeling met elk programma
src/lib            gedeelde logica zonder serverafhankelijkheden
src/components     interface-onderdelen
```

De wachtrij voor conversies staat in de database en wordt in hetzelfde proces
uitgevoerd. Na een herstart gaat onderbroken werk terug in de rij.

## Beveiliging

- Wachtwoorden met scrypt; sessies als willekeurig token waarvan alleen de hash wordt
  bewaard, in een `httpOnly`-cookie met `SameSite=Lax`.
- Elke query is beperkt tot de ingelogde gebruiker. Bestanden staan op schijf onder een
  gegenereerd id, nooit onder de opgegeven naam.
- Downloads gaan altijd als bijlage, met `nosniff` en een afgesloten
  `Content-Security-Policy`; html, svg en xml worden nooit als pagina weergegeven.
- Wijzigende API-verzoeken van een andere site worden geweigerd.
- Conversieprogramma's draaien zonder omgevingsvariabelen van de server, met een
  tijdslimiet, in een lege werkmap op een kopie van het bestand. Pandoc draait in de
  sandbox, ffmpeg leest alleen lokale bestanden en LibreOffice krijgt per conversie een
  eigen profiel met macro's en het bijwerken van koppelingen uitgeschakeld.
- Limieten op inloggen, registreren, wachtwoordpogingen bij een verzending, uploads en
  downloads.

Bestanden van onbekenden omzetten blijft riskant: een lek in LibreOffice of ffmpeg
raakt de server zelf. Draai Satchel daarom in een container zonder extra rechten
(zoals in `docker-compose.yml`) en sta uitgaand verkeer alleen toe naar de mailserver.

## Nog te doen voor een publieke dienst

- E-mailadressen bevestigen bij registratie en een wachtwoord-vergeten-procedure.
- Betalingen koppelen aan de abonnementen.
- Een virusscan op uploads en een meldpunt voor misbruik van deellinks.
- Automatisch opruimen van oude bestanden en een back-up van `DATA_DIR`.
- Voor meer dan één server: de database naar Postgres, bestanden naar objectopslag,
  de limieten naar een gedeelde opslag en de conversies naar aparte workers.
