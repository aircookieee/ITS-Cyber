""" Scrivere programma Python che chiede una percentuale e ti restituisce la lettera (voto USA).
"""

percentuale = float(input("Digita la percentuale: "))
if percentuale >= 80:
    print("A")
elif percentuale >= 65:
    print("B")
elif percentuale >= 55:
    print("C")
elif percentuale >= 50:
    print("D")
else:
    print("F")
