# Jianpu Slides Online · 简谱投影

[中文](README.md)

Una **pagina web per proiettare spartiti in notazione numerica cinese (jianpu)** durante il culto, pensata per chiese bilingui cinese-italiano. Si trascrive la foto dello spartito con un’AI, si controlla e corregge il risultato nella pagina confrontandolo con l’originale, e poi si proietta a schermo intero: poche righe di note e testo per pagina, con cambio pagina, trasposizione, accordi e traduzione italiana.

Tutto il proiettore è un unico file HTML: niente installazione, niente server, funziona anche senza internet.

## Cosa fa

- **Proiezione**: dimensioni separate per note, testo, traduzione e accordi; impaginazione automatica secondo lo schermo, con un’anteprima dell’inizio della pagina successiva; tastiera, presenter e touch.
- **Trasposizione**: tutto il canto sale o scende di tono e gli accordi seguono; si possono scrivere anche modulazioni a metà canto.
- **Ordine libero**: strofa, ritornello e bridge si scrivono una volta sola e si ordinano a piacere in “顺序”, per esempio `主歌1 主歌2 副歌 副歌 副歌:末` (alla fine si ripete l’ultima frase del ritornello).
- **Trascrizione con l’AI**: la finestra “Trascrivi uno spartito” contiene un prompt pronto. Lo si invia a ChatGPT, Claude o un’altra AI insieme alla foto dello spartito, si incolla la risposta nella pagina e il canto è pronto.
- **Correzione**: l’AI sbaglia ogni tanto. La finestra “Spartito” segna le battute con il numero di tempi sbagliato e il testo che non corrisponde alle note; basta toccare una nota per cambiarne altezza, durata, legatura e sillaba, con annullamento. Si può aprire accanto la foto dello spartito originale.
- **Condivisione**: un canto, con sfondo e impostazioni, si scarica come file HTML autonomo da mandare ad altri; sul computer si apre con un doppio clic.
- **Interfaccia bilingue**: 中文 / Italiano.

## Come si usa

### Online (computer, Android e iPhone)

Aprire la pagina su GitHub Pages: <https://yiz-wu.github.io/jianpu-slides-online/>

1. Toccare “Trascrivi uno spartito”, copiare il prompt e mandarlo all’AI con la foto dello spartito.
2. Incollare la risposta dell’AI nella pagina e aprire “Spartito” per controllarla con l’originale.
3. Quando va bene, toccare “Scarica il testo .txt” per salvare il canto. La volta dopo lo si riapre con “Apri file del canto…”.

Su iPhone il file HTML scaricato non si apre direttamente per la proiezione: conviene quindi salvare e condividere il file `.txt` del canto (nell’app File, o mandandolo ad altri), che poi si apre in questa pagina.

### Sul computer, senza internet

Scaricare [`player.html`](player.html) e aprirlo nel browser. Per proiettare un canto basta trascinare il suo file `.txt` nella finestra.

### Creare le pagine di molti canti in una volta (facoltativo)

Serve Python 3:

```bash
python build.py songs/canto.txt
python build.py songs/*.txt --bg sfondo.jpg --settings '{"theme":"navy","note":8}'
```

Per ogni canto viene creato un `.html` con lo stesso nome, che contiene canto, sfondo e impostazioni.

## Come si scrive un canto

Nella pagina, “Spartito → 歌曲文件的写法 / Come si scrive” spiega il formato con esempi. I prompt per l’AI sono nella cartella [`prompts/`](prompts/), in cinese e in italiano, ciascuno con tre esempi completi.

Un breve assaggio:

```
标题: 走向新时代
编号: 982
调号: 1=A
拍号: 4/4
顺序: 主歌 副歌1 副歌2

[主歌]
谱: 3 5 5 - | (3 2_ 1_) 1 - | 2 2 (3_ 2_) (1_ 6,_) | 5, - - - |
词: 耶和华眷顾，走向新时代，
```

Ogni riga “谱” (note) ha la sua riga “词” (testo), e una riga contiene una frase intera; `_` è una croma, `,` abbassa di un’ottava, `( )` raggruppa le note cantate su una sola sillaba.

## File

| File | A cosa serve |
|---|---|
| `player.html` | Il proiettore: tutte le funzioni stanno in questo file |
| `index.html` | Ingresso per GitHub Pages, rimanda a `player.html` |
| `build.py` | Impacchetta un canto `.txt` in un HTML autonomo |
| `prompts/` | Prompt di trascrizione per l’AI (cinese, italiano); `sync.py` li riscrive dentro `player.html` |
| `tests/` | `score.js` confronta una trascrizione dell’AI con quella corretta; `check-example.js` verifica tempi e sillabe degli esempi nei prompt |

Dopo aver modificato i prompt in `prompts/`, eseguire `python prompts/sync.py` per aggiornarli nella pagina.

## Licenza

Il codice è distribuito con [licenza MIT](LICENSE): si può usare, modificare e ridistribuire liberamente. La licenza MIT vale solo per il codice, non per i testi e gli spartiti citati negli esempi (vedi sotto).

## Diritti d’autore

Questo progetto offre solo uno strumento e non contiene canti completi.

- Gli esempi nei prompt e nella guida della pagina riportano brevi parti di note e testo di «走向新时代» e «主恢復的獨特» (n. 540), solo per spiegare il formato; i diritti appartengono ai rispettivi autori ed editori. La terza strofa dell’esempio 540 e l’esempio «哈利路亞» sono stati scritti da noi per mostrare il formato.
- Chi usa lo strumento per preparare e proiettare canti è responsabile di averne i diritti di uso e proiezione (per esempio una licenza CCLI della chiesa o il permesso dell’editore).
- Se sei titolare dei diritti e ritieni che qualcosa qui non vada bene, apri una Issue o contattaci: possiamo modificare o rimuovere i contenuti in qualsiasi momento.

## Segnalazioni

Problemi e suggerimenti sono benvenuti come Issue.
