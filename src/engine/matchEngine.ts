import {
  calculateTeamChemistry,
  calculateTeamStrength,
  DETAILED_ROLE_CATALOG,
  FORMATIONS,
  getEffectiveSliders,
  getFormationProfile,
  getPlayerMatchCondition,
  getRoleLabelIndonesian,
  getSlotDetailedRole,
  getSlotInstructions,
  getSlotRole,
  getTacticalApproachLabel,
  resolveClubLeadershipAndSetPieces,
  TEAM_TACTIC_PRESETS,
  type FormationSlot,
  type PlayerMatchCondition,
} from './tactics';
import type {
  Club,
  DetailedPlayerRole,
  Fixture,
  InjurySeverity,
  LiveMatchState,
  MatchEvent,
  MatchPreparationFocus,
  Player,
  PlayerAttributes,
  PlayerInstructions,
  PlayerRole,
  Tactics,
  VarReviewState,
  WeatherCondition,
} from './types';

interface ActiveRoleEntry {
  player: Player;
  slot: FormationSlot;
  role: PlayerRole;
  detailedRole: DetailedPlayerRole;
  instructions: PlayerInstructions;
  condition: PlayerMatchCondition;
}

const WEATHER_PROFILES: Record<
  WeatherCondition,
  {
    label: string;
    staminaMultiplier: number;
    foulMultiplier: number;
    passPenalty: number;
    shotAccuracyOffset: number;
  }
> = {
  clear: {
    label: 'Cerah · Lapangan Ideal',
    staminaMultiplier: 1.0,
    foulMultiplier: 1.0,
    passPenalty: 0,
    shotAccuracyOffset: 0.01,
  },
  rain: {
    label: 'Hujan · Lapangan Licin',
    staminaMultiplier: 1.12,
    foulMultiplier: 1.2,
    passPenalty: 2.2,
    shotAccuracyOffset: -0.02,
  },
  windy: {
    label: 'Berangin Kencang',
    staminaMultiplier: 1.05,
    foulMultiplier: 1.04,
    passPenalty: 1.6,
    shotAccuracyOffset: -0.03,
  },
  humid: {
    label: 'Lembap & Panas',
    staminaMultiplier: 1.28,
    foulMultiplier: 1.06,
    passPenalty: 0.8,
    shotAccuracyOffset: -0.01,
  },
};

export function getWeatherInfo(weather?: WeatherCondition) {
  return WEATHER_PROFILES[weather ?? 'clear'];
}

function rollMatchWeather(rng: () => number): WeatherCondition {
  const r = rng();
  if (r < 0.48) return 'clear';
  if (r < 0.72) return 'rain';
  if (r < 0.88) return 'windy';
  return 'humid';
}

function buildActiveRoleEntries(
  club: Club,
  lineupIds: string[],
  redCardIds: string[],
  injuredIds: string[],
  playerStamina: Record<string, number>,
  activeTactics?: Tactics
): ActiveRoleEntry[] {
  const playerMap = new Map(club.players.map((p) => [p.id, p]));
  const tactics = activeTactics ?? club.tactics;
  const slots = FORMATIONS[tactics.formation];
  const entries: ActiveRoleEntry[] = [];

  slots.forEach((slot, idx) => {
    const pid = lineupIds[idx];
    if (!pid || redCardIds.includes(pid)) return;
    const player = playerMap.get(pid);
    if (!player) return;
    const liveStamina = playerStamina[player.id] ?? player.stamina;
    const isInjuredInMatch = injuredIds.includes(player.id);
    entries.push({
      player,
      slot,
      role: getSlotRole(slot.roleLabel),
      detailedRole: getSlotDetailedRole(tactics, idx, slot.roleLabel, player),
      instructions: getSlotInstructions(tactics, idx),
      condition: getPlayerMatchCondition(player, liveStamina, isInjuredInMatch),
    });
  });

  return entries;
}

function pickWeightedPlayer(
  players: Player[],
  preferPositions: string[],
  rng: () => number
): Player | undefined {
  const pool = players.filter((p) => preferPositions.includes(p.position));
  const candidates = pool.length > 0 ? pool : players;
  if (candidates.length === 0) return undefined;
  const totalWeight = candidates.reduce((acc, p) => acc + Math.max(10, p.ovr - 50), 0);
  let r = rng() * totalWeight;
  for (const p of candidates) {
    r -= Math.max(10, p.ovr - 50);
    if (r <= 0) return p;
  }
  return candidates[0];
}

function pickRoleEntry(
  entries: ActiveRoleEntry[],
  preferredRoles: PlayerRole[],
  attrWeights: Partial<Record<keyof PlayerAttributes, number>>,
  rng: () => number,
  excludePlayerId?: string,
  preferredDetailedRoles?: DetailedPlayerRole[],
  instructionWeightFn?: (entry: ActiveRoleEntry) => number
): ActiveRoleEntry | undefined {
  const pool = entries.filter((e) => e.player.id !== excludePlayerId);
  if (pool.length === 0) return undefined;

  const roleFiltered = pool.filter((e) => preferredRoles.includes(e.role));
  const candidates = roleFiltered.length > 0 ? roleFiltered : pool;

  const weights = candidates.map((entry) => {
    let attrScore = 0;
    let weightSum = 0;
    for (const [key, w] of Object.entries(attrWeights)) {
      if (!w) continue;
      attrScore += entry.player.attributes[key as keyof PlayerAttributes] * w;
      weightSum += w;
    }
    const avgAttr = weightSum > 0 ? attrScore / weightSum : entry.player.ovr;
    const rolePriority =
      preferredRoles[0] === entry.role
        ? 1.35
        : preferredRoles.includes(entry.role)
        ? 1.08
        : 0.75;
    const detailedBoost =
      preferredDetailedRoles && preferredDetailedRoles.includes(entry.detailedRole)
        ? 1.28
        : 1.0;
    const instrBoost = instructionWeightFn ? instructionWeightFn(entry) : 1.0;
    return Math.max(
      8,
      (avgAttr - 35) * entry.condition.executionMultiplier * rolePriority * detailedBoost * instrBoost
    );
  });

  const total = weights.reduce((acc, w) => acc + w, 0);
  let r = rng() * total;
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r <= 0) return candidates[i];
  }
  return candidates[0];
}

function computePressingEffectiveness(
  tactics: Tactics,
  entries: ActiveRoleEntry[],
  matchPrep?: MatchPreparationFocus | null
): {
  rawDemand: number;
  avgPressingCondition: number;
  effectivePressBonus: number;
  fatigueExposure: number;
} {
  if (entries.length === 0) {
    return {
      rawDemand: 0.5,
      avgPressingCondition: 0.85,
      effectivePressBonus: 0,
      fatigueExposure: 0,
    };
  }
  const sliders = getEffectiveSliders(tactics);
  const outfield = entries.filter((e) => e.role !== 'goalkeeper');
  const group = outfield.length > 0 ? outfield : entries;
  const avgPress =
    group.reduce((sum, e) => sum + e.condition.pressingMultiplier, 0) / group.length;
  const avgStam = group.reduce((sum, e) => sum + e.condition.stamina, 0) / group.length;

  const pressingSpecialists = group.filter(
    (e) =>
      e.detailedRole === 'pressing_forward' ||
      e.detailedRole === 'ball_winner' ||
      e.detailedRole === 'box_to_box' ||
      e.instructions.defensive === 'press_more'
  ).length;
  const specialistLift = Math.min(1.1, pressingSpecialists * 0.25);
  const prepLift = matchPrep === 'pressing' ? 0.85 : 0;

  const sliderIntensity = sliders.pressingIntensity; // 15..95
  const rawDemand = Number((sliderIntensity / 100).toFixed(2));

  let effectivePressBonus = 0;
  let fatigueExposure = 0;
  if (sliderIntensity >= 68 || tactics.pressing === 'high') {
    const demandScale = 0.8 + (sliderIntensity - 65) / 80;
    effectivePressBonus = 3.1 * avgPress * demandScale + specialistLift + prepLift - 1.1;
    if (avgStam < 60) {
      fatigueExposure = ((60 - avgStam) / 45) * (3.2 + (sliderIntensity - 65) * 0.04);
      effectivePressBonus -= fatigueExposure * 0.45;
    }
  } else if (sliderIntensity >= 42 || tactics.pressing === 'medium') {
    effectivePressBonus = 1.15 * avgPress + specialistLift * 0.6 + prepLift * 0.5;
    if (avgStam < 50) fatigueExposure = ((50 - avgStam) / 35) * 1.8;
  } else {
    effectivePressBonus = 0.2 * avgPress + prepLift * 0.3;
  }

  return {
    rawDemand,
    avgPressingCondition: Number(avgPress.toFixed(2)),
    effectivePressBonus: Number(effectivePressBonus.toFixed(2)),
    fatigueExposure: Number(fatigueExposure.toFixed(2)),
  };
}

function computeMatchupEdge(
  attTactics: Tactics,
  defTactics: Tactics,
  attEntries?: ActiveRoleEntry[],
  defEntries?: ActiveRoleEntry[]
): number {
  const attApproach = attTactics.approach ?? 'balanced';
  const defApproach = defTactics.approach ?? 'balanced';
  const attProfile = getFormationProfile(attTactics.formation);
  const defProfile = getFormationProfile(defTactics.formation);
  const attSliders = getEffectiveSliders(attTactics);
  const defSliders = getEffectiveSliders(defTactics);

  let edge = 0;

  // Formation spatial vulnerabilities + width slider synergy
  const effectiveAttWidth = Math.round(attProfile.width * 0.6 + attSliders.attackingWidth * 0.4);
  if (defProfile.vulnerableArea === 'flanks' && (effectiveAttWidth >= 74 || attApproach === 'wing_play')) {
    edge += 2.2;
  }
  if (defProfile.vulnerableArea === 'half_spaces' && attProfile.centralDensity >= 80) {
    edge += 1.6;
  }
  if (defProfile.vulnerableArea === 'between_lines' && attTactics.formation === '4-2-3-1') {
    edge += 1.4;
  }
  if (defProfile.vulnerableArea === 'flank_transitions' && attApproach === 'counter') {
    edge += 1.6;
  }
  if (attProfile.vulnerableArea === 'isolated_attack' && defProfile.centralDensity >= 80 && attSliders.buildUpSpeed < 55) {
    edge -= 1.0;
  }

  // Approach vs Approach & High Line vs Counter balance (every tactic has trade-offs)
  if (
    (attApproach === 'counter' || attSliders.buildUpSpeed >= 76) &&
    (defTactics.mentality === 'attacking' || defTactics.pressing === 'high' || defSliders.defensiveLine >= 70)
  ) {
    edge += 1.9;
  }
  if (attApproach === 'possession' && (defTactics.pressing === 'low' || defSliders.pressingIntensity <= 35)) {
    edge += 1.1;
  }
  if (attApproach === 'wing_play' && defTactics.pressing === 'low' && defTactics.formation === '3-5-2') {
    edge += 1.4;
  }
  if (attApproach === 'possession' && defApproach === 'counter' && defTactics.pressing === 'medium') {
    edge -= 0.7;
  }

  // Fullback role vs Flank Attack interaction
  if (attEntries && defEntries) {
    const defAttackingFBs = defEntries.filter(
      (e) => e.detailedRole === 'attacking_fullback' || e.detailedRole === 'wing_back'
    ).length;
    const defDefensiveFBs = defEntries.filter(
      (e) => e.detailedRole === 'defensive_fullback' || e.instructions.defensive === 'stay_back'
    ).length;
    const attFlankThreats = attEntries.filter(
      (e) =>
        e.detailedRole === 'winger' ||
        e.detailedRole === 'inside_forward' ||
        e.instructions.positioning === 'stay_wide'
    ).length;
    if (defAttackingFBs > 0 && attFlankThreats > 0 && attApproach === 'counter') {
      edge += Math.min(1.0, defAttackingFBs * 0.45);
    }
    if (defDefensiveFBs > 0 && attApproach === 'wing_play') {
      edge -= Math.min(1.0, defDefensiveFBs * 0.4);
    }
    // Sweeper keeper cuts down high-line vulnerability slightly
    const hasSweeper = defEntries.some((e) => e.detailedRole === 'sweeper_keeper');
    if (hasSweeper && defSliders.defensiveLine >= 68 && attApproach === 'counter') {
      edge -= 0.55;
    }
  }

  return Number(edge.toFixed(2));
}

