""" Calcolo dello sconto con AND
Scrivere un programma in Python che chieda all'utente di inserire il totale da pagare e calcoli l'importo effettivo applicando le seguenti condizioni:
- Se il totale da pagare è maggiore di 100 euro e minore o uguale a 300 euro, applicare uno sconto del 10%.
- In tutti gli altri casi, non applicare alcuno sconto.
Al termine, il programma deve visualizzare il totale effettivo da pagare.

Utilizzare la struttura condizionale if e l'operatore logico and.
Esempi di esecuzione
Esempio 1 – Senza sconto
Inserisci il totale da pagare: 80
Totale effettivo da pagare: 80 euro


Esempio 2 – Con sconto
Inserisci il totale da pagare: 200
Totale effettivo da pagare: 180 euro


Esempio 3 – Senza sconto
Inserisci il totale da pagare: 400
Totale effettivo da pagare: 400 euro


Esempio 4 – Con sconto
Inserisci il totale da pagare: 300
Totale effettivo da pagare: 270 euro """

totale = float(input("Inserisci il totale da pagare: "))
if totale > 100 and totale <= 300:
    sconto = totale * 0.10
    totale_effettivo = totale - sconto
else:
    totale_effettivo = totale

print(f"Totale effettivo da pagare: {totale_effettivo} euro")
