""" Esercizio Python – Stato fisico dell'acqua
Obiettivo: utilizzare le istruzioni condizionali if, elif ed else per gestire più condizioni.

Scrivere un programma in Python che chieda all'utente di inserire una temperatura espressa in gradi Celsius (°C) e visualizzi lo stato fisico dell'acqua a quella temperatura.
Richieste
1. Chiedere all'utente di digitare la temperatura.
2. Convertire il valore inserito in un numero.
3. Determinare lo stato fisico dell'acqua secondo le seguenti condizioni semplificate:
   - Temperatura minore o uguale a 0 °C: stato solido.
   - Temperatura maggiore di 0 °C e minore di 100 °C: stato liquido.
   - Temperatura maggiore o uguale a 100 °C: stato gassoso.
4. Memorizzare in una variabile il messaggio corrispondente.
5. Visualizzare il messaggio utilizzando la funzione print().
Esempio di esecuzione 1
Digita la temperatura: -5
L'acqua è allo stato solido.


Esempio di esecuzione 2
Digita la temperatura: 25
L'acqua è allo stato liquido.


Esempio di esecuzione 3
Digita la temperatura: 120
L'acqua è allo stato gassoso.


Nota: per semplicità, si considera la pressione atmosferica standard e non si gestisce la coesistenza di più stati fisici alle temperature di fusione ed ebollizione. """

temperature = float(input("Digita la temperatura: "))

if temperature <= 0:
    message = "L'acqua è allo stato solido."
elif 0 < temperature < 100:
    message = "L'acqua è allo stato liquido."
else:
    message = "L'acqua è allo stato gassoso."

print(message)