function adaptAiTactics(
  baseTactics: Tactics,
  minute: number,
  goalDiff: number, // ownGoals - oppGoals
  avgStamina: number
): Tactics {
  const next: Tactics = {
    ...baseTactics,
    approach: baseTactics.approach ?? 'balanced',
  };

  if (minute < 54) return next;

  if (goalDiff <= -2) {
    next.mentality = 'attacking';
    next.pressing = avgStamina > 52 ? 'high' : 'medium';
    next.passing = 'direct';
    next.approach = baseTactics.formation === '4-3-3' ? 'wing_play' : 'balanced';
  } else if (goalDiff === -1 && minute >= 60) {
    next.mentality = 'attacking';
    if (avgStamina > 56) next.pressing = 'high';
    if (next.approach === 'counter') next.approach = 'balanced';
  } else if (goalDiff >= 2 && minute >= 62) {
    next.mentality = 'defensive';
    next.pressing = 'low';
    next.approach = 'counter';
  } else if (goalDiff === 1 && minute >= 72) {
    next.mentality = 'defensive';
    next.pressing = avgStamina < 58 ? 'low' : 'medium';
    next.approach = 'counter';
  } else if (avgStamina < 48 && next.pressing === 'high') {
    next.pressing = 'medium';
  }

  return next;
}

function maybeRunAiSubstitution(
  state: LiveMatchState,
  side: 'home' | 'away',
  club: Club,
  nextStamina: Record<string, number>,
  events: MatchEvent[],
  nextMinute: number
): LiveMatchState {
  const subsUsed = side === 'home' ? state.homeSubsUsed : state.awaySubsUsed;
  if (subsUsed >= 4) return state;

  const lineupIds = side === 'home' ? [...state.homeLineupIds] : [...state.awayLineupIds];
  const redCardIds = side === 'home' ? state.homeRedCardIds : state.awayRedCardIds;
  const injuredIds = (side === 'home' ? state.homeInjuredIds : state.awayInjuredIds) ?? [];

  // Only consider AI sub after 56' unless someone is injured in-match after 20'
  const injuredStarterId = lineupIds.find(
    (pid) => injuredIds.includes(pid) && !redCardIds.includes(pid)
  );
  if (!injuredStarterId && (nextMinute < 57 || nextMinute > 86)) return state;

  const playerMap = new Map(club.players.map((p) => [p.id, p]));
  const bench = club.players
    .filter(
      (p) =>
        !lineupIds.includes(p.id) &&
        p.suspendedMatches === 0 &&
        (p.injuredMatches ?? 0) === 0 &&
        !injuredIds.includes(p.id) &&
        (nextStamina[p.id] ?? p.stamina) >= 65
    )
    .sort((a, b) => b.ovr - a.ovr);

  if (bench.length === 0) return state;

  // Decide candidate to pull off: injured starter first, else lowest stamina outfield starter (< 58)
  let outId = injuredStarterId;
  if (!outId) {
    const tiredOutfield = lineupIds
      .slice(1)
      .filter((pid) => pid && !redCardIds.includes(pid))
      .map((pid) => ({
        pid,
        stam: nextStamina[pid] ?? 75,
        ovr: playerMap.get(pid)?.ovr ?? 70,
      }))
      .filter((x) => x.stam < 58)
      .sort((a, b) => a.stam - b.stam);

    if (tiredOutfield.length === 0) return state;
    // Pace subs evenly across second half
    if (subsUsed === 0 && nextMinute < 58) return state;
    if (subsUsed === 1 && nextMinute < 66) return state;
    if (subsUsed === 2 && nextMinute < 74) return state;
    if (subsUsed >= 3 && nextMinute < 80) return state;
    outId = tiredOutfield[0].pid;
  }

  const outPlayer = playerMap.get(outId);
  if (!outPlayer) return state;

  const goalDiff =
    side === 'home' ? state.homeGoals - state.awayGoals : state.awayGoals - state.homeGoals;

  // Contextual sub choice: match position, or shift defensive when protecting lead / attacking when chasing
  const preferredPos =
    goalDiff > 0 && nextMinute >= 70 && outPlayer.position === 'FWD'
      ? 'MID'
      : goalDiff < 0 && nextMinute >= 68 && outPlayer.position === 'DEF'
      ? 'FWD'
      : outPlayer.position;

  const inPlayer =
    bench.find((p) => p.position === preferredPos) ??
    bench.find((p) => p.position === outPlayer.position) ??
    bench.find((p) => p.position !== 'GK') ??
    bench[0];

  if (!inPlayer) return state;

  const slotIdx = lineupIds.indexOf(outId);
  if (slotIdx === -1) return state;
  lineupIds[slotIdx] = inPlayer.id;

  const subReason = injuredStarterId
    ? 'menggantikan pemain cedera'
    : goalDiff > 0 && nextMinute >= 70
    ? 'memperkokoh keunggulan'
    : goalDiff < 0 && nextMinute >= 68
    ? 'menambah daya gedor'
    : 'menyegarkan tempo permainan';

  events.unshift({
    id: `ev-aisub-${side}-${nextMinute}-${inPlayer.id}`,
    minute: nextMinute,
    team: side,
    type: 'sub',
    playerId: inPlayer.id,
    text: `Pergantian (${club.shortName}): ${inPlayer.name} masuk menggantikan ${outPlayer.name} untuk ${subReason}.`,
  });

  const momentumNudge = side === 'home' ? 0.08 : -0.08;
  return {
    ...state,
    homeLineupIds: side === 'home' ? lineupIds : state.homeLineupIds,
    awayLineupIds: side === 'away' ? lineupIds : state.awayLineupIds,
    homeSubsUsed: side === 'home' ? subsUsed + 1 : state.homeSubsUsed,
    awaySubsUsed: side === 'away' ? subsUsed + 1 : state.awaySubsUsed,
    momentum: Math.max(-1, Math.min(1, Number((state.momentum + momentumNudge).toFixed(2)))),
  };
}

export function createLiveMatch(
  fixture: Fixture,
  homeClub: Club,
  awayClub: Club,
  rng: () => number = Math.random,
  userClubId?: string,
  homeMatchPrep?: MatchPreparationFocus | null,
  awayMatchPrep?: MatchPreparationFocus | null
): LiveMatchState {
  const playerStamina: Record<string, number> = {};
  const playerRatings: Record<string, number> = {};

  for (const p of [...homeClub.players, ...awayClub.players]) {
    playerStamina[p.id] = p.stamina;
    playerRatings[p.id] = 6.5;
  }

  const weather = rollMatchWeather(rng);
  const weatherLabel = WEATHER_PROFILES[weather].label;
  const homeChemistry = calculateTeamChemistry(homeClub, homeClub.lineupIds);
  const awayChemistry = calculateTeamChemistry(awayClub, awayClub.lineupIds);

  return {
    fixtureId: fixture.id,
    week: fixture.week,
    homeClubId: homeClub.id,
    awayClubId: awayClub.id,
    userClubId,
    minute: 0,
    isHalfTime: false,
    isFullTime: false,
    homeGoals: 0,
    awayGoals: 0,
    homeLineupIds: [...homeClub.lineupIds],
    awayLineupIds: [...awayClub.lineupIds],
    homeSubsUsed: 0,
    awaySubsUsed: 0,
    homeRedCardIds: [],
    awayRedCardIds: [],
    homeInjuredIds: [],
    awayInjuredIds: [],
    ballX: 50,
    ballY: 50,
    momentum: 0.08, // subtle opening home crowd lift
    weather,
    weatherLabel,
    homeChemistry,
    awayChemistry,
    homeTactics: { ...homeClub.tactics, approach: homeClub.tactics.approach ?? 'balanced' },
    awayTactics: { ...awayClub.tactics, approach: awayClub.tactics.approach ?? 'balanced' },
    homeMatchPrep: homeMatchPrep ?? null,
    awayMatchPrep: awayMatchPrep ?? null,
    tacticalChangesCount: 0,
    stats: {
      homePossession: 50,
      awayPossession: 50,
      homeShots: 0,
      awayShots: 0,
      homeOnTarget: 0,
      awayOnTarget: 0,
      homeXG: 0,
      awayXG: 0,
      homeCorners: 0,
      awayCorners: 0,
      homeFouls: 0,
      awayFouls: 0,
      homeSaves: 0,
      awaySaves: 0,
      homeKeyPasses: 0,
      awayKeyPasses: 0,
      homeTackles: 0,
      awayTackles: 0,
      homeInterceptions: 0,
      awayInterceptions: 0,
      homeDribbles: 0,
      awayDribbles: 0,
      homeOffsides: 0,
      awayOffsides: 0,
      homeFreeKicks: 0,
      awayFreeKicks: 0,
    },
    events: [
      {
        id: `ev-ko-${fixture.id}`,
        minute: 0,
        team: 'neutral',
        type: 'kickoff',
        text: `Kick-off di ${homeClub.stadium} (${weatherLabel})! ${homeClub.name} (Chemistry ${homeChemistry}%) menjamu ${awayClub.name} (Chemistry ${awayChemistry}%).`,
      },
    ],
    playerStamina,
    playerRatings,
    pendingVar: null,
    varChecksCount: 0,
  };
}

