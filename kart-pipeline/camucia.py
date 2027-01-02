"""Il giro di Camucia: quello che pista.py e dintorni.py devono sapere del posto."""
NAME, AROUND, FAR = "Camucia", "Camucia", "Cortona sulla collina"
LAT0, LON0 = 43.2575, 11.9735
SHIFT = (215.0, -290.0)
# I vertici del giro (metri da LAT0, LON0) con il raggio della curva: gli stessi incroci di OpenStreetMap.
ROUTE = [
    (279, -145.6, 11), (339.3, -176, 60), (374.1, -199.9, 80), (422.2, -236, 25), (372.2, -277.7, 90), (325.7, -320.5, 90), (275.4, -367.8, 80),
    (247.5, -402.7, 80), (230, -430, 60), (220.5, -448, 15), (87, -438, 60), (65, -435.5, 13), (43.5, -369.8, 80), (11.5, -301, 60), (3.8, -262, 80),
    (-2.5, -200.5, 10.5), (29.9, -226, 60), (109.2, -283.7, 90), (140.4, -305.2, 9.5), (177.4, -262.1, 80), (248.2, -179.9, 90),
]
START = (316, -164)                       # il traguardo
ROUNDS = [(424, -233.8, 9.6, 21.5), (221.2, -456.2, 2.6, 9.5)]   # rotatorie: centro, isola, bordo esterno
WIDE, TIGHT, WALK = 6.2, 4.3, 1.7         # mezza carreggiata: quanto si vuole, il minimo, e il marciapiede che resta
NEAR = 150                                # fin dove le case si disegnano una per una
GRID, GX, GZ = 20, (-420, 440), (-420, 400)
TREES, LAWN = ((-60, 490), (-520, -95)), ((-280, 280), (-240, 200))      # dove si cercano alberi (da LAT0, LON0) e prati (dal centro)
HILLS, HX, HZ = 170, (-4200, 5000), (-6000, 3000)
# Negozi che su OpenStreetMap non hanno il nome: se ne sa solo il genere.
KINDS = {"pastry": "Pasticceria", "bakery": "Panificio", "shoes": "Calzature"}
# Negozi trovati in elenchi pubblici e foto, con il civico: metri dal traguardo e dalla mezzeria contati sui civici vicini di OpenStreetMap.
MORE = [
    ("Original Marines", "clothes", 464, 11), ("Rovy Beauty Salon", "beauty", 448, 11), ("Sartoria Silvia", "sewing", 510, -10.5),  # viale Regina Elena 14, 8, 35
    ("Nuccio Hair Stylist", "hairdresser", 1040, 11), ("Alessi", "houseware", 1147, -12),                                       # via XXV Aprile 12/A, 55
    ("La Parrucchieria", "hairdresser", 1172, -11.7), ("Best 4 You", "hairdresser", 142, 24),                                   # via Sandrelli 13, viale Gramsci 65/B
    ("Simone Del Principe", "hairdresser", 352, 10),                                                                            # accanto alla Banca Popolare
]
