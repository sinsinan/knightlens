export interface OpeningEntry {
  eco: string;
  name: string;
}

/**
 * Compact ECO opening book keyed by space-separated SAN plies.
 */
export const OPENINGS_BOOK: Record<string, OpeningEntry> = {
  'e4': { eco: 'B00', name: "King's Pawn Opening" },
  'd4': { eco: 'A40', name: "Queen's Pawn Opening" },
  'c4': { eco: 'A10', name: 'English Opening' },
  'Nf3': { eco: 'A06', name: 'Réti Opening' },
  // French Defense
  'e4 e6': { eco: 'C00', name: 'French Defense' },
  'e4 e6 d4': { eco: 'C00', name: 'French Defense: Normal Variation' },
  'e4 e6 d4 d5': { eco: 'C00', name: 'French Defense' },
  'e4 e6 d4 d5 Nc3': { eco: 'C10', name: 'French Defense: Paulsen Variation' },
  'e4 e6 d4 d5 Nd2': { eco: 'C03', name: 'French Defense: Tarrasch Variation' },
  'e4 e6 d4 d5 e5': { eco: 'C02', name: 'French Defense: Advance Variation' },
  'e4 e6 d4 d5 exd5': { eco: 'C01', name: 'French Defense: Exchange Variation' },
  'e4 e6 d4 d5 exd5 exd5': { eco: 'C01', name: 'French Defense: Exchange Variation' },
  'e4 e6 d4 d5 e5 c5': { eco: 'C02', name: 'French Defense: Advance Variation' },
  'e4 e6 d4 d5 Nc3 Bb4': { eco: 'C15', name: 'French Defense: Winawer Variation' },
  'e4 e6 d4 d5 Nc3 Nf6': { eco: 'C11', name: 'French Defense: Classical Variation' },
  // Open Games
  'e4 e5': { eco: 'C20', name: "King's Pawn Game" },
  'e4 e5 Nf3': { eco: 'C40', name: "King's Knight Opening" },
  'e4 e5 Nf3 Nc6': { eco: 'C44', name: "King's Knight Opening" },
  'e4 e5 Nf3 Nc6 Bb5': { eco: 'C60', name: 'Ruy Lopez' },
  'e4 e5 Nf3 Nc6 Bb5 a6': { eco: 'C70', name: 'Ruy Lopez: Morphy Defense' },
  'e4 e5 Nf3 Nc6 Bc4': { eco: 'C50', name: 'Italian Game' },
  'e4 e5 Nf3 Nc6 Bc4 Bc5': { eco: 'C50', name: 'Italian Game: Giuoco Piano' },
  'e4 e5 Nf3 Nc6 Bc4 Nf6': { eco: 'C55', name: 'Italian Game: Two Knights Defense' },
  'e4 e5 Nf3 Nc6 d4': { eco: 'C45', name: 'Scotch Game' },
  'e4 e5 Nf3 Nf6': { eco: 'C42', name: "Petrov's Defense" },
  'e4 e5 Bc4': { eco: 'C23', name: "Bishop's Opening" },
  'e4 e5 Nc3': { eco: 'C25', name: 'Vienna Game' },
  'e4 e5 f4': { eco: 'C30', name: "King's Gambit" },
  // Sicilian
  'e4 c5': { eco: 'B20', name: 'Sicilian Defense' },
  'e4 c5 Nf3': { eco: 'B27', name: 'Sicilian Defense' },
  'e4 c5 Nf3 d6': { eco: 'B50', name: 'Sicilian Defense' },
  'e4 c5 Nf3 d6 d4': { eco: 'B54', name: 'Sicilian Defense: Open' },
  'e4 c5 Nf3 d6 d4 cxd4': { eco: 'B54', name: 'Sicilian Defense: Open' },
  'e4 c5 Nf3 d6 d4 cxd4 Nxd4': { eco: 'B54', name: 'Sicilian Defense: Open' },
  'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6': { eco: 'B90', name: 'Sicilian Defense: Najdorf' },
  'e4 c5 Nf3 Nc6': { eco: 'B30', name: 'Sicilian Defense: Old Sicilian' },
  'e4 c5 Nf3 e6': { eco: 'B40', name: 'Sicilian Defense: French Variation' },
  'e4 c5 c3': { eco: 'B22', name: 'Sicilian Defense: Alapin Variation' },
  // Caro-Kann & Pirc & Scandinavian
  'e4 c6': { eco: 'B10', name: 'Caro-Kann Defense' },
  'e4 c6 d4': { eco: 'B12', name: 'Caro-Kann Defense' },
  'e4 c6 d4 d5': { eco: 'B12', name: 'Caro-Kann Defense' },
  'e4 c6 d4 d5 Nc3': { eco: 'B15', name: 'Caro-Kann Defense' },
  'e4 c6 d4 d5 e5': { eco: 'B12', name: 'Caro-Kann Defense: Advance Variation' },
  'e4 c6 d4 d5 exd5 cxd5': { eco: 'B13', name: 'Caro-Kann Defense: Exchange Variation' },
  'e4 d5': { eco: 'B01', name: 'Scandinavian Defense' },
  'e4 d5 exd5 Qxd5': { eco: 'B01', name: 'Scandinavian Defense: Mieses-Kotroc' },
  'e4 d6': { eco: 'B07', name: 'Pirc Defense' },
  'e4 d6 d4 Nf6 Nc3': { eco: 'B07', name: 'Pirc Defense' },
  'e4 Nf6': { eco: 'B02', name: "Alekhine's Defense" },
  // Queen's Pawn
  'd4 d5': { eco: 'D00', name: "Queen's Pawn Game" },
  'd4 d5 c4': { eco: 'D06', name: "Queen's Gambit" },
  'd4 d5 c4 e6': { eco: 'D30', name: "Queen's Gambit Declined" },
  'd4 d5 c4 c6': { eco: 'D10', name: 'Slav Defense' },
  'd4 d5 c4 dxc4': { eco: 'D20', name: "Queen's Gambit Accepted" },
  'd4 d5 Bf4': { eco: 'D00', name: 'London System' },
  'd4 d5 Nf3 Nf6 Bf4': { eco: 'D02', name: 'London System' },
  'd4 Nf6': { eco: 'A45', name: 'Indian Defense' },
  'd4 Nf6 c4': { eco: 'A50', name: 'Indian Defense' },
  'd4 Nf6 c4 g6': { eco: 'E60', name: "King's Indian Defense" },
  'd4 Nf6 c4 e6': { eco: 'E00', name: 'Indian Defense' },
  'd4 Nf6 c4 e6 Nc3 Bb4': { eco: 'E20', name: 'Nimzo-Indian Defense' },
  'd4 Nf6 c4 e6 Nf3 b6': { eco: 'E12', name: "Queen's Indian Defense" },
  'd4 f5': { eco: 'A80', name: 'Dutch Defense' },
  'c4 e5': { eco: 'A20', name: 'English Opening: Reversed Sicilian' },
  'c4 c5': { eco: 'A30', name: 'English Opening: Symmetrical' },
};

export function lookupOpeningPrefix(sanHistory: string[]): {
  bookPlyCount: number;
  eco?: string;
  name?: string;
} {
  let bookPlyCount = 0;
  let eco: string | undefined;
  let name: string | undefined;

  const limit = Math.min(sanHistory.length, 16);
  for (let i = 1; i <= limit; i++) {
    const key = sanHistory.slice(0, i).join(' ');
    const hit = OPENINGS_BOOK[key];
    if (hit) {
      bookPlyCount = i;
      eco = hit.eco;
      name = hit.name;
    }
  }
  return { bookPlyCount, eco, name };
}

export function formatOpeningFromUrl(url: string): string {
  if (!url) return '';
  const slug = url.split('/openings/')[1];
  if (!slug) return '';
  return decodeURIComponent(slug).replace(/-/g, ' ');
}