export function stepMatchMinute(
  state: LiveMatchState,
  homeClub: Club,
  awayClub: Club,
  rng: () => number = Math.random
): LiveMatchState {
  if (state.isFullTime || state.pendingVar) return state;

  const nextMinute = state.minute + 1;
  const weather = state.weather ?? 'clear';
  const weatherInfo = getWeatherInfo(weather);

  const homeInjuredIds = state.homeInjuredIds ?? [];
  const awayInjuredIds = state.awayInjuredIds ?? [];

  const nextStamina = { ...state.playerStamina };
  const nextRatings = { ...state.playerRatings };
  let workingState: LiveMatchState = { ...state };
  const events: MatchEvent[] = [...state.events];

  // Determine active tactics per side: user's side always uses club.tactics directly; AI adapts dynamically
  const isHomeUser = state.userClubId ? state.homeClubId === state.userClubId : false;
  const isAwayUser = state.userClubId ? state.awayClubId === state.userClubId : false;

  const homeBaseEntries = buildActiveRoleEntries(
    homeClub,
    workingState.homeLineupIds,
    workingState.homeRedCardIds,
    homeInjuredIds,
    nextStamina
  );
  const awayBaseEntries = buildActiveRoleEntries(
    awayClub,
    workingState.awayLineupIds,
    workingState.awayRedCardIds,
    awayInjuredIds,
    nextStamina
  );

  const homeAvgStamina =
    homeBaseEntries.length > 0
      ? homeBaseEntries.reduce((s, e) => s + e.condition.stamina, 0) / homeBaseEntries.length
      : 75;
  const awayAvgStamina =
    awayBaseEntries.length > 0
      ? awayBaseEntries.reduce((s, e) => s + e.condition.stamina, 0) / awayBaseEntries.length
      : 75;

  const homeTactics: Tactics = isHomeUser
    ? { ...homeClub.tactics, approach: homeClub.tactics.approach ?? 'balanced' }
    : adaptAiTactics(
        workingState.homeTactics ?? homeClub.tactics,
        nextMinute,
        workingState.homeGoals - workingState.awayGoals,
        homeAvgStamina
      );

  const awayTactics: Tactics = isAwayUser
    ? { ...awayClub.tactics, approach: awayClub.tactics.approach ?? 'balanced' }
    : adaptAiTactics(
        workingState.awayTactics ?? awayClub.tactics,
        nextMinute,
        workingState.awayGoals - workingState.homeGoals,
        awayAvgStamina
      );

  // Track user in-match tactical adjustments for the post-match tactical report
  let tacticalChangesCount = workingState.tacticalChangesCount ?? 0;
  if (isHomeUser && workingState.homeTactics) {
    const prevT = workingState.homeTactics;
    if (
      prevT.mentality !== homeTactics.mentality ||
      prevT.pressing !== homeTactics.pressing ||
      prevT.passing !== homeTactics.passing ||
      prevT.approach !== homeTactics.approach ||
      prevT.preset !== homeTactics.preset
    ) {
      tacticalChangesCount += 1;
    }
  } else if (isAwayUser && workingState.awayTactics) {
    const prevT = workingState.awayTactics;
    if (
      prevT.mentality !== awayTactics.mentality ||
      prevT.pressing !== awayTactics.pressing ||
      prevT.passing !== awayTactics.passing ||
      prevT.approach !== awayTactics.approach ||
      prevT.preset !== awayTactics.preset
    ) {
      tacticalChangesCount += 1;
    }
  }

  const homeSliders = getEffectiveSliders(homeTactics);
  const awaySliders = getEffectiveSliders(awayTactics);
  const homeMatchPrep = workingState.homeMatchPrep ?? null;
  const awayMatchPrep = workingState.awayMatchPrep ?? null;

  // Stamina drain per minute (driven by pressing slider, mentality, tempo, role workload, instruction, match prep & weather)
  const homeBaseDrain =
    (0.16 + (homeSliders.pressingIntensity / 100) * 0.36) *
    (0.92 + (homeSliders.mentality / 100) * 0.16) *
    (0.94 + (homeSliders.passingTempo / 100) * 0.1) *
    (homeMatchPrep === 'fitness' ? 0.86 : 1) *
    weatherInfo.staminaMultiplier;
  const awayBaseDrain =
    (0.16 + (awaySliders.pressingIntensity / 100) * 0.36) *
    (0.92 + (awaySliders.mentality / 100) * 0.16) *
    (0.94 + (awaySliders.passingTempo / 100) * 0.1) *
    (awayMatchPrep === 'fitness' ? 0.86 : 1) *
    weatherInfo.staminaMultiplier;

  const homePlayerMap = new Map(homeClub.players.map((p) => [p.id, p]));
  const awayPlayerMap = new Map(awayClub.players.map((p) => [p.id, p]));
  const homeSlots = FORMATIONS[homeTactics.formation];
  const awaySlots = FORMATIONS[awayTactics.formation];

  workingState.homeLineupIds.forEach((pid, idx) => {
    if (!pid || workingState.homeRedCardIds.includes(pid)) return;
    const pl = homePlayerMap.get(pid);
    const slot = homeSlots[idx];
    const detailed = slot ? getSlotDetailedRole(homeTactics, idx, slot.roleLabel, pl) : undefined;
    const instr = getSlotInstructions(homeTactics, idx);
    const phySave = pl ? Math.max(0.8, 1.15 - (pl.attributes.phy / 100) * 0.35) : 1;
    const roleDrain =
      pl?.position === 'GK'
        ? 0.3
        : detailed === 'pressing_forward' || detailed === 'wing_back' || detailed === 'box_to_box'
        ? 1.12
        : detailed === 'defensive_fullback' || detailed === 'cover' || detailed === 'poacher'
        ? 0.92
        : 1;
    const instrDrain =
      instr.defensive === 'press_more' ? 1.09 : instr.defensive === 'stay_back' ? 0.93 : 1;
    const injExtra = homeInjuredIds.includes(pid) ? 1.25 : 1;
    nextStamina[pid] = Math.max(
      15,
      (nextStamina[pid] ?? 85) - homeBaseDrain * phySave * roleDrain * instrDrain * injExtra
    );
  });

  workingState.awayLineupIds.forEach((pid, idx) => {
    if (!pid || workingState.awayRedCardIds.includes(pid)) return;
    const pl = awayPlayerMap.get(pid);
    const slot = awaySlots[idx];
    const detailed = slot ? getSlotDetailedRole(awayTactics, idx, slot.roleLabel, pl) : undefined;
    const instr = getSlotInstructions(awayTactics, idx);
    const phySave = pl ? Math.max(0.8, 1.15 - (pl.attributes.phy / 100) * 0.35) : 1;
    const roleDrain =
      pl?.position === 'GK'
        ? 0.3
        : detailed === 'pressing_forward' || detailed === 'wing_back' || detailed === 'box_to_box'
        ? 1.12
        : detailed === 'defensive_fullback' || detailed === 'cover' || detailed === 'poacher'
        ? 0.92
        : 1;
    const instrDrain =
      instr.defensive === 'press_more' ? 1.09 : instr.defensive === 'stay_back' ? 0.93 : 1;
    const injExtra = awayInjuredIds.includes(pid) ? 1.25 : 1;
    nextStamina[pid] = Math.max(
      15,
      (nextStamina[pid] ?? 85) - awayBaseDrain * phySave * roleDrain * instrDrain * injExtra
    );
  });

  // AI substitutions if non-user side has tired/injured starters
  if (!isHomeUser) {
    workingState = maybeRunAiSubstitution(workingState, 'home', homeClub, nextStamina, events, nextMinute);
  }
  if (!isAwayUser) {
    workingState = maybeRunAiSubstitution(workingState, 'away', awayClub, nextStamina, events, nextMinute);
  }

  // Re-evaluate live condition entries & team strength with live stamina + tactics
  const homeEntries = buildActiveRoleEntries(
    homeClub,
    workingState.homeLineupIds,
    workingState.homeRedCardIds,
    homeInjuredIds,
    nextStamina,
    homeTactics
  );
  const awayEntries = buildActiveRoleEntries(
    awayClub,
    workingState.awayLineupIds,
    workingState.awayRedCardIds,
    awayInjuredIds,
    nextStamina,
    awayTactics
  );

  // Sync live stamina into synthetic club snapshots so calculateTeamStrength reflects real match fatigue
  const homeLiveClub: Club = {
    ...homeClub,
    tactics: homeTactics,
    players: homeClub.players.map((p) => ({
      ...p,
      stamina: nextStamina[p.id] ?? p.stamina,
    })),
  };
  const awayLiveClub: Club = {
    ...awayClub,
    tactics: awayTactics,
    players: awayClub.players.map((p) => ({
      ...p,
      stamina: nextStamina[p.id] ?? p.stamina,
    })),
  };

  const homeStrength = calculateTeamStrength(homeLiveClub, workingState.homeLineupIds, homeTactics);
  const awayStrength = calculateTeamStrength(awayLiveClub, workingState.awayLineupIds, awayTactics);
  const homeChemistry = workingState.homeChemistry ?? calculateTeamChemistry(homeLiveClub, workingState.homeLineupIds);
  const awayChemistry = workingState.awayChemistry ?? calculateTeamChemistry(awayLiveClub, workingState.awayLineupIds);

  const homePress = computePressingEffectiveness(homeTactics, homeEntries, homeMatchPrep);
  const awayPress = computePressingEffectiveness(awayTactics, awayEntries, awayMatchPrep);

  const homeMatchupEdge = computeMatchupEdge(homeTactics, awayTactics, homeEntries, awayEntries);
  const awayMatchupEdge = computeMatchupEdge(awayTactics, homeTactics, awayEntries, homeEntries);

  // Captain on pitch composure lift (especially when trailing or down a player)
  const homeCapId = resolveClubLeadershipAndSetPieces(homeClub, workingState.homeLineupIds).captainId;
  const awayCapId = resolveClubLeadershipAndSetPieces(awayClub, workingState.awayLineupIds).captainId;
  const homeCapOnPitch = homeEntries.find((e) => e.player.id === homeCapId)?.player;
  const awayCapOnPitch = awayEntries.find((e) => e.player.id === awayCapId)?.player;
  const homeCaptainLift = homeCapOnPitch
    ? Math.max(0, ((homeCapOnPitch.leadership ?? 70) - 64) * 0.035) *
      (workingState.homeGoals < workingState.awayGoals || workingState.homeRedCardIds.length > 0 ? 1.45 : 1)
    : 0;
  const awayCaptainLift = awayCapOnPitch
    ? Math.max(0, ((awayCapOnPitch.leadership ?? 70) - 64) * 0.035) *
      (workingState.awayGoals < workingState.homeGoals || workingState.awayRedCardIds.length > 0 ? 1.45 : 1)
    : 0;

  const homePrepAdj =
    homeMatchPrep === 'attacking' || homeMatchPrep === 'defensive'
      ? 0.95
      : homeMatchPrep === 'counter_attack'
      ? 0.85
      : 0;
  const awayPrepAdj =
    awayMatchPrep === 'attacking' || awayMatchPrep === 'defensive'
      ? 0.95
      : awayMatchPrep === 'counter_attack'
      ? 0.85
      : 0;

  // Combined effective team power including home advantage, chemistry, pressing, captaincy, red cards & momentum
  const homeAdj =
    homeStrength.overall +
    2.4 + // tangible home advantage
    (homeChemistry - 72) * 0.08 +
    homePress.effectivePressBonus -
    awayPress.fatigueExposure * 0.35 +
    homeMatchupEdge +
    homeCaptainLift +
    homePrepAdj +
    workingState.momentum * 2.2 -
    workingState.homeRedCardIds.length * 6.5;

  const awayAdj =
    awayStrength.overall +
    (awayChemistry - 72) * 0.08 +
    awayPress.effectivePressBonus -
    homePress.fatigueExposure * 0.35 +
    awayMatchupEdge +
    awayCaptainLift +
    awayPrepAdj -
    workingState.momentum * 2.2 -
    workingState.awayRedCardIds.length * 6.5;

  // Dynamic possession share grounded in midfield, sliders, passing style, approach, chemistry, pressing & red cards
  const homeApproach = homeTactics.approach ?? 'balanced';
  const awayApproach = awayTactics.approach ?? 'balanced';
  const homePassBonus =
    (homeTactics.passing === 'short' ? 3.2 : homeTactics.passing === 'direct' ? -2.2 : 0) +
    (50 - homeSliders.passingDirectness) * 0.08 +
    (homeApproach === 'possession' ? 4.2 : homeApproach === 'counter' ? -4.8 : 0) +
    (homeMatchPrep === 'possession' ? 2.4 : 0);
  const awayPassBonus =
    (awayTactics.passing === 'short' ? 3.2 : awayTactics.passing === 'direct' ? -2.2 : 0) +
    (50 - awaySliders.passingDirectness) * 0.08 +
    (awayApproach === 'possession' ? 4.2 : awayApproach === 'counter' ? -4.8 : 0) +
    (awayMatchPrep === 'possession' ? 2.4 : 0);

  const midDiff =
    homeStrength.midfield -
    awayStrength.midfield +
    (homePassBonus - awayPassBonus) +
    (homeChemistry - awayChemistry) * 0.14 +
    (homePress.effectivePressBonus - awayPress.effectivePressBonus) * 0.8 +
    (workingState.awayRedCardIds.length - workingState.homeRedCardIds.length) * 4.5 +
    workingState.momentum * 2.5 -
    weatherInfo.passPenalty * (homeTactics.passing === 'short' ? 0.5 : 0);

  const homePossShare = Math.min(73, Math.max(27, 51 + midDiff * 1.05 + (rng() * 8 - 4)));
  const blendedHomePoss = Math.round(
    (workingState.stats.homePossession * workingState.minute + homePossShare) / nextMinute
  );

  let homeGoals = workingState.homeGoals;
  let awayGoals = workingState.awayGoals;
  const stats = {
    ...workingState.stats,
    homePossession: blendedHomePoss,
    awayPossession: 100 - blendedHomePoss,
    homeSaves: workingState.stats.homeSaves ?? 0,
    awaySaves: workingState.stats.awaySaves ?? 0,
    homeKeyPasses: workingState.stats.homeKeyPasses ?? 0,
    awayKeyPasses: workingState.stats.awayKeyPasses ?? 0,
    homeTackles: workingState.stats.homeTackles ?? 0,
    awayTackles: workingState.stats.awayTackles ?? 0,
    homeInterceptions: workingState.stats.homeInterceptions ?? 0,
    awayInterceptions: workingState.stats.awayInterceptions ?? 0,
    homeDribbles: workingState.stats.homeDribbles ?? 0,
    awayDribbles: workingState.stats.awayDribbles ?? 0,
    homeOffsides: workingState.stats.homeOffsides ?? 0,
    awayOffsides: workingState.stats.awayOffsides ?? 0,
    homeFreeKicks: workingState.stats.homeFreeKicks ?? 0,
    awayFreeKicks: workingState.stats.awayFreeKicks ?? 0,
  };

  // Move ball dynamically
  const homeHasBall = rng() * 100 < homePossShare;
  let ballX = workingState.ballX;
  let ballY = Math.min(88, Math.max(12, workingState.ballY + (rng() * 34 - 17)));
  let momentum = workingState.momentum * 0.88 + (homeHasBall ? 0.08 : -0.08);

  if (homeHasBall) {
    ballX = Math.min(94, Math.max(35, 55 + rng() * 38));
  } else {
    ballX = Math.max(6, Math.min(65, 45 - rng() * 38));
  }

  // Action probability roll
  const actionRoll = rng();

  // Tempo & mentality sliders modify shot frequency within 0.152..0.198, preserving quiet & VAR test bands
  const tempoBoost =
    ((homeSliders.passingTempo + awaySliders.passingTempo) / 2 - 55) * 0.00045 +
    (homeTactics.mentality === 'attacking' || awayTactics.mentality === 'attacking' ? 0.012 : 0) +
    (homeTactics.pressing === 'high' || awayTactics.pressing === 'high' ? 0.008 : 0);
  const shotThreshold = Math.max(0.15, Math.min(0.198, 0.165 + tempoBoost));

  if (actionRoll < shotThreshold) {
    const attackingHome = rng() * Math.max(1, homeAdj + awayAdj) < homeAdj;
    const attClub = attackingHome ? homeLiveClub : awayLiveClub;
    const defClub = attackingHome ? awayLiveClub : homeLiveClub;
    const attTactics = attackingHome ? homeTactics : awayTactics;
    const defTactics = attackingHome ? awayTactics : homeTactics;
    const attEntries = attackingHome ? homeEntries : awayEntries;
    const defEntries = attackingHome ? awayEntries : homeEntries;
    const attStrength = attackingHome ? homeStrength : awayStrength;
    const defStrength = attackingHome ? awayStrength : homeStrength;
    const attChem = attackingHome ? homeChemistry : awayChemistry;
    const attApproach = attTactics.approach ?? 'balanced';
    const attPrep = attackingHome ? homeMatchPrep : awayMatchPrep;
    const defPrep = attackingHome ? awayMatchPrep : homeMatchPrep;
    const defPress = attackingHome ? awayPress : homePress;
    const matchupBonus = attackingHome ? homeMatchupEdge : awayMatchupEdge;
    const attSliders = attackingHome ? homeSliders : awaySliders;
    const defSliders = attackingHome ? awaySliders : homeSliders;
    const attCapLift = attackingHome ? homeCaptainLift : awayCaptainLift;

    const shooterRoles: PlayerRole[] =
      attApproach === 'wing_play' || attSliders.attackingWidth >= 74
        ? ['winger', 'striker', 'attacking_mid']
        : ['striker', 'winger', 'attacking_mid', 'central_mid'];
    const shooterEntry = pickRoleEntry(
      attEntries,
      shooterRoles,
      { sho: 0.52, pac: 0.24, dri: 0.24 },
      rng,
      undefined,
      ['poacher', 'inside_forward', 'complete_forward', 'target_man', 'pressing_forward', 'box_to_box'],
      (e) =>
        e.instructions.attacking === 'get_into_box' || e.instructions.attacking === 'stay_forward'
          ? 1.22
          : e.instructions.defensive === 'stay_back'
          ? 0.72
          : 1.0
    );
    const assisterRoles: PlayerRole[] =
      attApproach === 'wing_play' || attSliders.attackingWidth >= 74
        ? ['winger', 'fullback', 'attacking_mid', 'central_mid']
        : ['attacking_mid', 'central_mid', 'winger', 'fullback'];
    const assisterEntry = pickRoleEntry(
      attEntries,
      assisterRoles,
      { pas: 0.6, dri: 0.25, pac: 0.15 },
      rng,
      shooterEntry?.player.id,
      ['playmaker', 'wide_playmaker', 'attacking_fullback', 'wing_back', 'winger', 'deep_lying'],
      (e) =>
        e.instructions.passing === 'direct' || e.instructions.positioning === 'roam'
          ? 1.15
          : 1.0
    );
    const keeperEntry =
      defEntries.find((e) => e.role === 'goalkeeper') ?? defEntries[0];

    const shooter = shooterEntry?.player;
    const assister = assisterEntry?.player;
    const keeper = keeperEntry?.player;

    ballX = attackingHome ? 88 + rng() * 8 : 4 + rng() * 8;
    ballY =
      attApproach === 'wing_play' || attSliders.attackingWidth >= 72
        ? rng() < 0.5
          ? 24 + rng() * 14
          : 62 + rng() * 14
        : 36 + rng() * 28;

    // Counter-attacks & fatigued high-press / high-line opponent produce higher-quality xG chances
    const counterBoost =
      (attApproach === 'counter' || attSliders.buildUpSpeed >= 76) &&
      (defTactics.mentality === 'attacking' || defSliders.defensiveLine >= 68 || defPress.fatigueExposure > 0.8)
        ? 0.065
        : 0;
    const sweeperCut = keeperEntry?.detailedRole === 'sweeper_keeper' && defSliders.defensiveLine >= 68 ? 0.018 : 0;

    const shooterCond = shooterEntry?.condition;
    const keeperCond = keeperEntry?.condition;
    const shooterEdge =
      ((shooter?.attributes.sho ?? 74) * (shooterCond?.executionMultiplier ?? 1) -
        (keeper?.ovr ?? 74) * (keeperCond?.executionMultiplier ?? 1)) *
      0.0022;
    const attackEdge = (attStrength.attack - defStrength.defense) * 0.011;
    const chemEdge = (attChem - 72) * 0.0014;
    const prepShotEdge =
      (attPrep === 'attacking' ? 0.014 : attPrep === 'counter_attack' ? 0.01 : 0) -
      (defPrep === 'defensive' ? 0.014 : 0);
    const fatigueErr = shooterCond ? shooterCond.errorRiskBonus * 0.22 : 0;
    const momentumEdge = (attackingHome ? workingState.momentum : -workingState.momentum) * 0.025;

    const goalProb = Math.min(
      0.38,
      Math.max(
        0.09,
        0.195 +
          attackEdge +
          shooterEdge +
          chemEdge +
          Math.max(0, counterBoost - sweeperCut) * 0.45 +
          prepShotEdge +
          attCapLift * 0.004 +
          momentumEdge +
          weatherInfo.shotAccuracyOffset -
          fatigueErr
      )
    );
    const onTargetProb = Math.min(
      0.7,
      Math.max(0.34, 0.5 + attackEdge + shooterEdge * 0.8 + prepShotEdge + weatherInfo.shotAccuracyOffset - fatigueErr)
    );

    const xgValue = Number(
      Math.min(
        0.62,
        Math.max(
          0.05,
          goalProb * (0.72 + rng() * 0.56) +
            Math.max(0, counterBoost - sweeperCut) * 0.5 +
            Math.max(0, matchupBonus * 0.01)
        )
      ).toFixed(2)
    );

    if (attackingHome) {
      stats.homeShots += 1;
      stats.homeXG = Number((stats.homeXG + xgValue).toFixed(2));
    } else {
      stats.awayShots += 1;
      stats.awayXG = Number((stats.awayXG + xgValue).toFixed(2));
    }

    let pendingVar: VarReviewState | null = null;
    const varCount = workingState.varChecksCount ?? 0;
    const outcome = rng();

    if (outcome < goalProb && shooter) {
      if (varCount < 3 && nextMinute >= 4 && rng() < 0.22) {
        const isOffsideCheck = rng() < 0.62;
        const disallowed = rng() < 0.56;
        ballX = attackingHome ? 96 : 4;
        ballY = 50;
        pendingVar = {
          id: `var-${nextMinute}-goal-${events.length}`,
          minute: nextMinute,
          category: 'goal_check',
          categoryLabel: 'GOAL / NO GOAL',
          infractionLabel: isOffsideCheck
            ? 'POTENSI OFFSIDE FASE SERANGAN'
            : 'HANDBALL / PELANGGARAN PROSES GOL',
          team: attackingHome ? 'home' : 'away',
          subjectPlayerId: shooter.id,
          subjectPlayerName: shooter.name,
          assistPlayerId: assister?.id,
          initialCallText: `Bola dari ${shooter.name} masuk ke gawang ${defClub.shortName}! Namun wasit menunda kick-off untuk pemeriksaan VAR.`,
          decision: disallowed ? 'GOAL_DISALLOWED' : 'GOAL_AWARDED',
          decisionHeadline: disallowed
            ? isOffsideCheck
              ? 'NO GOAL — OFFSIDE'
              : 'NO GOAL — PELANGGARAN'
            : 'GOAL CONFIRMED',
          decisionDetail: disallowed
            ? isOffsideCheck
              ? `Posisi ${shooter.name} berada di belakang garis bek terakhir ${defClub.shortName} saat umpan dilepaskan.`
              : `Terdeteksi sentuhan tangan/pelanggaran oleh ${attClub.shortName} dalam fase serangan sebelum gol tercipta.`
            : `Pemeriksaan garis offside & fase serangan bersih. Gol ${shooter.name} dinyatakan sah oleh wasit.`,
          requiresOnFieldReview: !isOffsideCheck,
        };
        events.unshift({
          id: `ev-${nextMinute}-varinit-${events.length}`,
          minute: nextMinute,
          team: attackingHome ? 'home' : 'away',
          type: 'var',
          text: `VAR CHECK: Bola masuk oleh ${shooter.name} (${attClub.shortName}), memeriksa ${isOffsideCheck ? 'posisi offside' : 'dugaan pelanggaran fase serangan'}...`,
        });
      } else {
        if (attackingHome) {
          homeGoals += 1;
          stats.homeOnTarget += 1;
          momentum = 0.85;
        } else {
          awayGoals += 1;
          stats.awayOnTarget += 1;
          momentum = -0.85;
        }
        ballX = attackingHome ? 98 : 2;
        ballY = 50;

        nextRatings[shooter.id] = Math.min(9.9, Number(((nextRatings[shooter.id] ?? 6.5) + 1.1).toFixed(1)));
        if (assister) {
          nextRatings[assister.id] = Math.min(9.8, Number(((nextRatings[assister.id] ?? 6.5) + 0.6).toFixed(1)));
        }

        const roleText = shooterEntry
          ? DETAILED_ROLE_CATALOG[shooterEntry.detailedRole]?.label ?? getRoleLabelIndonesian(shooterEntry.role)
          : '';
        const assistText = assister ? ` (umpan ${assister.name})` : '';
        const tacticalOrigin =
          attApproach === 'counter'
            ? ' lewat serangan balik cepat'
            : attApproach === 'wing_play'
            ? ' dari tusukan sisi sayap'
            : '';
        events.unshift({
          id: `ev-${nextMinute}-g-${events.length}`,
          minute: nextMinute,
          team: attackingHome ? 'home' : 'away',
          type: 'goal',
          playerId: shooter.id,
          assistPlayerId: assister?.id,
          roleTag: roleText,
          text: `GOL! ${shooter.name} mencetak gol untuk ${attClub.name}${tacticalOrigin}${assistText}!`,
        });
      }
    } else if (outcome < onTargetProb) {
      if (attackingHome) {
        stats.homeOnTarget += 1;
        stats.awaySaves += 1;
        momentum = Math.min(1, momentum + 0.14);
      } else {
        stats.awayOnTarget += 1;
        stats.homeSaves += 1;
        momentum = Math.max(-1, momentum - 0.14);
      }
      if (keeper) {
        nextRatings[keeper.id] = Math.min(9.5, Number(((nextRatings[keeper.id] ?? 6.5) + 0.35).toFixed(1)));
      }
      events.unshift({
        id: `ev-${nextMinute}-sv-${events.length}`,
        minute: nextMinute,
        team: attackingHome ? 'home' : 'away',
        type: 'save',
        playerId: keeper?.id,
        text: `Peluang emas ${shooter?.name ?? attClub.shortName}! Kiper ${keeper?.name ?? defClub.shortName} melakukan penyelamatan gemilang.`,
      });
      if (rng() < 0.45) {
        if (attackingHome) stats.homeCorners += 1;
        else stats.awayCorners += 1;
        const attSp = resolveClubLeadershipAndSetPieces(attClub, attackingHome ? workingState.homeLineupIds : workingState.awayLineupIds).setPieces;
        const cornerTaker = attEntries.find((e) => e.player.id === attSp.cornerTakerId)?.player;
        const cornerTarget = attEntries.find((e) => e.player.id === attSp.cornerTargetId)?.player;
        const routineLabel =
          attSp.cornerRoutine === 'near_post'
            ? 'tiang dekat'
            : attSp.cornerRoutine === 'far_post'
            ? 'tiang jauh'
            : 'kombinasi pendek';
        const setPieceNote = cornerTaker
          ? ` Eksekutor ${cornerTaker.name} menyiapkan umpan ${routineLabel}${cornerTarget ? ` mengarah ke ${cornerTarget.name}` : ''}.`
          : '';
        events.unshift({
          id: `ev-${nextMinute}-cor-${events.length}`,
          minute: nextMinute,
          team: attackingHome ? 'home' : 'away',
          type: 'corner',
          playerId: cornerTaker?.id,
          text: `Tendangan sudut untuk ${attClub.shortName} setelah bola ditepis keluar garis.${setPieceNote}`,
        });
      }
    } else {
      if (rng() < 0.32) {
        if (attackingHome) stats.homeCorners += 1;
        else stats.awayCorners += 1;
        const attSp = resolveClubLeadershipAndSetPieces(attClub, attackingHome ? workingState.homeLineupIds : workingState.awayLineupIds).setPieces;
        const cornerTaker = attEntries.find((e) => e.player.id === attSp.cornerTakerId)?.player;
        events.unshift({
          id: `ev-${nextMinute}-cor-${events.length}`,
          minute: nextMinute,
          team: attackingHome ? 'home' : 'away',
          type: 'corner',
          playerId: cornerTaker?.id,
          text: `Bola tembakan ${shooter?.name ?? attClub.shortName} membentur bek, menghasilkan tendangan sudut untuk ${attClub.shortName}${cornerTaker ? ` (eksekutor ${cornerTaker.name})` : ''}.`,
        });
      } else if (rng() < 0.58) {
        events.unshift({
          id: `ev-${nextMinute}-ms-${events.length}`,
          minute: nextMinute,
          team: attackingHome ? 'home' : 'away',
          type: 'miss',
          playerId: shooter?.id,
          text: `Tembakan ${shooter?.name ?? attClub.shortName} masih melebar tipis di sisi gawang ${defClub.shortName}.`,
        });
      }
    }

    if (pendingVar) {
      return {
        ...workingState,
        minute: nextMinute,
        homeGoals,
        awayGoals,
        ballX,
        ballY,
        momentum,
        homeTactics,
        awayTactics,
        tacticalChangesCount,
        stats,
        events,
        playerStamina: nextStamina,
        playerRatings: nextRatings,
        pendingVar,
      };
    }
  } else if (actionRoll >= 0.18 && actionRoll < 0.415) {
    // Rich midfield/flank/defensive match events driven by formation, tactics, chemistry & attributes
    const actingHome = homeHasBall;
    const actClub = actingHome ? homeLiveClub : awayLiveClub;
    const oppClub = actingHome ? awayLiveClub : homeLiveClub;
    const actTactics = actingHome ? homeTactics : awayTactics;
    const oppTactics = actingHome ? awayTactics : homeTactics;
    const actEntries = actingHome ? homeEntries : awayEntries;
    const oppEntries = actingHome ? awayEntries : homeEntries;
    const oppPress = actingHome ? awayPress : homePress;
    const actApproach = actTactics.approach ?? 'balanced';

    const subRoll = rng();
    // High pressing opponent increases interception/tackle frequency while active; fatigued press leaks dribbles/key passes
    const oppPressDisruptChance = Math.min(
      0.56,
      0.28 + oppPress.effectivePressBonus * 0.055 - oppPress.fatigueExposure * 0.04
    );

    if (subRoll < oppPressDisruptChance * 0.55) {
      // Interception by defending team
      const interceptorEntry = pickRoleEntry(
        oppEntries,
        ['defensive_mid', 'central_mid', 'center_back', 'fullback'],
        { def: 0.55, pac: 0.25, pas: 0.2 },
        rng
      );
      if (interceptorEntry) {
        if (actingHome) {
          stats.awayInterceptions += 1;
          momentum = Math.max(-1, momentum - 0.1);
        } else {
          stats.homeInterceptions += 1;
          momentum = Math.min(1, momentum + 0.1);
        }
        nextRatings[interceptorEntry.player.id] = Math.min(
          9.4,
          Number(((nextRatings[interceptorEntry.player.id] ?? 6.5) + 0.15).toFixed(1))
        );
        if (rng() < 0.48) {
          events.unshift({
            id: `ev-${nextMinute}-int-${events.length}`,
            minute: nextMinute,
            team: actingHome ? 'away' : 'home',
            type: 'interception',
            playerId: interceptorEntry.player.id,
            text: `Intersep cerdas oleh ${interceptorEntry.player.name} (${oppClub.shortName}) memutus alur umpan ${actClub.shortName}.`,
          });
        }
      }
    } else if (subRoll < oppPressDisruptChance) {
      // Clean tackle by defending team
      const tacklerEntry = pickRoleEntry(
        oppEntries,
        ['fullback', 'center_back', 'defensive_mid', 'central_mid'],
        { def: 0.6, phy: 0.25, pac: 0.15 },
        rng
      );
      if (tacklerEntry) {
        if (actingHome) {
          stats.awayTackles += 1;
          momentum = Math.max(-1, momentum - 0.08);
        } else {
          stats.homeTackles += 1;
          momentum = Math.min(1, momentum + 0.08);
        }
        nextRatings[tacklerEntry.player.id] = Math.min(
          9.4,
          Number(((nextRatings[tacklerEntry.player.id] ?? 6.5) + 0.15).toFixed(1))
        );
        if (rng() < 0.42) {
          events.unshift({
            id: `ev-${nextMinute}-tkl-${events.length}`,
            minute: nextMinute,
            team: actingHome ? 'away' : 'home',
            type: 'tackle',
            playerId: tacklerEntry.player.id,
            text: `Tekel bersih ${tacklerEntry.player.name} (${oppClub.shortName}) merebut bola di area krusial.`,
          });
        }
      }
    } else if (subRoll < 0.68) {
      // Key pass by attacking team
      const creatorRoles: PlayerRole[] =
        actApproach === 'wing_play'
          ? ['winger', 'fullback', 'attacking_mid', 'central_mid']
          : ['attacking_mid', 'central_mid', 'winger', 'striker'];
      const creatorEntry = pickRoleEntry(
        actEntries,
        creatorRoles,
        { pas: 0.65, dri: 0.25, pac: 0.1 },
        rng
      );
      if (creatorEntry) {
        if (actingHome) {
          stats.homeKeyPasses += 1;
          momentum = Math.min(1, momentum + 0.11);
        } else {
          stats.awayKeyPasses += 1;
          momentum = Math.max(-1, momentum - 0.11);
        }
        nextRatings[creatorEntry.player.id] = Math.min(
          9.5,
          Number(((nextRatings[creatorEntry.player.id] ?? 6.5) + 0.18).toFixed(1))
        );
        if (rng() < 0.55) {
          events.unshift({
            id: `ev-${nextMinute}-kp-${events.length}`,
            minute: nextMinute,
            team: actingHome ? 'home' : 'away',
            type: 'key_pass',
            playerId: creatorEntry.player.id,
            text: `Umpan kunci ${creatorEntry.player.name} (${actClub.shortName}) membelah pertahanan ${oppClub.shortName}!`,
          });
        }
      }
    } else if (subRoll < 0.9 || actApproach === 'wing_play') {
      // Progressive dribble / flank breakthrough
      const dribblerEntry = pickRoleEntry(
        actEntries,
        ['winger', 'attacking_mid', 'fullback', 'striker'],
        { dri: 0.55, pac: 0.45 },
        rng
      );
      if (dribblerEntry) {
        if (actingHome) {
          stats.homeDribbles += 1;
          momentum = Math.min(1, momentum + 0.1);
        } else {
          stats.awayDribbles += 1;
          momentum = Math.max(-1, momentum - 0.1);
        }
        nextRatings[dribblerEntry.player.id] = Math.min(
          9.5,
          Number(((nextRatings[dribblerEntry.player.id] ?? 6.5) + 0.14).toFixed(1))
        );
        if (rng() < 0.46) {
          events.unshift({
            id: `ev-${nextMinute}-drb-${events.length}`,
            minute: nextMinute,
            team: actingHome ? 'home' : 'away',
            type: 'dribble',
            playerId: dribblerEntry.player.id,
            text: `Akselerasi dribel ${dribblerEntry.player.name} (${actClub.shortName}) melewati kawalan lawan di sisi lapangan.`,
          });
        }
      }
    } else {
      // Offside trap caught (higher with direct passing / high pressing line)
      const runnerEntry = pickRoleEntry(
        actEntries,
        ['striker', 'winger'],
        { pac: 0.65, sho: 0.35 },
        rng
      );
      if (runnerEntry) {
        if (actingHome) stats.homeOffsides += 1;
        else stats.awayOffsides += 1;
        if (rng() < 0.6 || actTactics.passing === 'direct') {
          events.unshift({
            id: `ev-${nextMinute}-off-${events.length}`,
            minute: nextMinute,
            team: actingHome ? 'home' : 'away',
            type: 'offside',
            playerId: runnerEntry.player.id,
            text: `Offside! ${runnerEntry.player.name} (${actClub.shortName}) terlalu cepat berlari mendahului garis bek ${oppClub.shortName}.`,
          });
        }
      }
    }
  } else if (actionRoll >= 0.48 && actionRoll < 0.62) {
    // Contested midfield duel / counter-press ball recovery for both teams
    const homePressWeight = Math.max(
      12,
      homeStrength.defense * 0.45 +
        homeStrength.midfield * 0.35 +
        homePress.effectivePressBonus * 4.5 -
        homePress.fatigueExposure * 2.5
    );
    const awayPressWeight = Math.max(
      12,
      awayStrength.defense * 0.45 +
        awayStrength.midfield * 0.35 +
        awayPress.effectivePressBonus * 4.5 -
        awayPress.fatigueExposure * 2.5
    );
    const winnerIsHome = rng() * (homePressWeight + awayPressWeight) < homePressWeight;
    const winClub = winnerIsHome ? homeLiveClub : awayLiveClub;
    const winEntries = winnerIsHome ? homeEntries : awayEntries;
    const isInterception = rng() < 0.5;

    const winnerEntry = pickRoleEntry(
      winEntries,
      isInterception
        ? ['defensive_mid', 'central_mid', 'center_back', 'fullback']
        : ['fullback', 'defensive_mid', 'central_mid', 'center_back'],
      isInterception ? { def: 0.5, pas: 0.25, pac: 0.25 } : { def: 0.55, phy: 0.3, pac: 0.15 },
      rng
    );

    if (winnerEntry) {
      if (isInterception) {
        if (winnerIsHome) {
          stats.homeInterceptions += 1;
          momentum = Math.min(1, momentum + 0.08);
        } else {
          stats.awayInterceptions += 1;
          momentum = Math.max(-1, momentum - 0.08);
        }
      } else {
        if (winnerIsHome) {
          stats.homeTackles += 1;
          momentum = Math.min(1, momentum + 0.08);
        } else {
          stats.awayTackles += 1;
          momentum = Math.max(-1, momentum - 0.08);
        }
      }
      nextRatings[winnerEntry.player.id] = Math.min(
        9.4,
        Number(((nextRatings[winnerEntry.player.id] ?? 6.5) + 0.12).toFixed(1))
      );
      if (rng() < 0.32) {
        events.unshift({
          id: `ev-${nextMinute}-${isInterception ? 'int' : 'tkl'}-${events.length}`,
          minute: nextMinute,
          team: winnerIsHome ? 'home' : 'away',
          type: isInterception ? 'interception' : 'tackle',
          playerId: winnerEntry.player.id,
          text: isInterception
            ? `Antisipasi ${winnerEntry.player.name} (${winClub.shortName}) memotong umpan di lini tengah.`
            : `Duel dimenangkan ${winnerEntry.player.name} (${winClub.shortName}) lewat tekel tepat waktu.`,
        });
      }
    }
  } else if (actionRoll > 0.938) {
    // Foul / Free Kick / Card event (fatigue, rain, and high pressing raise late-tackle risk)
    const homeFatigueFoul = homeAvgStamina < 58 ? 0.15 : 0;
    const awayFatigueFoul = awayAvgStamina < 58 ? 0.15 : 0;
    const homeFoulWeight =
      (homeTactics.pressing === 'high' ? 1.25 : 1) + homeFatigueFoul;
    const awayFoulWeight =
      (awayTactics.pressing === 'high' ? 1.25 : 1) + awayFatigueFoul;

    const foulByHome = rng() * (homeFoulWeight + awayFoulWeight) < homeFoulWeight;
    const foulClub = foulByHome ? homeLiveClub : awayLiveClub;
    const oppClub = foulByHome ? awayLiveClub : homeLiveClub;
    const activeEntries = foulByHome ? homeEntries : awayEntries;
    const offenderEntry = pickRoleEntry(
      activeEntries,
      ['defensive_mid', 'center_back', 'fullback', 'central_mid'],
      { phy: 0.4, def: 0.6 },
      rng
    );
    const offender = offenderEntry?.player;

    if (foulByHome) {
      stats.homeFouls += 1;
      stats.awayFreeKicks += 1;
    } else {
      stats.awayFouls += 1;
      stats.homeFreeKicks += 1;
    }

    if (offender) {
      const fatigueCardBump =
        (offenderEntry?.condition.isFatigued ? 0.08 : 0) +
        (weatherInfo.foulMultiplier > 1.1 ? 0.04 : 0);
      const cardRoll = rng();
      if (cardRoll < 0.34 + fatigueCardBump) {
        nextRatings[offender.id] = Math.max(4.8, Number(((nextRatings[offender.id] ?? 6.5) - 0.25).toFixed(1)));
        events.unshift({
          id: `ev-${nextMinute}-yc-${events.length}`,
          minute: nextMinute,
          team: foulByHome ? 'home' : 'away',
          type: 'yellow',
          playerId: offender.id,
          text: `Kartu kuning untuk ${offender.name} (${foulClub.shortName}) setelah pelanggaran terlambat.`,
        });
      } else if (cardRoll < 0.37 + fatigueCardBump * 0.4 && nextMinute > 25) {
        if (foulByHome) {
          workingState = {
            ...workingState,
            homeRedCardIds: [...workingState.homeRedCardIds, offender.id],
          };
          momentum = -0.65;
        } else {
          workingState = {
            ...workingState,
            awayRedCardIds: [...workingState.awayRedCardIds, offender.id],
          };
          momentum = 0.65;
        }
        nextRatings[offender.id] = Math.max(4.0, Number(((nextRatings[offender.id] ?? 6.5) - 1.2).toFixed(1)));
        events.unshift({
          id: `ev-${nextMinute}-rc-${events.length}`,
          minute: nextMinute,
          team: foulByHome ? 'home' : 'away',
          type: 'red',
          playerId: offender.id,
          text: `KARTU MERAH! ${offender.name} (${foulClub.name}) harus meninggalkan lapangan.`,
        });
      } else {
        const oppEntries = foulByHome ? awayEntries : homeEntries;
        const oppSp = resolveClubLeadershipAndSetPieces(
          oppClub,
          foulByHome ? workingState.awayLineupIds : workingState.homeLineupIds
        ).setPieces;
        const fkTaker = oppEntries.find((e) => e.player.id === oppSp.freeKickTakerId)?.player;
        const fkLabel =
          oppSp.freeKickRoutine === 'direct'
            ? 'tembakan langsung'
            : oppSp.freeKickRoutine === 'cross'
            ? 'umpan silang ke kotak'
            : 'eksekusi pendek';
        events.unshift({
          id: `ev-${nextMinute}-fk-${events.length}`,
          minute: nextMinute,
          team: foulByHome ? 'away' : 'home',
          type: 'free_kick',
          playerId: fkTaker?.id ?? offender.id,
          text: `Tendangan bebas untuk ${oppClub.shortName} usai pelanggaran ${offender.name}${fkTaker ? ` (${fkTaker.name} bersiap ${fkLabel})` : ''}.`,
        });
      }
    }
  } else if (actionRoll > 0.905 && actionRoll <= 0.918 && nextMinute > 12) {
    // Injury event with severity tiers (driven by fatigue & physicality)
    const injByHome = rng() < (homeAvgStamina < awayAvgStamina ? 0.56 : 0.44);
    const injClub = injByHome ? homeLiveClub : awayLiveClub;
    const activeEntries = injByHome ? homeEntries : awayEntries;
    const candidateEntry = pickRoleEntry(
      activeEntries,
      ['striker', 'winger', 'central_mid', 'fullback', 'center_back'],
      { pac: 0.5, dri: 0.5 },
      rng
    );
    const injured = candidateEntry?.player;

    if (injured && candidateEntry) {
      const sevRoll = rng() * candidateEntry.condition.injuryRiskMultiplier;
      const severity: InjurySeverity =
        sevRoll > 1.55 ? 'serious' : sevRoll > 0.95 ? 'moderate' : 'minor';
      const stamLoss = severity === 'serious' ? 32 : severity === 'moderate' ? 20 : 10;
      nextStamina[injured.id] = Math.max(15, (nextStamina[injured.id] ?? 75) - stamLoss);

      if (severity !== 'minor') {
        if (injByHome && !homeInjuredIds.includes(injured.id)) {
          workingState = {
            ...workingState,
            homeInjuredIds: [...homeInjuredIds, injured.id],
          };
        } else if (!injByHome && !awayInjuredIds.includes(injured.id)) {
          workingState = {
            ...workingState,
            awayInjuredIds: [...awayInjuredIds, injured.id],
          };
        }
      }

      const sevText =
        severity === 'serious'
          ? `Cedera serius: ${injured.name} (${injClub.shortName}) kesakitan parah di otot paha dan butuh pergantian segera.`
          : severity === 'moderate'
          ? `Cedera sedang: ${injured.name} (${injClub.shortName}) mengalami gangguan engkel dan performanya menurun.`
          : `Cedera ringan: ${injured.name} (${injClub.shortName}) mendapat perawatan medis setelah benturan di lapangan.`;

      events.unshift({
        id: `ev-${nextMinute}-inj-${events.length}`,
        minute: nextMinute,
        team: injByHome ? 'home' : 'away',
        type: 'injury',
        playerId: injured.id,
        severity,
        text: sevText,
      });
    }
  } else if (
    actionRoll >= 0.87 &&
    actionRoll <= 0.902 &&
    nextMinute >= 6 &&
    nextMinute <= 89 &&
    (workingState.varChecksCount ?? 0) < 3
  ) {
    // Remaining 3 real-world IFAB VAR Categories: Penalty/No Penalty, Direct Red Card, Mistaken Identity
    const varTypeRoll = rng();
    const incidentTeamHome = rng() < 0.5;
    const homeActivePlayers = homeEntries.map((e) => e.player);
    const awayActivePlayers = awayEntries.map((e) => e.player);

    if (varTypeRoll < 0.56) {
      const attClub = incidentTeamHome ? homeLiveClub : awayLiveClub;
      const defClub = incidentTeamHome ? awayLiveClub : homeLiveClub;
      const attPlayers = incidentTeamHome ? homeActivePlayers : awayActivePlayers;
      const defPlayers = incidentTeamHome ? awayActivePlayers : homeActivePlayers;
      const attacker = pickWeightedPlayer(attPlayers, ['FWD', 'MID'], rng);
      const defender = pickWeightedPlayer(defPlayers, ['DEF', 'MID'], rng);
      const isHandball = rng() < 0.42;
      const awardPenalty = rng() < 0.58;

      if (incidentTeamHome) stats.awayFouls += awardPenalty ? 1 : 0;
      else stats.homeFouls += awardPenalty ? 1 : 0;

      ballX = incidentTeamHome ? 91 : 9;
      ballY = 48;

      const pendingVar: VarReviewState = {
        id: `var-${nextMinute}-pen-${events.length}`,
        minute: nextMinute,
        category: 'penalty_check',
        categoryLabel: 'PENALTY / NO PENALTY',
        infractionLabel: isHandball
          ? 'HANDBALL BEK DI KOTAK PENALTI'
          : 'PELANGGARAN DI KOTAK PENALTI',
        team: incidentTeamHome ? 'home' : 'away',
        subjectPlayerId: defender?.id,
        subjectPlayerName: defender?.name ?? defClub.shortName,
        initialCallText: `Insiden di kotak penalti ${defClub.shortName} melibatkan ${attacker?.name ?? attClub.shortName} dan ${defender?.name ?? defClub.shortName}. VAR memanggil wasit.`,
        decision: awardPenalty ? 'PENALTY_AWARDED' : 'NO_PENALTY',
        decisionHeadline: awardPenalty ? 'PENALTY AWARDED' : 'NO PENALTY',
        decisionDetail: awardPenalty
          ? isHandball
            ? `Tangan ${defender?.name ?? defClub.shortName} dalam posisi tidak wajar memblokir bola di area penalti.`
            : `Kontak jelas oleh ${defender?.name ?? defClub.shortName} menjatuhkan ${attacker?.name ?? attClub.shortName} di kotak terlarang.`
          : isHandball
          ? `Lengan ${defender?.name ?? defClub.shortName} menempel di badan sesuai posisi alami; bukan handball.`
          : `Pelanggaran terjadi di luar garis kotak penalti / sentuhan terlalu minimal untuk penalti.`,
        requiresOnFieldReview: true,
      };

      events.unshift({
        id: `ev-${nextMinute}-varpen-${events.length}`,
        minute: nextMinute,
        team: incidentTeamHome ? 'home' : 'away',
        type: 'var',
        text: `VAR CHECK: Insiden di kotak penalti ${defClub.shortName}! Memeriksa potensi ${isHandball ? 'handball' : 'pelanggaran penalti'}...`,
      });

      return {
        ...workingState,
        minute: nextMinute,
        ballX,
        ballY,
        momentum,
        homeTactics,
        awayTactics,
        stats,
        events,
        playerStamina: nextStamina,
        playerRatings: nextRatings,
        pendingVar,
      };
    } else if (varTypeRoll < 0.86) {
      const foulClub = incidentTeamHome ? homeLiveClub : awayLiveClub;
      const activePool = incidentTeamHome ? homeActivePlayers : awayActivePlayers;
      const offender = pickWeightedPlayer(activePool, ['DEF', 'MID'], rng);

      if (offender) {
        if (incidentTeamHome) stats.homeFouls += 1;
        else stats.awayFouls += 1;

        const isDogso = rng() < 0.35;
        const confirmRed = rng() < 0.52;

        const pendingVar: VarReviewState = {
          id: `var-${nextMinute}-red-${events.length}`,
          minute: nextMinute,
          category: 'red_card_check',
          categoryLabel: 'DIRECT RED CARD',
          infractionLabel: isDogso
            ? 'DOGSO (GAGALKAN PELUANG GOL BERSIH)'
            : 'PELANGGARAN KERAS (SERIOUS FOUL PLAY)',
          team: incidentTeamHome ? 'home' : 'away',
          subjectPlayerId: offender.id,
          subjectPlayerName: offender.name,
          initialCallText: `Tekel keras dari ${offender.name} (${foulClub.shortName})! VAR merekomendasikan peninjauan potensi kartu merah langsung.`,
          decision: confirmRed ? 'RED_CARD' : 'NO_RED_CARD',
          decisionHeadline: confirmRed ? 'RED CARD GIVEN' : 'YELLOW CARD ONLY',
          decisionDetail: confirmRed
            ? isDogso
              ? `${offender.name} menggagalkan peluang mencetak gol yang jelas sebagai pemain bertahan terakhir.`
              : `Tekel ${offender.name} membahayakan keselamatan lawan dengan intensitas tinggi — kartu merah langsung.`
            : `Intensitas tekel tidak memenuhi ambang kartu merah langsung; wasit memutuskan kartu kuning saja.`,
          requiresOnFieldReview: true,
        };

        events.unshift({
          id: `ev-${nextMinute}-varred-${events.length}`,
          minute: nextMinute,
          team: incidentTeamHome ? 'home' : 'away',
          type: 'var',
          text: `VAR CHECK: Wasit meninjau monitor lapangan untuk potensi kartu merah langsung ${offender.name} (${foulClub.shortName}).`,
        });

        return {
          ...workingState,
          minute: nextMinute,
          ballX,
          ballY,
          momentum,
          homeTactics,
          awayTactics,
          stats,
          events,
          playerStamina: nextStamina,
          playerRatings: nextRatings,
          pendingVar,
        };
      }
    } else {
      const foulClub = incidentTeamHome ? homeLiveClub : awayLiveClub;
      const activePool = incidentTeamHome ? homeActivePlayers : awayActivePlayers;
      const wrongPlayer = pickWeightedPlayer(activePool, ['DEF', 'MID'], rng);
      const rightPlayer = activePool.find((p) => p.id !== wrongPlayer?.id && p.position !== 'GK');

      if (wrongPlayer && rightPlayer) {
        if (incidentTeamHome) stats.homeFouls += 1;
        else stats.awayFouls += 1;

        const pendingVar: VarReviewState = {
          id: `var-${nextMinute}-mi-${events.length}`,
          minute: nextMinute,
          category: 'mistaken_identity',
          categoryLabel: 'MISTAKEN IDENTITY',
          infractionLabel: 'SALAH IDENTITAS PENERIMA KARTU',
          team: incidentTeamHome ? 'home' : 'away',
          subjectPlayerId: wrongPlayer.id,
          subjectPlayerName: wrongPlayer.name,
          correctPlayerId: rightPlayer.id,
          correctPlayerName: rightPlayer.name,
          initialCallText: `Wasit awalnya mengacungkan kartu ke ${wrongPlayer.name} (${foulClub.shortName}), namun ruang VAR mendeteksi pelaku sebenarnya berbeda.`,
          decision: 'MISTAKEN_IDENTITY_FIXED',
          decisionHeadline: 'IDENTITY CORRECTED',
          decisionDetail: `Sesuai protokol VAR kesalahan identitas, kartu kuning dialihkan dari ${wrongPlayer.name} kepada ${rightPlayer.name}.`,
          requiresOnFieldReview: false,
        };

        events.unshift({
          id: `ev-${nextMinute}-varmi-${events.length}`,
          minute: nextMinute,
          team: incidentTeamHome ? 'home' : 'away',
          type: 'var',
          text: `VAR CHECK: Pemeriksaan identitas pemain pelanggar ${foulClub.shortName} (${wrongPlayer.name} vs ${rightPlayer.name})...`,
        });

        return {
          ...workingState,
          minute: nextMinute,
          ballX,
          ballY,
          momentum,
          homeTactics,
          awayTactics,
          stats,
          events,
          playerStamina: nextStamina,
          playerRatings: nextRatings,
          pendingVar,
        };
      }
    }
  }

  let isHalfTime = workingState.isHalfTime;
  let isFullTime = false;
  let halfTimeAvgStamina = workingState.halfTimeAvgStamina;

  if (nextMinute === 45 && !workingState.isHalfTime) {
    isHalfTime = true;
    ballX = 50;
    ballY = 50;
    halfTimeAvgStamina = {
      home: Math.round(homeAvgStamina),
      away: Math.round(awayAvgStamina),
    };
    events.unshift({
      id: `ev-ht-${workingState.fixtureId}`,
      minute: 45,
      team: 'neutral',
      type: 'halftime',
      text: `Babak pertama usai. Skor sementara ${homeClub.shortName} ${homeGoals} - ${awayGoals} ${awayClub.shortName}.`,
    });
  } else if (nextMinute >= 90) {
    isFullTime = true;
    isHalfTime = false;
    ballX = 50;
    ballY = 50;
    events.unshift({
      id: `ev-ft-${workingState.fixtureId}`,
      minute: 90,
      team: 'neutral',
      type: 'fulltime',
      text: `Peluit panjang berbunyi! Hasil akhir: ${homeClub.name} ${homeGoals} - ${awayGoals} ${awayClub.name}.`,
    });
  }

  return {
    ...workingState,
    minute: nextMinute,
    isHalfTime,
    isFullTime,
    homeGoals,
    awayGoals,
    ballX,
    ballY,
    momentum: Number(Math.max(-1, Math.min(1, momentum)).toFixed(2)),
    homeTactics,
    awayTactics,
    halfTimeAvgStamina,
    tacticalChangesCount,
    stats,
    events,
    playerStamina: nextStamina,
    playerRatings: nextRatings,
  };
}

