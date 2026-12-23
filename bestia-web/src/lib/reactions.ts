/**
 * Le reazioni che un giocatore può fare dal telefono: il suo personaggio le mima al tavolo 3D.
 * `gesture` è il gesto del personaggio (vedi GESTURES in components/tavolo3d/poses.ts).
 */
export const REACTIONS = [
  { id: "saluta", label: "Saluta", emoji: "👋", gesture: "Stand_Wave_and_Sit_Down" },
  { id: "applaudi", label: "Applaudi", emoji: "👏", gesture: "Sitting_Clap" },
  { id: "pollice", label: "Bravo", emoji: "👍", gesture: "Sit_Thumbs_Up_Right" },
  { id: "esulta", label: "Esulta", emoji: "🙌", gesture: "Sit_Cheer_with_Left_Hand" },
  { id: "pugno", label: "Sì!", emoji: "✊", gesture: "Seated_Fist_Pump" },
  { id: "in-piedi", label: "In piedi!", emoji: "🎉", gesture: "Stand_Cheer_and_Sit_Down" },
  { id: "no", label: "No no", emoji: "☝️", gesture: "Sit_Finger_Wag_No" },
  { id: "disperato", label: "Disperati", emoji: "😱", gesture: "Sit_Hands_on_Head_Lean_Back" },
  { id: "urla", label: "Urla", emoji: "📣", gesture: "Sit_Shout_Hands_on_Mouth" },
  { id: "scenata", label: "Scenata", emoji: "🤬", gesture: "Angry_To_Tantrum_Sit" },
  { id: "offeso", label: "Offeso", emoji: "😤", gesture: "Sit_on_Chair_Arms_Crossed" },
  { id: "schiva", label: "Riparati", emoji: "🙈", gesture: "Sit_Dodge" },
  { id: "bevi", label: "Bevi", emoji: "🥃", gesture: "Sit_and_Drink" },
  { id: "dormi", label: "Dormi", emoji: "😴", gesture: "Sit_and_Doze_Off" },
  { id: "chiacchiera", label: "Chiacchiera", emoji: "💬", gesture: "Sitting_Answering_Questions" },
] as const;

export type ReactionId = (typeof REACTIONS)[number]["id"];
export const isReaction = (id: unknown): id is ReactionId => REACTIONS.some((r) => r.id === id);
