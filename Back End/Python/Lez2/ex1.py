""" Obiettivo: utilizzare le istruzioni condizionali if ed else per confrontare due numeri.

Scrivere un programma in Python che chieda all'utente di inserire due numeri interi diversi tra loro e visualizzi quale dei due è il maggiore.
Richieste
1. Chiedere all'utente di digitare il primo numero.
2. Chiedere all'utente di digitare il secondo numero.
3. Convertire i valori inseriti in numeri interi utilizzando la funzione int().
4. Confrontare i due numeri utilizzando le istruzioni if ed else.
5. Memorizzare in una variabile il messaggio contenente il numero maggiore.
6. Visualizzare il messaggio utilizzando la funzione print().

Esempio di esecuzione 1
Digita il primo numero: 25
Digita il secondo numero: 12
Il più grande è: 25


Esempio di esecuzione 2
Digita il primo numero: 8
Digita il secondo numero: 34
Il più grande è: 34


Nota: si supponga che l'utente inserisca sempre due numeri interi diversi. Non è quindi necessario gestire il caso in cui i due numeri siano uguali. """

num1 = int(input("Digita il primo numero: "))
num2 = int(input("Digita il secondo numero: "))

if num1 > num2:
    message = f"Il più grande è: {num1}"
else:
    message = f"Il più grande è: {num2}"

print(message)