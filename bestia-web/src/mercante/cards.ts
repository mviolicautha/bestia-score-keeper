/**
 * Le quaranta carte: parole del dialetto della Val di Chiana, con il loro significato.
 * Le figure (public/mercante, fatte con mercante-pipeline) sono originali: non riproducono quelle di
 * nessun mazzo in commercio. L'ordine conta: le partite salvate usano il numero della carta.
 */
export interface CardInfo {
  name: string;
  meaning: string;
}

const c = (name: string, meaning: string): CardInfo => ({ name, meaning });

export const CARDS: readonly CardInfo[] = [
  c("L'Ovo Bogliolo", "L'uovo marcio"),
  c("Secco Stronito", "Magro da far paura"),
  c("Appoioso", "Appiccicoso, che sta troppo addosso"),
  c("Le Pulezze", "Le cime di rapa"),
  c("La Guazza", "La rugiada del mattino"),
  c("Il Druscione", "Il manrovescio"),
  c("Pillottà", "Farcire la carne con gli odori"),
  c("A Trainoni", "In disordine, sparso in giro"),
  c("La Merolla", "La mollica del pane"),
  c("Il Ramaiolo", "Il mestolo"),
  c("I Pici", "Gli spaghettoni fatti a mano"),
  c("Lo Spertume", "Un posto isolato e selvaggio"),
  c("Il Boticone", "Chi brontola sempre"),
  c("La Mota", "Il fango"),
  c("Di Squincio", "Di traverso"),
  c("Allopiato", "Sfinito dalle chiacchiere"),
  c("La Cannella", "Il rubinetto, la fontanella"),
  c("La Ciaccia coi Friccioli", "La focaccia con i ciccioli"),
  c("La Lolla", "La pula del grano"),
  c("L'Acqua Turbola", "L'acqua torbida"),
  c("I Ciambellini", "I dolci di Pasqua a ciambella"),
  c("La Cingomma", "La gomma da masticare"),
  c("L'Aglione", "L'aglio gigante della Chiana"),
  c("La Bragia", "La brace"),
  c("La Stagna", "La latta, il bidone"),
  c("Il Tramelino", "Il rosmarino"),
  c("La Svizzerina", "L'hamburger"),
  c("La Sciolta", "Il mal di pancia che fa correre"),
  c("L'Orcellino", "Il culetto del pane"),
  c("I Gatti Attriccati", "I gatti che si azzuffano"),
  c("I Lenzoli", "Le lenzuola"),
  c("Spaglià", "Traboccare"),
  c("Bello Gadollo", "Ben pasciuto"),
  c("La Commenda", "La casa di riposo"),
  c("Piglià 'n collo", "Prendere in braccio"),
  c("La Papala", "Il berretto"),
  c("La Borraccina", "Il muschio del presepe"),
  c("I Pisciacani", "I denti di leone"),
  c("I Chiocchi", "Le botte, i tonfi"),
  c("Al Balzello", "Appostato ad aspettare"),
];
