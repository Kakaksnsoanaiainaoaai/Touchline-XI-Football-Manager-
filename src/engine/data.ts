import { LALIGA_CLUBS } from './leagues/laLiga';
import { PREMIER_LEAGUE_CLUBS } from './leagues/premierLeague';
import type { LeagueConfig, RealClubSeed, RealPlayerSeed } from './leagues/types';
import { generateInitialRelationships } from './squadIntel';
import {
  applyPresetToTactics,
  FORMATIONS,
  getDefaultRoleForSlot,
  pickBestLineup,
  resolveClubLeadershipAndSetPieces,
} from './tactics';
import type {
  Club,
  DetailedPlayerRole,
  LeagueId,
  Player,
  Position,
  TransferListing,
} from './types';

export const LEAGUES: Record<LeagueId, LeagueConfig> = {
  'premier-league': {
    id: 'premier-league',
    name: 'Premier League',
    country: 'Inggris',
    subtitle: '20 Klub Kasta Tertinggi Inggris · 38 Pekan',
    clubs: PREMIER_LEAGUE_CLUBS,
  },
  laliga: {
    id: 'laliga',
    name: 'LaLiga',
    country: 'Spanyol',
    subtitle: '20 Klub Divisi Utama Spanyol · 38 Pekan',
    clubs: LALIGA_CLUBS,
  },
};

