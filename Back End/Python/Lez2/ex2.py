""" Esercizio Python - Calcolo dell'utile o della perdita
Obiettivo: utilizzare le istruzioni condizionali if ed else per determinare se un'azienda ha realizzato un utile oppure una perdita.

Scrivere un programma in Python che chieda all'utente di inserire l'importo dei ricavi e dei costi di un'azienda, calcolando e visualizzando l'eventuale utile o perdita.
Richieste
1. Chiedere all'utente di digitare l'importo dei ricavi.
2. Chiedere all'utente di digitare l'importo dei costi.
3. Convertire i valori inseriti in numeri interi utilizzando la funzione int().
4. Confrontare i ricavi con i costi utilizzando le istruzioni if ed else:
   - Se i ricavi sono maggiori dei costi, calcolare l'utile come differenza tra ricavi e costi.
   - Altrimenti, calcolare la perdita come differenza tra costi e ricavi.
5. Memorizzare in una variabile il messaggio contenente il risultato, utilizzando la funzione str() per convertire l'importo in testo.
6. Visualizzare il messaggio utilizzando la funzione print().

Esempio di esecuzione 1 - Utile
Digita i ricavi: 15000
Digita i costi: 12000
Utile: 3000

Esempio di esecuzione 2 - Perdita
Digita i ricavi: 18000
Digita i costi: 22000
Perdita: 4000


Nota: si supponga che l'utente inserisca sempre numeri interi positivi e che i ricavi siano diversi dai costi. Non è quindi necessario gestire il caso di pareggio. """

ricavi = float(input("Digita i ricavi: "))
costi = float(input("Digita i costi: "))

if ricavi > costi:
    utile = ricavi - costi
    message = "Utile: " + str(round(utile, 2))
elif ricavi < costi:
      perdita = costi - ricavi
      message = "Perdita: " + str(round(perdita, 2))
else:
    message = "I ricavi e i costi sono uguali. Non c'è né utile né perdita."

print(message)