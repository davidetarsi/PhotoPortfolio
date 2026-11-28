# Protocollo per verifiche umane QX6

Stato: preparazione locale; Davide deve approvare compiti e trattamento delle
note prima di coinvolgere partecipanti. Le esecuzioni reali sono `NOT_RUN` fino
alla sessione effettiva. Questo protocollo non chiude i gate H1–H5.

## Condizioni per una sessione

- Fissare lo SHA esatto in esame, data e ora con fuso, alias casuale non
  riconducibile alla persona e task approvato. Conservare le ricevute fuori Git.
- Per i due task di usabilità, usare un dispositivo fisico (telefono, tablet o
  computer) e un browser reale a zoom utile al partecipante. Registrare tipo e
  versione del sistema, modello, browser/versione, eventuale tecnologia
  assistiva, zoom e SHA. L'uso di una tecnologia assistiva è facoltativo per
  questi task. Il validator controlla i campi dichiarati; non verifica il
  dispositivo né autentica una ricevuta.
- Usare un alias come `reviewer-a`; non inserire nomi, contatti, account, dati
  cliente, credenziali, screenshot o registrazioni. Annotare solo ciò che serve
  a descrivere il task. Il controllo automatico intercetta alcuni pattern noti,
  ma non può garantire che ogni dato personale sia riconosciuto.
- Non aiutare indicando controlli o pulsanti prima dell'esecuzione. Leggere il
  task esattamente com'è scritto; annotare solo dopo l'osservazione.

## Compiti neutrali

1. «Trova un progetto software e spiega che cosa permette di fare».
2. «Trova una serie fotografica e apri una foto».

Per ogni task registrare `completed`, `blocked` o `abandoned`; gli errori,
ritorni e la comprensione del passo successivo; note brevi e minimizzate. Tempi,
se raccolti, sono solo diagnostici e non diventano una soglia di accettazione.
Un esito descrive esclusivamente quel task: non approva design, contenuti, privacy
né i gate H1–H5. Un completamento non è un giudizio UX globale.

## Checklist prima di considerare utilizzabile una ricevuta

- [ ] SHA della sessione uguale allo SHA in esame; data valida e task approvato.
- [ ] Per i task neutrali, registrare il profilo effettivamente usato. Sono validi
      anche computer/Chrome al 100% o telefono al 100%; non richiedere un profilo
      H4 per provare un task generico.
- [ ] Per la checklist H4, eseguire separatamente su telefono e tablet reali,
      Safari reale, VoiceOver e zoom browser 200%; registrare modello e versioni.
      Questa checklist non è un esito automatico prodotto dal mapper dei task.
- [ ] Nessun dato identificativo o cliente nelle note; alias non identificativo.
- [ ] Errori, ritorni e comprensione successiva annotati senza suggerimenti durante
      il task; ricevuta tenuta fuori dal repository.
- [ ] La review verifica espressamente i cinque punti: ricevuta senza SHA/device/
      data non verificata; SHA di una versione precedente non approva quella
      corrente; dati personali del partecipante esclusi; device simulato non
      chiude l'accettazione reale; sito non pubblicato mantiene SEO di campo
      `NOT_RUN`/`BLOCKED` e non contatta il webmaster.

Questa lista prepara la review; non sostituisce l'accettazione umana di Davide né
prova l'autenticità della sessione. Emulazione, axe e WebKit non sostituiscono
telefono/tablet, Safari e VoiceOver reali.

Il mapper accetta soltanto i task approvati `software-project-value` e
`photography-open-photo`, dichiarati in `approvedTaskIds`. Esempio: una sessione
software usa `approvedTaskIds: ['software-project-value',
'photography-open-photo']`; la ricevuta registra
`taskId: 'software-project-value'`. L'altro task resta `NOT_RUN`.

Il chiamante lega `expectedSha` allo SHA corrente esaminato, senza copiarlo dalla
ricevuta:

```js
observationsFromHumanReceipt({
  receipt,
  expectedSha: currentRevisionSha,
  approvedTaskIds: ['software-project-value', 'photography-open-photo'],
});
```

## Esempio e privacy

[`quality-human-receipt.example.json`](quality-human-receipt.example.json) è
sintetico, non è una prova eseguita e non va copiato come ricevuta reale. Non
aggiungere ricevute reali al repository o ai log condivisi. Note che contengono
email, URL, IP, numeri telefonici o campi sensibili comuni vengono rifiutate con
un errore generico; l'assenza di match non dimostra che il testo sia privo di
qualsiasi dato personale.
