# Jianpu Slides Online · 简谱投影

[中文](README.md) | [Italiano](README.it.md)

Per proiettare i canti in notazione numerica cinese (*jianpu*) sullo schermo della chiesa: sopra le note, sotto il testo cinese e in fondo la traduzione italiana.

**👉 Si usa direttamente qui: <https://yiz-wu.github.io/jianpu-slides-online/>**

Funziona su computer, Android e iPhone, senza installare nulla e senza registrarsi. Nella pagina c’è già un canto di esempio, «主恢復的獨特»: aprendola si possono provare subito il cambio pagina, la trasposizione, gli accordi e la traduzione.

![Proiezione: note, accordi, testo cinese e traduzione italiana](docs/img/projection.png)

## Cosa fa

- **Trascrizione con l’AI**: si manda all’AI la foto dello spartito, l’AI lo trasforma in testo e la pagina lo mostra.
- **Correzione con l’originale accanto**: l’AI sbaglia ogni tanto. La pagina segna in rosso i punti sospetti e basta toccare una nota per correggerla.
- **Proiezione**: le pagine si impaginano da sole; si va avanti con il telecomando, la tastiera o toccando lo schermo. L’inizio della pagina successiva appare in trasparenza, così si continua a cantare senza interruzioni.
- **Cambio di tonalità**: tutto il canto sale o scende e gli accordi seguono.
- **Due lingue**: si può mostrare la traduzione italiana, e anche l’interfaccia è in cinese o in italiano.
- **Ordine libero**: strofa e ritornello si scrivono una volta sola e si cantano nell’ordine che si vuole, per esempio “due volte la strofa, due volte il ritornello e alla fine ancora l’ultima frase del ritornello”.

## Un canto in tre passi

### Passo 1: l’AI legge lo spartito

Aprire la pagina, toccare **“Trascrivi uno spartito”** e poi **“Copia il prompt”**.

Aprire un’AI che legge le immagini, come ChatGPT, Claude o Gemini, iniziare una nuova conversazione, incollare il prompt e caricare la foto dello spartito. Se si ha il testo del canto o la traduzione italiana, incollarli insieme: l’AI li userà come riferimento.

Quando l’AI risponde, copiare tutta la risposta, incollarla nel riquadro in fondo alla pagina e toccare **“Metti nello spartito”**.

![La finestra “Trascrivi uno spartito”](docs/img/guide-it.png)

> Consiglio: più la foto è nitida e dritta, meglio l’AI legge. Una foto per pagina, caricate in ordine.

### Passo 2: correggere confrontando con l’originale

Toccare **“Spartito”**. A sinistra c’è il testo del canto, a destra come apparirà sullo schermo.

- **Riquadro rosso**: la battuta ha il numero di tempi sbagliato; sopra c’è scritto quanti sono, per esempio “4.5/4” vuol dire mezzo tempo in più.
- **Fondo arancione**: in quella frase il numero di sillabe non corrisponde alle note.
- L’avviso giallo in alto dice quale frase e quale battuta; toccandolo si salta lì.
- **Toccando una nota** si apre il riquadro di modifica: altezza, ottava, durata, legatura e sillaba cantata. Ogni modifica si può annullare.
- **“Spartito originale”** apre accanto la foto dello spartito, per correggere guardandola.

![Correzione: il riquadro rosso segna la battuta sbagliata, toccando la nota si corregge](docs/img/editor-it.png)

Le modifiche restano salvate nel browser di questo dispositivo e alla riapertura la pagina mostra di nuovo il canto. Però ricorda solo l’ultimo canto, quindi **alla fine conviene toccare “Scarica il testo .txt” per salvarlo**. Per tornare al canto di esempio, toccare **“Ripristina l’originale”**.

### Passo 3: proiettare

Collegare il computer al proiettore e premere **F** o toccare **“Schermo intero”**.

| Per… | Come |
|---|---|
| Cambiare pagina | Frecce ← →, barra spaziatrice, telecomando; sul telefono toccare a destra o a sinistra, oppure scorrere |
| Ingrandire o ridurre tutto | “Tutto − +” nella barra in basso, oppure `=` / `-` |
| Cambiare solo note, testo, traduzione o accordi | I rispettivi − + nella barra |
| Cambiare tonalità | “Impostazioni → Accordi e tonalità”, oppure `U` (su di un semitono) / `D` (giù) / `O` (tonalità originale) |
| Mostrare o nascondere accordi e traduzione | `C` / `I`, oppure in “Impostazioni” |
| Schermo nero per un momento | `B` |
| Vedere tutti i tasti | Il `?` in basso a destra |

La barra dei comandi compare muovendo il mouse verso il basso, o toccando il centro dello schermo sul telefono.

## Su telefono e iPhone

Basta aprire l’indirizzo qui sopra nel browser (Safari su iPhone): trascrizione, correzione e proiezione funzionano tutte. Con il telefono in verticale, sopra si vede la proiezione e sotto la zona di correzione.

