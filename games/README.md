# Spelen på swib.by

| Adress | Mapp | Vad |
|---|---|---|
| swib.by/games | `games/` | Menyn |
| swib.by/cah | `cah/` | Bad Judgement (som Cards Against Humanity) |
| swib.by/uno | `uno/` | Last Card (som Uno) |
| swib.by/monopoly | `monopoly/` | Kindergarten Tycoon (som Monopol) |
| – | `games/shared/` | Det alla spel delar: lobby, avatarer, åskådare, reaktioner, anslutning |
| – | `games-server/` | Spelservern som körs på Cloudflare |

Startsidan länkar inte till spelen.

## Ändra korten i CAH

Korten ligger i `games-server/src/games/cah/cards/`, ett kort per rad. Rubriker som `== sex vita` bestämmer
kategori och färg. Servern måste läggas upp på nytt efter en ändring.

## Byta namn på ett spel

Ändra `title` i `games/shared/games.js`. Det räcker för menyn, lobbyn och spelet. Det som Discord visar när man
klistrar in länken står högst upp i spelets egen `index.html` (`<title>`, `og:title`).

## Ändra brädet i Monopol

Alla gator, ikoner, priser, kort och ord ligger i `monopoly/board.js`. Byt text och emoji fritt, men behåll
40 rutor i samma ordning. Bilden i lobbyn är `monopoly/lobby.webp`, en mindre kopia av
`assets/loading-screens/ttt-background.png`. Servern måste läggas upp på nytt efter en ändring i `board.js`.

## Spelstilar

Uno och Monopol har färdiga spelstilar: `STYLES` i spelets `engine.js` bestämmer reglerna, och `styles` i spelets
`app.js` är texterna i lobbyn. De ska ligga i samma ordning.

## Lägga till ett nytt spel

1. **Regler:** skapa `games-server/src/games/<namn>/engine.js` med en klass (se `cah/engine.js`) och lägg till den i
   `games-server/src/games/index.js`. Klassen behöver:
   - fasta värden: `maxPlayers`, `maxBots`, `lateJoin` (får man gå med mitt i?) och `config()`
   - `fresh()`, `start()`, `set(a)`, `lobby()`, `act(p, a)`, `tick(nu)`, `nextAt()`
   - `add(p)`, `back(p)`, `gone(p)`, `drop(p)` när spelare kommer, kommer tillbaka, tappar kontakten eller lämnar
   - `tag(p)` det alla får se om en spelare, och `view(p)` det just den spelaren får se
2. **Sida:** kopiera `cah/index.html` till `<namn>/index.html` och anropa `boot({...})` från `games/shared/room.js`.
   Färger och typsnitt sätts i spelets egen `style.css`.
3. **Menyn:** lägg till en rad i `games/shared/games.js`.

Rum, värd, kickning, lås, åskådare, datorspelare, avatarer och reaktioner följer med utan extra kod.

## Servern

`games-server/wrangler.jsonc` bestämmer vilka hemsidor som får använda servern. Serverns adress står i
`games/shared/config.js` och på raden `connect-src` i varje spels `index.html` och i `games/index.html`.

    cd games-server
    npm install
    npm test          # regeltester
    npm run deploy    # lägg upp på Cloudflare