export function applySubstitution(
  state: LiveMatchState,
  side: 'home' | 'away',
  outPlayerId: string,
  inPlayerId: string,
  club: Club
): LiveMatchState {
  const subsUsed = side === 'home' ? state.homeSubsUsed : state.awaySubsUsed;
  const lineup = side === 'home' ? [...state.homeLineupIds] : [...state.awayLineupIds];
  const redCards = side === 'home' ? state.homeRedCardIds : state.awayRedCardIds;

  if (subsUsed >= 5) return state;
  if (redCards.includes(outPlayerId) || lineup.includes(inPlayerId)) return state;

  const slotIdx = lineup.indexOf(outPlayerId);
  if (slotIdx === -1) return state;

  lineup[slotIdx] = inPlayerId;
  const outP = club.players.find((p) => p.id === outPlayerId);
  const inP = club.players.find((p) => p.id === inPlayerId);
  const slot = FORMATIONS[club.tactics.formation][slotIdx];
  const slotRole = slot ? getRoleLabelIndonesian(getSlotRole(slot.roleLabel)) : 'Lapangan';

  let tacticalImpact = '';
  if (inP && outP) {
    if (inP.attributes.pac - outP.attributes.pac >= 5 && (slot?.roleLabel.includes('W') || slot?.roleLabel.includes('B') || slot?.roleLabel.includes('M'))) {
      tacticalImpact = ` menambah kecepatan di sektor ${slotRole}`;
    } else if (inP.position === 'DEF' || (inP.position === 'MID' && inP.attributes.def >= 76 && outP.position === 'FWD')) {
      tacticalImpact = ' memperkuat keseimbangan bertahan';
    } else if (inP.position === 'FWD' && outP.position !== 'FWD') {
      tacticalImpact = ' menambah ancaman di kotak penalti';
    } else {
      tacticalImpact = ` menyegarkan peran ${slotRole}`;
    }
  }

  const subEvent: MatchEvent = {
    id: `ev-sub-${state.minute}-${inPlayerId}`,
    minute: Math.max(1, state.minute),
    team: side,
    type: 'sub',
    playerId: inPlayerId,
    roleTag: slotRole,
    text: `Pergantian (${club.shortName}): ${inP?.name ?? 'Masuk'} menggantikan ${outP?.name ?? 'Keluar'}${tacticalImpact ? ` untuk${tacticalImpact}` : ''}.`,
  };

  const momentumBoost = side === 'home' ? 0.1 : -0.1;

  return {
    ...state,
    homeLineupIds: side === 'home' ? lineup : state.homeLineupIds,
    awayLineupIds: side === 'away' ? lineup : state.awayLineupIds,
    homeSubsUsed: side === 'home' ? subsUsed + 1 : state.homeSubsUsed,
    awaySubsUsed: side === 'away' ? subsUsed + 1 : state.awaySubsUsed,
    momentum: Math.max(-1, Math.min(1, Number((state.momentum + momentumBoost).toFixed(2)))),
    events: [subEvent, ...state.events],
  };
}