<img src="docs/img/phone-it.png" alt="Correzione sul telefono" width="300">

**Salvare e condividere un canto**: toccare **“Scarica il testo .txt”**. L’iPhone salva il file nell’app File, e lo si può anche mandare ad altri con WhatsApp, WeChat e simili. La volta dopo, in questa pagina, **“Apri file del canto…”** e si sceglie il file.

> Attenzione: il file creato con “Scarica HTML” si apre con un doppio clic sul computer, ma non su iPhone. Su iPhone conviene salvare e condividere il file .txt.

## Domande frequenti

**Serve internet?**
Per aprire la pagina sì. Per proiettare dove non c’è rete, scaricare prima [`docs/player.html`](docs/player.html) sul computer, aprirlo con il browser e trascinarci dentro il file .txt del canto. Oppure, in “Spartito”, toccare “Scarica HTML” per salvare il canto come pagina che si apre anche senza internet.

**Quale AI conviene usare?**
Va bene qualunque AI che accetti immagini, come ChatGPT, Claude o Gemini. Più il modello è recente e potente, meglio legge. In ogni caso conviene controllare il risultato in “Spartito” confrontandolo con l’originale.

**Come si cambia l’ordine delle parti?**
In “Spartito”, in cima al testo, c’è la riga “顺序:” (ordine). Lì si scrivono i nomi delle parti nell’ordine in cui si cantano, separati da spazi:

```
顺序: 主歌1 主歌2 副歌 副歌 副歌:末
```

`主歌` è la strofa, `副歌` il ritornello; `副歌:末` vuol dire solo l’ultima frase del ritornello. In “Spartito”, **“Come si scrive il file del canto”** spiega tutte le possibilità.

**Com’è fatto il file di un canto?**
Una riga “谱:” contiene la melodia di una frase, la riga “词:” sotto ne contiene il testo e “译:” la traduzione:

```
[主歌]
谱: [A]3 5 5 - | [A](3 2_ 1_) 1 - | [D]2 2 (3_ 2_) (1_ 6,_) | [E]5, - - - |
词: 耶和华眷顾，走向新时代，
译: Il Signore ci guida verso un tempo nuovo,
```

`[A]` è un accordo, `_` una croma, `,` abbassa di un’ottava, `( )` raggruppa le note cantate su una sola sillaba. Di solito non serve scriverlo a mano: lo fa l’AI.

## Per chi vuole contribuire

| Dove | A cosa serve |
|---|---|
| `docs/` | Il sito GitHub Pages: in Settings → Pages del repository scegliere il ramo `main` e la cartella `/docs` |
| `docs/player.html` | Il proiettore vuoto: tutte le funzioni stanno in questo file |
| `docs/index.html` | Pagina iniziale del sito: il proiettore con il canto di esempio, generata da `docs/demo-song.txt` (non modificarla a mano) |
| `docs/img/` | Le immagini di questo README |
| `prompts/` | Prompt di trascrizione per l’AI (cinese, italiano), ciascuno con tre esempi completi |
| `prompts/sync.py` | Riscrive i prompt dentro `docs/player.html` e rigenera `docs/index.html`; va eseguito dopo ogni modifica a prompt, proiettore o canto di esempio |
| `tools/build.py` | Impacchetta un canto `.txt` in un HTML autonomo: `python tools/build.py songs/*.txt --bg sfondo.jpg` |
| `tests/` | `score.js` confronta una trascrizione dell’AI con quella corretta; `check-example.js` verifica tempi e sillabe degli esempi nei prompt |

## Licenza

Il codice è distribuito con [licenza MIT](LICENSE): si può usare, modificare e ridistribuire liberamente. La licenza MIT vale solo per il codice, non per i testi e gli spartiti citati negli esempi (vedi sotto).

## Diritti d’autore

- Il canto di esempio della pagina iniziale, «主恢復的獨特» (n. 540), e le parti di «走向新时代» citate nei prompt, nella guida e nelle immagini servono solo a mostrare e spiegare l’uso dello strumento; i diritti su note e testi appartengono ai rispettivi autori ed editori.
- La traduzione italiana del canto di esempio e delle immagini, gli accordi nelle immagini, la terza strofa dell’esempio 540 nei prompt e l’esempio «哈利路亞» sono stati scritti da noi per mostrare il formato e non sono versioni ufficiali.
- Chi usa lo strumento per preparare e proiettare canti è responsabile di averne i diritti di uso e proiezione (per esempio una licenza CCLI della chiesa o il permesso dell’editore).
- Se sei titolare dei diritti e ritieni che qualcosa qui non vada bene, [apri una Issue](https://github.com/yiz-wu/jianpu-slides-online/issues): possiamo modificare o rimuovere i contenuti in qualsiasi momento.

## Segnalazioni

Problemi e suggerimenti sono benvenuti come [Issue](https://github.com/yiz-wu/jianpu-slides-online/issues).
