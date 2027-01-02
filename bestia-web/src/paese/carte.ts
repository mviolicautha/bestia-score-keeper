/**
 * Dove sono nascoste le quaranta carte del mazzo, in metri. Scelte a caso una volta per tutte: a pochi passi da un marciapiede,
 * lontane tra loro e sempre raggiungibili a piedi (lo controlla paese.test.ts). Il seme e il numero vengono dal posto in lista.
 */
export const CARDS: readonly (readonly [number, number])[] = [
  [-152, 232], [-368, 201], [-928, -5], [-381, -157], [-151, 24], [-480, -140], [-356, -49], [-575, 64], [-780, -1], [-558, 305],
  [-193, -224], [-635, -109], [-623, 228], [-255, 127], [-497, 149], [-173, 446], [-233, 364], [-681, -393], [-819, 250], [-772, 141],
  [-453, 246], [-32, -209], [-116, 113], [-359, 335], [-458, -30], [108, -121], [-50, 200], [-64, -82], [-285, -128], [-234, -339],
  [-487, -384], [-668, 348], [-907, -156], [-437, 71], [68, -29], [-765, -126], [-41, 49], [-254, 259], [-563, -36], [-36, -316],
];
export const SUITS = ["denari", "coppe", "spade", "bastoni"] as const;
const NAMES = ["Asso", "Due", "Tre", "Quattro", "Cinque", "Sei", "Sette", "Fante", "Cavallo", "Re"];
export const cardOf = (i: number) => ({ suit: SUITS[Math.floor(i / 10)], rank: (i % 10) + 1, name: `${NAMES[i % 10]} di ${SUITS[Math.floor(i / 10)]}` });