function createRng(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const FIRST_NAMES = [
  'Mateo', 'Lucas', 'Thiago', 'Gabriel', 'Santi', 'Hugo', 'Julian', 'Marco',
  'Liam', 'Noah', 'Oliver', 'Ethan', 'Mason', 'Kieran', 'Callum', 'Owen',
  'Kenji', 'Haruto', 'Sora', 'Minho', 'Tariq', 'Zayd', 'Kofi', 'Sadio',
  'Luka', 'Nikola', 'Stefan', 'Dario', 'Enzo', 'Bruno', 'Rafael', 'Tomas',
  'Diego', 'Pablo', 'Raul', 'Carlos', 'Viktor', 'Kasper', 'Sander', 'Matteo',
];

const LAST_NAMES = [
  'Silva', 'Costa', 'Mendes', 'Alvarez', 'Navarro', 'Romero', 'Torres', 'Morales',
  'Sterling', 'Walker', 'Bennett', 'Fletcher', 'Ward', 'Palmer', 'Hayes', 'Brooks',
  'Tanaka', 'Sato', 'Park', 'Mansour', 'Diallo', 'Mensah', 'Kovacic', 'Petrovic',
  'Moretti', 'Conti', 'Ricci', 'Weber', 'Keller', 'Vargas', 'Rojas', 'Diaz',
  'Lindqvist', 'Sorensen', 'Bakker', 'Vermeer', 'Jansen', 'Moreau', 'Lefevre', 'Roux',
];

const NATIONALITIES = [
  'ENG', 'ESP', 'FRA', 'BRA', 'ARG', 'POR', 'GER', 'NED', 'ITA', 'BEL', 'JPN', 'COL', 'URU', 'CRO',
];

const GLOBAL_MARKET_STARS: Array<{
  seed: RealPlayerSeed;
  club: string;
  isFreeAgent?: boolean;
}> = [
  { seed: ['Mike Maignan', 'GK', 86, 30, 'FRA'], club: 'AC Milan' },
  { seed: ['Diogo Costa', 'GK', 84, 26, 'POR'], club: 'FC Porto' },
  { seed: ['Lucas Chevalier', 'GK', 81, 24, 'FRA'], club: 'PSG' },
  { seed: ['Achraf Hakimi', 'DEF', 86, 27, 'MAR'], club: 'PSG' },
  { seed: ['Alessandro Bastoni', 'DEF', 86, 26, 'ITA'], club: 'Inter Milan' },
  { seed: ['Theo Hernández', 'DEF', 84, 28, 'FRA'], club: 'Al-Hilal' },
  { seed: ['Jonathan Tah', 'DEF', 83, 30, 'GER'], club: 'Bayern Munich' },
  { seed: ['António Silva', 'DEF', 81, 22, 'POR'], club: 'Benfica' },
  { seed: ['Nuno Mendes', 'DEF', 84, 23, 'POR'], club: 'PSG' },
  { seed: ['Jamal Musiala', 'MID', 87, 23, 'GER'], club: 'Bayern Munich' },
  { seed: ['Florian Wirtz', 'MID', 87, 22, 'GER'], club: 'Bayer Leverkusen' },
  { seed: ['Nicolò Barella', 'MID', 86, 29, 'ITA'], club: 'Inter Milan' },
  { seed: ['João Neves', 'MID', 83, 21, 'POR'], club: 'PSG' },
  { seed: ['Joshua Kimmich', 'MID', 85, 31, 'GER'], club: 'Bayern Munich' },
  { seed: ['Tijjani Reijnders', 'MID', 82, 27, 'NED'], club: 'AC Milan' },
  { seed: ['Kenan Yıldız', 'FWD', 81, 20, 'TUR'], club: 'Juventus' },
  { seed: ['Lautaro Martínez', 'FWD', 87, 28, 'ARG'], club: 'Inter Milan' },
  { seed: ['Rafael Leão', 'FWD', 85, 26, 'POR'], club: 'AC Milan' },
  { seed: ['Victor Osimhen', 'FWD', 85, 27, 'NGA'], club: 'Galatasaray' },
  { seed: ['Jonathan David', 'FWD', 82, 26, 'CAN'], club: 'Bebas Transfer', isFreeAgent: true },
  { seed: ['Désiré Doué', 'FWD', 82, 20, 'FRA'], club: 'PSG' },
  { seed: ['Karim Adeyemi', 'FWD', 80, 24, 'GER'], club: 'Borussia Dortmund' },
];

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

function buildAttributes(position: Position, ovr: number, rng: () => number) {
  const spread = () => Math.round(rng() * 8 - 4);
  if (position === 'GK') {
    return {
      pac: clamp(ovr - 14 + spread(), 42, 88),
      sho: clamp(ovr - 18 + spread(), 36, 85),
      pas: clamp(ovr - 6 + spread(), 50, 88),
      dri: clamp(ovr - 10 + spread(), 46, 86),
      def: clamp(ovr + 3 + spread(), 56, 94),
      phy: clamp(ovr + 2 + spread(), 56, 93),
    };
  }
  if (position === 'DEF') {
    return {
      pac: clamp(ovr - 2 + spread(), 52, 92),
      sho: clamp(ovr - 16 + spread(), 38, 82),
      pas: clamp(ovr - 4 + spread(), 52, 90),
      dri: clamp(ovr - 6 + spread(), 48, 86),
      def: clamp(ovr + 4 + spread(), 60, 95),
      phy: clamp(ovr + 3 + spread(), 58, 94),
    };
  }
  if (position === 'MID') {
    return {
      pac: clamp(ovr - 1 + spread(), 54, 92),
      sho: clamp(ovr - 4 + spread(), 52, 90),
      pas: clamp(ovr + 4 + spread(), 60, 95),
      dri: clamp(ovr + 3 + spread(), 58, 94),
      def: clamp(ovr - 5 + spread(), 46, 88),
      phy: clamp(ovr - 2 + spread(), 52, 90),
    };
  }
  return {
    pac: clamp(ovr + 3 + spread(), 58, 96),
    sho: clamp(ovr + 4 + spread(), 60, 96),
    pas: clamp(ovr - 3 + spread(), 52, 90),
    dri: clamp(ovr + 2 + spread(), 58, 95),
    def: clamp(ovr - 22 + spread(), 32, 72),
    phy: clamp(ovr - 1 + spread(), 52, 91),
  };
}

function derivePreferredRole(
  position: Position,
  attributes: Player['attributes']
): DetailedPlayerRole {
  if (position === 'GK') {
    return attributes.pas >= 74 ? 'sweeper_keeper' : 'shot_stopper';
  }
  if (position === 'DEF') {
    if (attributes.pac >= 78 && attributes.pas >= 71) return 'attacking_fullback';
    if (attributes.pas >= attributes.phy + 2) return 'ball_playing_def';
    if (attributes.def >= attributes.phy + 2) return 'cover';
    return 'stopper';
  }
  if (position === 'MID') {
    if (attributes.pas >= 80) return 'playmaker';
    if (attributes.def >= 75 && attributes.phy >= 74) return 'ball_winner';
    if (attributes.def >= 72 && attributes.pas >= 74) return 'deep_lying';
    return 'box_to_box';
  }
  if (attributes.pac >= 82 && attributes.dri >= 79 && attributes.sho < attributes.pac) {
    return attributes.sho >= 76 ? 'inside_forward' : 'winger';
  }
  if (attributes.phy >= 81 && attributes.pac < 77) return 'target_man';
  if (attributes.sho >= 82 && attributes.pas < 73) return 'poacher';
  return 'complete_forward';
}

function buildPlayerFromSeed(
  rng: () => number,
  id: string,
  seed: RealPlayerSeed
): Player {
  const [name, position, ovr, age, nationality] = seed;
  const ageFactor = age <= 23 ? 1.25 : age >= 31 ? 0.62 : 1.0;
  const value = Math.max(
    450_000,
    Math.round(((ovr - 52) ** 2 * 22_000 * ageFactor) / 100_000) * 100_000
  );
  const wage = Math.max(5_000, Math.round((value * 0.008) / 500) * 500);
  const attributes = buildAttributes(position, ovr, rng);
  const stamina = clamp(89 + rng() * 11, 84, 100);
  const fitness = clamp(91 + rng() * 9, 86, 100);
  const fatigue = clamp(6 + rng() * 12, 5, 18);
  const matchSharpness = clamp(76 + rng() * 10, 72, 90);
  const recovery = clamp(
    64 + (attributes.phy - 65) * 0.65 - Math.max(0, age - 29) * 2.5,
    58,
    94
  );
  const leadership = clamp(
    48 + (age - 18) * 1.4 + (ovr - 65) * 1.05 + rng() * 8,
    46,
    94
  );
  const potential =
    age <= 22
      ? Math.min(94, ovr + 5 + Math.round(rng() * 2))
      : age <= 26
      ? Math.min(93, ovr + 2 + Math.round(rng()))
      : ovr;

  return {
    id,
    name,
    nationality,
    age,
    position,
    ovr,
    stamina,
    fitness,
    fatigue,
    matchSharpness,
    recovery,
    leadership,
    potential,
    trainingProgress: 25,
    developmentTrend:
      age <= 23 && ovr < potential ? 'rising' : age >= 31 ? 'declining' : 'steady',
    attributeDeltas: {},
    preferredRole: derivePreferredRole(position, attributes),
    matchesMissedInRow: 0,
    morale: clamp(76 + rng() * 16, 68, 95),
    value,
    wage,
    contractYears: clamp(1 + rng() * 4, 1, 5),
    yellowCards: 0,
    suspendedMatches: 0,
    injuredMatches: 0,
    goals: 0,
    assists: 0,
    appearances: 0,
    cleanSheets: 0,
    attributes,
    formHistory: [],
  };
}

function generatePlayer(
  rng: () => number,
  id: string,
  position: Position,
  targetOvr: number,
  usedNames: Set<string>
): Player {
  let name = '';
  for (let attempt = 0; attempt < 25; attempt++) {
    const f = FIRST_NAMES[Math.floor(rng() * FIRST_NAMES.length)];
    const l = LAST_NAMES[Math.floor(rng() * LAST_NAMES.length)];
    const candidate = `${f} ${l}`;
    if (!usedNames.has(candidate)) {
      name = candidate;
      usedNames.add(candidate);
      break;
    }
  }
  if (!name) name = `Pemain ${id}`;

  const ovr = clamp(targetOvr + (rng() * 6 - 3), 65, 88);
  const age = clamp(18 + rng() * 14, 18, 33);
  const nationality = NATIONALITIES[Math.floor(rng() * NATIONALITIES.length)];
  return buildPlayerFromSeed(rng, id, [name, position, ovr, age, nationality]);
}

function buildClubFromSeed(seed: RealClubSeed, rng: () => number): Club {
  const players = seed.roster.map((pSeed, idx) =>
    buildPlayerFromSeed(rng, `${seed.id}-p${idx + 1}`, pSeed)
  );
  const lineupIds = pickBestLineup(players, seed.formation);
  const playerMap = new Map(players.map((p) => [p.id, p]));
  const slots = FORMATIONS[seed.formation];
  const slotRoles: Record<number, DetailedPlayerRole> = {};
  slots.forEach((slot, idx) => {
    slotRoles[idx] = getDefaultRoleForSlot(slot.roleLabel, playerMap.get(lineupIds[idx]));
  });

  const baseTactics = {
    ...applyPresetToTactics(
      {
        formation: seed.formation,
        mentality: 'balanced',
        pressing: 'medium',
        passing: 'mixed',
        approach: 'balanced',
      },
      'balanced'
    ),
    slotRoles,
  };

  const preliminaryClub: Club = {
    id: seed.id,
    name: seed.name,
    shortName: seed.shortName,
    city: seed.city,
    stadium: seed.stadium,
    primaryColor: seed.primaryColor,
    secondaryColor: seed.secondaryColor,
    emblemShape: seed.emblemShape,
    budget: seed.budget,
    reputation: seed.reputation,
    targetRank: seed.targetRank,
    description: seed.description,
    tactics: baseTactics,
    lineupIds,
    players,
    relationships: generateInitialRelationships(players, lineupIds),
    lastLineupIds: [...lineupIds],
    lineupStability: 88,
  };

  const { captainId, setPieces } = resolveClubLeadershipAndSetPieces(preliminaryClub, lineupIds);
  return {
    ...preliminaryClub,
    tactics: {
      ...preliminaryClub.tactics,
      captainId,
      setPieces,
    },
  };
}

export function generateInitialClubs(
  seed = 202611,
  leagueId: LeagueId = 'premier-league'
): {
  clubs: Club[];
  market: TransferListing[];
} {
  const rng = createRng(seed);
  const leagueConfig = LEAGUES[leagueId];
  const otherLeagueConfig = LEAGUES[leagueId === 'premier-league' ? 'laliga' : 'premier-league'];

  const clubs: Club[] = leagueConfig.clubs.map((tpl) => buildClubFromSeed(tpl, rng));

  const activeNames = new Set<string>();
  for (const club of clubs) {
    for (const p of club.players) {
      activeNames.add(p.name);
    }
  }

  // Build 28 transfer market listings from real European stars + stars from the rival league
  const market: TransferListing[] = [];
  let idx = 0;

  for (const entry of GLOBAL_MARKET_STARS) {
    if (activeNames.has(entry.seed[0])) continue;
    activeNames.add(entry.seed[0]);
    idx += 1;
    const player = buildPlayerFromSeed(rng, `mkt-p${idx}`, entry.seed);
    const isFree = Boolean(entry.isFreeAgent);
    const askingPrice = isFree
      ? Math.round(player.value * 0.25)
      : Math.round(player.value * (1.05 + rng() * 0.2));

    market.push({
      id: `listing-${idx}`,
      player,
      sellerClubId: isFree ? null : `ext-global-${idx}`,
      sellerClubName: isFree ? 'Tanpa Klub (Bebas Transfer)' : entry.club,
      askingPrice,
      isFreeAgent: isFree,
    });
  }

  // Add top stars from the opposite league (Premier League <-> LaLiga cross-league transfer targets)
  for (const rivalClub of otherLeagueConfig.clubs.slice(0, 10)) {
    for (const pSeed of rivalClub.roster) {
      if (market.length >= 32) break;
      if (pSeed[2] < 78 || activeNames.has(pSeed[0])) continue;
      // Pick 1-2 players per rival club for variety
      if (rng() > 0.35) continue;
      activeNames.add(pSeed[0]);
      idx += 1;
      const player = buildPlayerFromSeed(rng, `mkt-p${idx}`, pSeed);
      const askingPrice = Math.round(player.value * (1.08 + rng() * 0.2));
      market.push({
        id: `listing-${idx}`,
        player,
        sellerClubId: `ext-${rivalClub.id}`,
        sellerClubName: rivalClub.name,
        askingPrice,
        isFreeAgent: false,
      });
    }
  }

  return { clubs, market };
}

export function createScoutedListing(params: {
  id: string;
  position: Position;
  targetOvr: number;
  attributeFocus: 'ANY' | keyof Player['attributes'];
  usedNames: Set<string>;
  rng?: () => number;
}): TransferListing {
  const rng = params.rng ?? Math.random;
  const basePlayer = generatePlayer(
    rng,
    params.id,
    params.position,
    params.targetOvr,
    params.usedNames
  );

  const boostedAttributes = { ...basePlayer.attributes };
  let adjustedOvr = basePlayer.ovr;

  if (params.attributeFocus !== 'ANY') {
    const minTarget = Math.min(95, Math.max(basePlayer.ovr + 6, 78));
    const current = boostedAttributes[params.attributeFocus];
    boostedAttributes[params.attributeFocus] = clamp(
      Math.max(current + 6, minTarget + Math.round(rng() * 4)),
      74,
      96
    );
    adjustedOvr = clamp(basePlayer.ovr + 1, 65, 89);
  }

  const ageFactor = basePlayer.age <= 23 ? 1.25 : basePlayer.age >= 31 ? 0.62 : 1.0;
  const value = Math.max(
    500_000,
    Math.round(((adjustedOvr - 52) ** 2 * 22_000 * ageFactor) / 100_000) * 100_000
  );
  const wage = Math.max(5_000, Math.round((value * 0.008) / 500) * 500);

  const scoutClubs = [
    'Bayern Munich',
    'Inter Milan',
    'Borussia Dortmund',
    'SL Benfica',
    'Ajax Amsterdam',
    'AS Monaco',
  ];
  const clubIdx = Math.floor(rng() * scoutClubs.length);
  const isFreeAgent = rng() < 0.25;
  const askingPrice = isFreeAgent
    ? Math.round(value * 0.3)
    : Math.round(value * (1.02 + rng() * 0.18));

  return {
    id: `scout-listing-${params.id}`,
    player: {
      ...basePlayer,
      ovr: adjustedOvr,
      value,
      wage,
      attributes: boostedAttributes,
    },
    sellerClubId: isFreeAgent ? null : `scout-ext-${clubIdx}`,
    sellerClubName: isFreeAgent
      ? 'Bebas Transfer (Rekomendasi Scout)'
      : `${scoutClubs[clubIdx]} (Hasil Scout)`,
    askingPrice,
    isFreeAgent,
  };
}

export function formatCurrency(amount: number): string {
  if (amount >= 1_000_000) {
    return `€${(amount / 1_000_000).toFixed(1)}M`;
  }
  if (amount >= 1_000) {
    return `€${Math.round(amount / 1_000)}K`;
  }
  return `€${amount}`;
}
