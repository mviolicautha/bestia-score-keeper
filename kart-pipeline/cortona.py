"""
Il giro di Cortona: giù da piazza Garibaldi per via Nazionale, piazza della Repubblica, via Guelfa fino a porta Sant'Agostino,
poi fuori dalle mura e su per via Gioco del Pallone fino al monumento a Garibaldi. Quaranta metri di dislivello, tutti veri.
"""
NAME, AROUND, FAR = "Cortona", "Cortona", "Camucia nella piana"
LAT0, LON0 = 43.2740, 11.9870
SHIFT = (-92.0, 12.0)
ROUTE = [
    (35, -24.5, 70), (-7, -42, 90), (-41, -53, 80), (-72, -62.5, 60), (-98, -78, 50), (-126, -99.5, 14), (-149.5, -104.5, 9.5),     # via Nazionale, piazza della Repubblica
    (-160, -78, 80), (-169, -53, 90), (-182, -23, 90), (-196, 7, 90), (-221, 55, 90), (-241, 87, 60),                               # via Guelfa
    (-258, 115, 10), (-221, 134, 10), (-196, 106, 40), (-174, 85, 60),                                                            # fuori dalla porta, attorno allo spigolo delle mura
    (-141, 62, 60), (-115, 44, 60), (-87, 31, 60), (-48, 21.5, 80), (3.5, 12.6, 80), (35, 6, 60),                                   # via Gioco del Pallone
    (56, 4, 9), (56, 30, 10.5), (78, 30, 10.5), (78, -15, 11),                                                                      # attorno al monumento
]
START = (-8, -42)
ROUNDS = []
WIDE, TIGHT, WALK = 5.2, 3.9, 0.5         # strade di quattro o cinque metri: qui si allargano quanto basta per sorpassarsi
NEAR = 100
# Una piazza in piano che il modello del terreno vede in costa: centro, raggio, e dove leggere la quota.
FLAT = [((66.5, 17), 21, (68, 2))]
GRID, GX, GZ = 5, (-245, 245), (-195, 195)
TREES, LAWN = ((-330, 150), (-180, 200)), ((-240, 240), (-192, 192))
HILLS, HX, HZ = 190, (-5600, 5500), (-4200, 7000)
LAKE = (257.5, (95, 172), (6000, 30000))  # il Trasimeno: quota, tra che direzioni (gradi da nord), a che distanza
SQUARES = [("Piazza della Repubblica", (-136, -101), 19), ("Piazza Garibaldi", (66.5, 14), 30)]   # dove il nome è della piazza, non della via
KINDS = {}
# Case attaccate una all'altra: invece di arretrarne una si spinge indietro tutta la fila, di quanto serve (metri liberi oltre la pista).
PACKED = 0.55
WALLED = True                             # le mura di OpenStreetMap contano come le case
# Il Comune con la torre e la scalinata, e la loggetta: li disegna la scena, con la facciata vera.
SKIP = ("712588704", "712588885", "712588734", "712588907", "123455100", "712589441", "712589202")
PAVED = {"pedestrian": 4, "footway": 2}
MORE = []