export function resolveVarReview(
  state: LiveMatchState,
  homeClub: Club,
  awayClub: Club,
  rng: () => number = Math.random
): LiveMatchState {
  const varReview = state.pendingVar;
  if (!varReview) return state;

  const isHome = varReview.team === 'home';
  const club = isHome ? homeClub : awayClub;
  const oppClub = isHome ? awayClub : homeClub;

  let homeGoals = state.homeGoals;
  let awayGoals = state.awayGoals;
  let ballX = state.ballX;
  let ballY = state.ballY;
  let momentum = state.momentum;
  const stats = {
    ...state.stats,
    homeSaves: state.stats.homeSaves ?? 0,
    awaySaves: state.stats.awaySaves ?? 0,
  };
  const nextRatings = { ...state.playerRatings };
  const homeRedCardIds = [...state.homeRedCardIds];
  const awayRedCardIds = [...state.awayRedCardIds];
  const events: MatchEvent[] = [...state.events];

  const m = varReview.minute;

  if (varReview.decision === 'GOAL_AWARDED') {
    if (isHome) {
      homeGoals += 1;
      stats.homeOnTarget += 1;
      momentum = 0.9;
    } else {
      awayGoals += 1;
      stats.awayOnTarget += 1;
      momentum = -0.9;
    }
    ballX = isHome ? 98 : 2;
    ballY = 50;

    if (varReview.subjectPlayerId) {
      nextRatings[varReview.subjectPlayerId] = Math.min(
        9.9,
        Number(((nextRatings[varReview.subjectPlayerId] ?? 6.5) + 1.1).toFixed(1))
      );
    }
    if (varReview.assistPlayerId) {
      nextRatings[varReview.assistPlayerId] = Math.min(
        9.8,
        Number(((nextRatings[varReview.assistPlayerId] ?? 6.5) + 0.6).toFixed(1))
      );
    }

    const assister = varReview.assistPlayerId
      ? club.players.find((p) => p.id === varReview.assistPlayerId)
      : undefined;
    const assistText = assister ? ` (umpan ${assister.name})` : '';

    events.unshift({
      id: `ev-${m}-vardec-${events.length}`,
      minute: m,
      team: varReview.team,
      type: 'var',
      text: `VAR DECISION: ${varReview.decisionHeadline}! ${varReview.decisionDetail}`,
    });
    events.unshift({
      id: `ev-${m}-g-var-${events.length}`,
      minute: m,
      team: varReview.team,
      type: 'goal',
      playerId: varReview.subjectPlayerId,
      assistPlayerId: varReview.assistPlayerId,
      text: `GOL SAH (VAR)! ${varReview.subjectPlayerName} mencetak gol untuk ${club.name}${assistText}!`,
    });
  } else if (varReview.decision === 'GOAL_DISALLOWED') {
    ballX = isHome ? 72 : 28;
    ballY = 50;
    momentum = isHome ? -0.35 : 0.35;
    if (varReview.subjectPlayerId) {
      nextRatings[varReview.subjectPlayerId] = Math.max(
        5.0,
        Number(((nextRatings[varReview.subjectPlayerId] ?? 6.5) - 0.2).toFixed(1))
      );
    }
    events.unshift({
      id: `ev-${m}-vardec-${events.length}`,
      minute: m,
      team: varReview.team,
      type: 'var',
      text: `VAR DECISION: ${varReview.decisionHeadline}! Gol ${varReview.subjectPlayerName} (${club.shortName}) dianulir. ${varReview.decisionDetail}`,
    });
  } else if (varReview.decision === 'PENALTY_AWARDED') {
    const attActive = club.players.filter(
      (p) =>
        (isHome ? state.homeLineupIds : state.awayLineupIds).includes(p.id) &&
        !(isHome ? homeRedCardIds : awayRedCardIds).includes(p.id)
    );
    const defActive = oppClub.players.filter((p) =>
      (isHome ? state.awayLineupIds : state.homeLineupIds).includes(p.id)
    );
    const attSetPieces = resolveClubLeadershipAndSetPieces(
      club,
      isHome ? state.homeLineupIds : state.awayLineupIds
    ).setPieces;
    const taker =
      attActive.find((p) => p.id === attSetPieces.penaltyTakerId) ??
      attActive.find((p) => p.id === attSetPieces.penaltyBackupId) ??
      [...attActive].sort((a, b) => b.attributes.sho - a.attributes.sho)[0] ??
      pickWeightedPlayer(attActive, ['FWD', 'MID'], rng);
    const keeper = defActive.find((p) => p.position === 'GK') ?? defActive[0];

    events.unshift({
      id: `ev-${m}-vardec-${events.length}`,
      minute: m,
      team: varReview.team,
      type: 'var',
      text: `VAR DECISION: ${varReview.decisionHeadline} untuk ${club.name}! ${varReview.decisionDetail}`,
    });

    if (isHome) {
      stats.homeShots += 1;
      stats.homeOnTarget += 1;
      stats.homeXG = Number((stats.homeXG + 0.76).toFixed(2));
    } else {
      stats.awayShots += 1;
      stats.awayOnTarget += 1;
      stats.awayXG = Number((stats.awayXG + 0.76).toFixed(2));
    }

    const penProb = Math.min(
      0.88,
      Math.max(0.65, 0.76 + ((taker?.attributes.sho ?? 75) - (keeper?.ovr ?? 75)) * 0.004)
    );
    const scored = rng() < penProb;

    if (scored && taker) {
      if (isHome) {
        homeGoals += 1;
        momentum = 0.95;
      } else {
        awayGoals += 1;
        momentum = -0.95;
      }
      ballX = isHome ? 98 : 2;
      ballY = 50;
      nextRatings[taker.id] = Math.min(9.9, Number(((nextRatings[taker.id] ?? 6.5) + 0.9).toFixed(1)));
      events.unshift({
        id: `ev-${m}-gpen-${events.length}`,
        minute: m,
        team: varReview.team,
        type: 'goal',
        playerId: taker.id,
        text: `GOL PENALTI! ${taker.name} mengeksekusi penalti hasil keputusan VAR dengan sempurna untuk ${club.name}!`,
      });
    } else {
      ballX = isHome ? 88 : 12;
      ballY = 48;
      if (isHome) stats.awaySaves += 1;
      else stats.homeSaves += 1;
      if (keeper) {
        nextRatings[keeper.id] = Math.min(9.7, Number(((nextRatings[keeper.id] ?? 6.5) + 0.7).toFixed(1)));
      }
      events.unshift({
        id: `ev-${m}-svpen-${events.length}`,
        minute: m,
        team: varReview.team,
        type: 'save',
        playerId: keeper?.id,
        text: `PENALTI DIGAGALKAN! Eksekusi ${taker?.name ?? club.shortName} ditepis brilian oleh ${keeper?.name ?? oppClub.shortName}!`,
      });
    }
  } else if (varReview.decision === 'NO_PENALTY') {
    ballX = isHome ? 78 : 22;
    ballY = 50;
    events.unshift({
      id: `ev-${m}-vardec-${events.length}`,
      minute: m,
      team: varReview.team,
      type: 'var',
      text: `VAR DECISION: ${varReview.decisionHeadline}. ${varReview.decisionDetail}`,
    });
  } else if (varReview.decision === 'RED_CARD') {
    if (varReview.subjectPlayerId) {
      if (isHome && !homeRedCardIds.includes(varReview.subjectPlayerId)) {
        homeRedCardIds.push(varReview.subjectPlayerId);
      } else if (!isHome && !awayRedCardIds.includes(varReview.subjectPlayerId)) {
        awayRedCardIds.push(varReview.subjectPlayerId);
      }
      nextRatings[varReview.subjectPlayerId] = Math.max(
        4.2,
        Number(((nextRatings[varReview.subjectPlayerId] ?? 6.5) - 1.2).toFixed(1))
      );
    }
    momentum = isHome ? -0.65 : 0.65;
    events.unshift({
      id: `ev-${m}-vardec-${events.length}`,
      minute: m,
      team: varReview.team,
      type: 'var',
      text: `VAR DECISION: ${varReview.decisionHeadline}! ${varReview.decisionDetail}`,
    });
    events.unshift({
      id: `ev-${m}-rc-var-${events.length}`,
      minute: m,
      team: varReview.team,
      type: 'red',
      playerId: varReview.subjectPlayerId,
      text: `KARTU MERAH (VAR)! ${varReview.subjectPlayerName} (${club.name}) diusir keluar lapangan.`,
    });
  } else if (varReview.decision === 'NO_RED_CARD') {
    events.unshift({
      id: `ev-${m}-vardec-${events.length}`,
      minute: m,
      team: varReview.team,
      type: 'var',
      text: `VAR DECISION: ${varReview.decisionHeadline}. ${varReview.decisionDetail}`,
    });
    if (varReview.subjectPlayerId) {
      events.unshift({
        id: `ev-${m}-yc-var-${events.length}`,
        minute: m,
        team: varReview.team,
        type: 'yellow',
        playerId: varReview.subjectPlayerId,
        text: `Kartu kuning untuk ${varReview.subjectPlayerName} (${club.shortName}) setelah tinjauan VAR batal memberi kartu merah.`,
      });
    }
  } else if (varReview.decision === 'MISTAKEN_IDENTITY_FIXED') {
    events.unshift({
      id: `ev-${m}-vardec-${events.length}`,
      minute: m,
      team: varReview.team,
      type: 'var',
      text: `VAR DECISION: ${varReview.decisionHeadline}. ${varReview.decisionDetail}`,
    });
    if (varReview.correctPlayerId) {
      events.unshift({
        id: `ev-${m}-yc-mi-${events.length}`,
        minute: m,
        team: varReview.team,
        type: 'yellow',
        playerId: varReview.correctPlayerId,
        text: `Kartu kuning dikoreksi VAR kepada ${varReview.correctPlayerName ?? 'pemain pelanggar'} (${club.shortName}).`,
      });
    }
  }

  let isHalfTime = state.isHalfTime;
  let isFullTime = state.isFullTime;
  if (state.minute === 45 && !state.isHalfTime) {
    isHalfTime = true;
    ballX = 50;
    ballY = 50;
    events.unshift({
      id: `ev-ht-${state.fixtureId}`,
      minute: 45,
      team: 'neutral',
      type: 'halftime',
      text: `Babak pertama usai. Skor sementara ${homeClub.shortName} ${homeGoals} - ${awayGoals} ${awayClub.shortName}.`,
    });
  } else if (state.minute >= 90 && !state.isFullTime) {
    isFullTime = true;
    isHalfTime = false;
    ballX = 50;
    ballY = 50;
    events.unshift({
      id: `ev-ft-${state.fixtureId}`,
      minute: 90,
      team: 'neutral',
      type: 'fulltime',
      text: `Peluit panjang berbunyi! Hasil akhir: ${homeClub.name} ${homeGoals} - ${awayGoals} ${awayClub.name}.`,
    });
  }

  return {
    ...state,
    isHalfTime,
    isFullTime,
    homeGoals,
    awayGoals,
    homeRedCardIds,
    awayRedCardIds,
    ballX,
    ballY,
    momentum,
    stats,
    events,
    playerRatings: nextRatings,
    pendingVar: null,
    varChecksCount: (state.varChecksCount ?? 0) + 1,
  };
}

