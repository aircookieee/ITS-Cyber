voto = input("Digita il voto: ")
if int(voto) <= 4:
    print("Bocciato")
elif int(voto) == 5:
    print("Rimandato")
else:
    print("Promosso")
