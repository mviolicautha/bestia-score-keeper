/** Il colore di ogni bilia: le mezze hanno quello della piena con otto in meno. */
const SOLID = ["#f6efdd", "#f0b51d", "#1f4fb3", "#cf2b23", "#5a2c86", "#e9711c", "#17804a", "#7c1f24", "#17140f"];
export const BALL_COLORS: readonly string[] = Array.from({ length: 16 }, (_, n) => SOLID[n > 8 ? n - 8 : n]);
