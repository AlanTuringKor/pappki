// Name und Adresse der Seite. Trägst du hier deine eigene Domain ein, leitet die workers.dev-Adresse
// dorthin um, und Google sieht nur die Domain. Beispiel: "https://pappki.de" (ohne / am Ende)
export const SEITE = {
  name: "PappKI",
  adresse: "",
};

// Hier trägst du deine Angaben ein. Sie erscheinen im Impressum und in der Datenschutzerklärung.
// Nur den Text zwischen den Anführungszeichen ändern.
export const BETREIBER = {
  name: "Mingi Hong",      // z. B. "Max Mustermann"
  strasse: "private Strasse 67",   // z. B. "Musterstraße 1"
  ort: "99999 Wunderland",       // z. B. "10115 Berlin"
  land: "Deutschland",
  email: "mingihongkim@gmail.com",     // z. B. "kontakt@deine-domain.de"
};

// Hier schaltest du Funktionen an (true) oder aus (false).
export const FUNKTIONEN = {
  bild: true,
  zeichnung: true,
  stimme: true,
  uebungsfragen: true, // Fragen vom Haus, wenn gerade niemand fragt
};

export const MINDESTALTER = 16;

// Preise in Credits.
export const PREISE = { text: 1, image: 2, voice: 2, draw: 3 };

// So viele Sekunden kann man sich im Profi-Modus einmal pro Zeichnung dazunehmen. 0 schaltet es ab.
export const MEHRZEIT = 180;

// So viele Credits bekommt jedes neue Konto. 10 reichen, um alles einmal auszuprobieren: jede Antwortart, einen Super-Like und eine Nachfrage.
export const STARTCREDITS = 10;

// Denkzeit: Sekunden für normale Antworten, Sekunden für Zeichnungen, Aufpreis in Credits.
export const DENKZEIT = [
  { name: "Blitz", sek: 30, zeichnen: 150, plus: 0 },
  { name: "Normal", sek: 60, zeichnen: 200, plus: 0 },
  { name: "Gründlich", sek: 120, zeichnen: 260, plus: 1 },
  { name: "Sehr gründlich", sek: 180, zeichnen: 320, plus: 1 },
  { name: "Maximal", sek: 300, zeichnen: 400, plus: 2 },
];