export function simulateQuickMatch(
  fixture: Fixture,
  homeClub: Club,
  awayClub: Club,
  rng: () => number = Math.random
): Fixture {
  let sim = createLiveMatch(fixture, homeClub, awayClub, rng);
  let safety = 0;
  while (!sim.isFullTime && safety < 140) {
    sim = stepMatchMinute(sim, homeClub, awayClub, rng);
    if (sim.pendingVar) {
      sim = resolveVarReview(sim, homeClub, awayClub, rng);
    }
    safety += 1;
  }
  return {
    ...fixture,
    played: true,
    homeGoals: sim.homeGoals,
    awayGoals: sim.awayGoals,
    events: sim.events,
  };
}

export interface GoalCelebration {
  eventId: string;
  minute: number;
  scoringTeam: 'home' | 'away';
  scoringClub: Club;
  isUserGoal: boolean;
  scorerName: string;
  assistName?: string;
  homeShortName: string;
  awayShortName: string;
  homeGoals: number;
  awayGoals: number;
}

export function extractLatestGoalCelebration(
  state: LiveMatchState,
  homeClub: Club,
  awayClub: Club,
  userClubId: string
): GoalCelebration | null {
  const goalEvent = state.events.find((ev) => ev.type === 'goal');
  if (!goalEvent || (goalEvent.team !== 'home' && goalEvent.team !== 'away')) {
    return null;
  }

  const scoringClub = goalEvent.team === 'home' ? homeClub : awayClub;
  const scorer = goalEvent.playerId
    ? scoringClub.players.find((p) => p.id === goalEvent.playerId)
    : undefined;
  const assister = goalEvent.assistPlayerId
    ? scoringClub.players.find((p) => p.id === goalEvent.assistPlayerId)
    : undefined;

  return {
    eventId: goalEvent.id,
    minute: goalEvent.minute,
    scoringTeam: goalEvent.team,
    scoringClub,
    isUserGoal: scoringClub.id === userClubId,
    scorerName: scorer?.name ?? scoringClub.name,
    assistName: assister?.name,
    homeShortName: homeClub.shortName,
    awayShortName: awayClub.shortName,
    homeGoals: state.homeGoals,
    awayGoals: state.awayGoals,
  };
}

