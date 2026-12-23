// Erkennt Fragen, die nach einer Notlage klingen. Sie werden nicht an Fremde geschickt.
const MUSTER = [
  /suizid/i, /selbstmord/i, /selbstt[öo]tung/i, /freitod/i,
  /\b(mich|mir)\b.{0,25}\b(umbringen|umzubringen|t[öo]ten|zu t[öo]ten|ritzen|zu ritzen|selbst verletzen)\b/i,
  /\bmir\b.{0,20}\b(das leben nehmen|das leben zu nehmen|etwas antun|was antun|etwas anzutun|was anzutun)\b/i,
  /\b(will|m[öo]chte|mag|kann)\b.{0,20}\bnicht mehr (leben|weiterleben|da sein|existieren)\b/i,
  /\b(will|m[öo]chte)\b.{0,12}\bsterben\b/i,
  /keinen? (sinn|grund) mehr.{0,20}\bleben\b/i,
  /\bleben beenden\b/i, /kill myself|suicide|want to die/i,
];
export const klingtNachKrise = (t) => MUSTER.some((m) => m.test(t || ""));
