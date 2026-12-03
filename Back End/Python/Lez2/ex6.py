"""Esercizio Python – Accesso a un evento
Si vuole realizzare un programma Python che verifichi se una persona può partecipare a
un evento.
Si ipotizzi che, per poter accedere all&#39;evento, sia necessario soddisfare almeno una delle
seguenti condizioni:
 Avere un tampone negativo.
 Essere vaccinati.
Il programma dovrà:
1. Chiedere all&#39;utente se ha un tampone negativo (S/N).
2. Chiedere all&#39;utente se è vaccinato (S/N).
3. Verificare le risposte utilizzando l&#39;operatore logico or.
4. Visualizzare il messaggio &quot;Puoi partecipare all&#39;evento&quot; se almeno una delle due
condizioni è soddisfatta.
5. In caso contrario, visualizzare il messaggio &quot;NON PUOI partecipare all&#39;evento&quot;.
Risultati attesi
Tampone
negativo

Vaccinat
o

Partecipazione
consentita

S S SÌ
S N SÌ
N S SÌ
N N NO
Istruzioni: utilizzare le funzioni input() e print(), la struttura condizionale if...else e l&#39;operatore
logico or.
Si supponga che l&#39;utente inserisca sempre risposte valide, utilizzando le lettere S e N
maiuscole. """

tampone = input("Hai un tampone negativo? (S/N): ")
vaccinato = input("Sei vaccinato? (S/N): ")
if tampone == "S" or vaccinato == "S":
    print("Puoi partecipare all'evento")
else:
    print("NON PUOI partecipare all'evento")