export interface MatchHighlightEvent {
  id: string;
  minute: number;
  type: 'goal' | 'yellow' | 'red' | 'injury' | 'var' | 'sub';
  categoryLabel: string;
  teamShortName: string;
  text: string;
}

export interface MatchHighlightsSummary {
  summaryText: string;
  tacticalReasons: string[];
  counts: {
    goals: number;
    yellowCards: number;
    redCards: number;
    injuries: number;
    varReviews: number;
    substitutions: number;
  };
  keyEvents: MatchHighlightEvent[];
}

export function buildMatchHighlights(
  state: LiveMatchState,
  homeClub: Club,
  awayClub: Club
): MatchHighlightsSummary {
  const highlightTypes = new Set(['goal', 'yellow', 'red', 'injury', 'var', 'sub']);
  const chronological = [...state.events]
    .filter((ev) => highlightTypes.has(ev.type))
    .filter((ev) => ev.type !== 'var' || ev.text.startsWith('VAR DECISION:'))
    .sort((a, b) => a.minute - b.minute);

  let goals = 0;
  let yellowCards = 0;
  let redCards = 0;
  let injuries = 0;
  let varReviews = 0;
  let substitutions = 0;

  const keyEvents: MatchHighlightEvent[] = chronological.map((ev) => {
    const type = ev.type as MatchHighlightEvent['type'];
    if (type === 'goal') goals += 1;
    else if (type === 'yellow') yellowCards += 1;
    else if (type === 'red') redCards += 1;
    else if (type === 'injury') injuries += 1;
    else if (type === 'var') varReviews += 1;
    else if (type === 'sub') substitutions += 1;

    const categoryLabel =
      type === 'goal'
        ? 'GOL'
        : type === 'yellow'
        ? 'KARTU KUNING'
        : type === 'red'
        ? 'KARTU MERAH'
        : type === 'injury'
        ? 'CEDERA'
        : type === 'var'
        ? 'KEPUTUSAN VAR'
        : 'SUBSTITUSI';

    const teamShortName =
      ev.team === 'home'
        ? homeClub.shortName
        : ev.team === 'away'
        ? awayClub.shortName
        : 'INFO';

    return {
      id: ev.id,
      minute: ev.minute,
      type,
      categoryLabel,
      teamShortName,
      text: ev.text,
    };
  });

  const outcomeSentence =
    state.homeGoals > state.awayGoals
      ? `${homeClub.name} menutup laga dengan kemenangan ${state.homeGoals} - ${state.awayGoals} atas ${awayClub.name}.`
      : state.homeGoals < state.awayGoals
      ? `${awayClub.name} mencuri kemenangan tandang ${state.homeGoals} - ${state.awayGoals} di markas ${homeClub.name}.`
      : `Duel antara ${homeClub.name} dan ${awayClub.name} berakhir imbang ${state.homeGoals} - ${state.awayGoals}.`;

  const parts: string[] = [];
  if (goals > 0) parts.push(`${goals} gol`);
  if (yellowCards > 0) parts.push(`${yellowCards} kartu kuning`);
  if (redCards > 0) parts.push(`${redCards} kartu merah`);
  if (injuries > 0) parts.push(`${injuries} cedera ringan`);
  if (varReviews > 0) parts.push(`${varReviews} keputusan VAR`);
  if (substitutions > 0) parts.push(`${substitutions} pergantian pemain`);

  const detailSentence =
    parts.length > 0
      ? `Sepanjang 90 menit, sorotan utama meliputi ${parts.join(', ')}.`
      : 'Laga berlangsung bersih dan disiplin tanpa gol, kartu, cedera, maupun pergantian pemain.';

  // Build causal tactical reasons explaining WHY the match unfolded as it did
  const tacticalReasons: string[] = [];
  const stats = state.stats;
  const homePoss = stats.homePossession;
  const awayPoss = stats.awayPossession;
  const homeSaves = stats.homeSaves ?? 0;
  const awaySaves = stats.awaySaves ?? 0;
  const homeTackles = (stats.homeTackles ?? 0) + (stats.homeInterceptions ?? 0);
  const awayTackles = (stats.awayTackles ?? 0) + (stats.awayInterceptions ?? 0);
  const homeTactics = state.homeTactics ?? homeClub.tactics;
  const awayTactics = state.awayTactics ?? awayClub.tactics;

  if (Math.abs(homePoss - awayPoss) >= 8) {
    const domClub = homePoss > awayPoss ? homeClub : awayClub;
    const domPoss = Math.max(homePoss, awayPoss);
    const domTactics = homePoss > awayPoss ? homeTactics : awayTactics;
    tacticalReasons.push(
      `${domClub.shortName} mengontrol ${domPoss}% penguasaan bola lewat struktur ${domTactics.formation} dan pendekatan ${getTacticalApproachLabel(domTactics.approach).toLowerCase()}.`
    );
  }

  if (state.homeGoals > state.awayGoals && awayPoss > homePoss + 4) {
    tacticalReasons.push(
      `Meski kalah penguasaan bola, ${homeClub.shortName} tampil klinis memanfaatkan transisi (xG ${stats.homeXG.toFixed(2)}, ${stats.homeOnTarget} tepat sasaran).`
    );
  } else if (state.awayGoals > state.homeGoals && homePoss > awayPoss + 4) {
    tacticalReasons.push(
      `${awayClub.shortName} efektif meredam dominasi tuan rumah lalu menghukum celah lewat serangan balik (xG ${stats.awayXG.toFixed(2)}).`
    );
  }

  if (homeSaves >= 4 || awaySaves >= 4) {
    const heroClub = homeSaves >= awaySaves ? homeClub : awayClub;
    const saves = Math.max(homeSaves, awaySaves);
    tacticalReasons.push(
      `Penampilan kiper ${heroClub.shortName} krusial dengan ${saves} penyelamatan penting dari tembakan tepat sasaran lawan.`
    );
  }

  if (state.homeRedCardIds.length > 0 || state.awayRedCardIds.length > 0) {
    const penalized = state.homeRedCardIds.length > 0 ? homeClub : awayClub;
    tacticalReasons.push(
      `Kartu merah pemain ${penalized.shortName} mengubah keseimbangan jumlah pemain dan memaksa penyesuaian blok bertahan.`
    );
  }

  if (homeTackles >= 8 || awayTackles >= 8) {
    const pressLeader = homeTackles >= awayTackles ? homeClub : awayClub;
    const actions = Math.max(homeTackles, awayTackles);
    tacticalReasons.push(
      `Intensitas pressing ${pressLeader.shortName} menghasilkan ${actions} tekel & intersep di lini tengah.`
    );
  }

  const homeStarterStam =
    state.homeLineupIds.reduce((s, id) => s + (state.playerStamina[id] ?? 70), 0) /
    Math.max(1, state.homeLineupIds.length);
  const awayStarterStam =
    state.awayLineupIds.reduce((s, id) => s + (state.playerStamina[id] ?? 70), 0) /
    Math.max(1, state.awayLineupIds.length);

  if (homeStarterStam < 55 || awayStarterStam < 55) {
    const tiredClub = homeStarterStam < awayStarterStam ? homeClub : awayClub;
    tacticalReasons.push(
      `Kelelahan fisik ${tiredClub.shortName} di akhir laga (rata-rata stamina ${Math.round(Math.min(homeStarterStam, awayStarterStam))}%) menurunkan efektivitas pressing.`
    );
  }

  if (state.homeSubsUsed > 0 || state.awaySubsUsed > 0) {
    tacticalReasons.push(
      `Pergantian pemain (${state.homeSubsUsed} ${homeClub.shortName}, ${state.awaySubsUsed} ${awayClub.shortName}) menyuntikkan tenaga baru pada fase penentuan babak kedua.`
    );
  }

  if (state.weatherLabel && state.weather !== 'clear') {
    tacticalReasons.push(
      `Kondisi ${state.weatherLabel.toLowerCase()} memengaruhi ritme umpan, duel fisik, dan laju pengurasan stamina.`
    );
  }

  return {
    summaryText: `${outcomeSentence} ${detailSentence}`,
    tacticalReasons: tacticalReasons.slice(0, 5),
    counts: {
      goals,
      yellowCards,
      redCards,
      injuries,
      varReviews,
      substitutions,
    },
    keyEvents,
  };
}
