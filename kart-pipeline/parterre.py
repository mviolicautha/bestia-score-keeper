"""
Il Parterre di Cortona, avanti e indietro: un bastone, con un giro di boa per parte. All'andata e al ritorno la strada è la stessa.
"""
NAME, AROUND, FAR = "Parterre", "Cortona", "le colline"
TITLE = "Il Parterre di Cortona, avanti e indietro: dove passa la pista e quanto è larga."
LAT0, LON0, SHIFT = 43.2717, 11.9936, (0.0, 0.0)
STICK, ROUTE = True, []
# Il viale dei Giardini Pubblici com'è su OpenStreetMap, da piazza Garibaldi (la Carbonaia) ai campi da tennis.
AXIS = [(-451, -260), (-430, -266.5), (-400, -267), (-375, -258), (-348.7, -243.5), (-333, -244.3), (-302.6, -247.3), (-284.5, -246.9), (-263.4, -239.4), (-242, -224.5), (-194.1, -211.5), (-146.3, -198.6),
        (-94.1, -185.6), (-66.3, -173.5), (-38.5, -142.4), (12.8, -94.9), (204.7, 51.1), (368.2, 177.3), (455.3, 230)]
# I giri di boa: centro, isola, bordo esterno. Alla Carbonaia è la rotonda con l'obelisco; quello davanti ai campi da tennis è inventato.
ROUNDS = [(-467.5, -240, 5, 16.5), (486, 240, 4.5, 16.5)]
LOOP = 10.8                               # a che distanza dal centro si gira
START = (-345, -243.7)
WIDE, TIGHT, WALK = 5.6, 5.0, 1.7
NEAR = 150
GRID, GX, GZ, SOFT = 20, (-700, 720), (-520, 520), 16
TREES, TRIES, LAWN = ((-570, 590), (-390, 370)), 160000, ((-580, 600), (-400, 380))
HILLS, HX, HZ = 170, (-7000, 4500), (-4500, 7000)
KINDS, MORE = {}, []
# I nomi che si usano in paese: sul viale, e attorno a ogni boa.
NAMES = ("Parterre", "Piazza Carbonaia", "Campi da tennis")
