import type { OpponentAnalysis } from './league';
import {
  calculateTeamChemistry,
  calculateTeamStrength,
  FORMATIONS,
  getEffectiveSliders,
  getFormationProfile,
  getPlayerMatchCondition,
  getSlotDetailedRole,
  getTacticalApproachLabel,
  resolveClubLeadershipAndSetPieces,
  TEAM_TACTIC_PRESETS,
} from './tactics';
import type {
  Club,
  DevelopmentTrend,
  LiveMatchState,
  MatchPreparationFocus,
  Player,
  PlayerAttributes,
  PlayerRelationship,
} from './types';

export interface MatchPreparationOption {
  id: MatchPreparationFocus;
  label: string;
  effectSummary: string;
  description: string;
}

export const MATCH_PREPARATION_OPTIONS: MatchPreparationOption[] = [
  {
    id: 'attacking',
    label: 'Attacking Drills',
    effectSummary: '+Finishing & pergerakan kotak penalti (+2%)',
    description: 'Mengasah penyelesaian akhir dan kombinasi lini depan menjelang laga.',
  },
  {
    id: 'defensive',
    label: 'Defensive Shape',
    effectSummary: '+Organisasi garis belakang & blok tembakan (+2%)',
    description: 'Menutup ruang antar lini dan memperkuat koordinasi bek.',
  },
  {
    id: 'possession',
    label: 'Possession Rondo',
    effectSummary: '+Kontrol bola & akurasi umpan pendek (+2.5%)',
    description: 'Menjaga sirkulasi bola tetap tenang di bawah tekanan lawan.',
  },
  {
    id: 'set_pieces',
    label: 'Set Pieces Routine',
    effectSummary: '+Efektivitas sepak pojok & tendangan bebas',
    description: 'Melatih skema bola mati menyerang dan penjagaan kotak penalti.',
  },
  {
    id: 'fitness',
    label: 'Recovery & Fitness',
    effectSummary: '+6% Stamina, -8 Fatigue, hemat energi laga',
    description: 'Memulihkan kebugaran skuad dan memperlambat penurunan stamina.',
  },
  {
    id: 'pressing',
    label: 'Pressing Traps',
    effectSummary: '+Efektivitas pressing & intersep tengah (+2%)',
    description: 'Menentukan pemicu pressing kolektif saat lawan membangun serangan.',
  },
  {
    id: 'counter_attack',
    label: 'Counter Transition',
    effectSummary: '+Kecepatan transisi & ancaman serangan balik',
    description: 'Melatih umpan vertikal cepat begitu bola berhasil direbut.',
  },
];

export function getMatchPrepLabel(focus?: MatchPreparationFocus | null): string {
  return MATCH_PREPARATION_OPTIONS.find((m) => m.id === focus)?.label ?? 'Belum dipilih';
}

export function generateInitialRelationships(
  players: Player[],
  lineupIds: string[]
): PlayerRelationship[] {
  const playerMap = new Map(players.map((p) => [p.id, p]));
  const starters = lineupIds
    .map((id) => playerMap.get(id))
    .filter((p): p is Player => Boolean(p));

  const relationships: PlayerRelationship[] = [];
  const usedPairs = new Set<string>();
  const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

  // 1. Starter linkups sharing nationality or midfield/forward spine
  for (let i = 0; i < starters.length; i++) {
    for (let j = i + 1; j < starters.length; j++) {
      if (relationships.length >= 4) break;
      const a = starters[i];
      const b = starters[j];
      const key = pairKey(a.id, b.id);
      if (usedPairs.has(key)) continue;

      if (a.nationality === b.nationality && a.position !== 'GK' && b.position !== 'GK') {
        usedPairs.add(key);
        relationships.push({
          playerAId: a.id,
          playerBId: b.id,
          status: 'compatible',
          matchesTogether: 6,
          note: `Komunikasi kuat (${a.nationality}) di lapangan.`,
        });
      } else if (
        relationships.length < 2 &&
        ((a.position === 'MID' && b.position === 'FWD') ||
          (a.position === 'DEF' && b.position === 'DEF'))
      ) {
        usedPairs.add(key);
        relationships.push({
          playerAId: a.id,
          playerBId: b.id,
          status: 'compatible',
          matchesTogether: 4,
          note:
            a.position === 'DEF'
              ? 'Duet lini belakang saling memahami jarak.'
              : 'Koneksi umpan antar lini berjalan mulus.',
        });
      }
    }
  }

  // 2. One positional competition pair (starter vs highest-rated bench rival in same position)
  const starterSet = new Set(lineupIds);
  const benchRival = players.find(
    (p) => !starterSet.has(p.id) && p.ovr >= 76 && p.position !== 'GK'
  );
  if (benchRival) {
    const starterSamePos = starters.find((s) => s.position === benchRival.position);
    if (starterSamePos) {
      const key = pairKey(starterSamePos.id, benchRival.id);
      if (!usedPairs.has(key)) {
        usedPairs.add(key);
        relationships.push({
          playerAId: starterSamePos.id,
          playerBId: benchRival.id,
          status: 'neutral',
          matchesTogether: 1,
          note: `Bersaing sehat memperebutkan slot utama ${starterSamePos.position}.`,
        });
      }
    }
  }

  return relationships;
}

export function evolveSquadRelationships(
  club: Club,
  playedLineupIds: string[],
  won: boolean,
  lost: boolean
): PlayerRelationship[] {
  const existing = [...(club.relationships ?? [])];
  const playedSet = new Set(playedLineupIds.filter(Boolean));
  const playerMap = new Map(club.players.map((p) => [p.id, p]));
  const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const byPair = new Map<string, PlayerRelationship>();

  for (const rel of existing) {
    if (!playerMap.has(rel.playerAId) || !playerMap.has(rel.playerBId)) continue;
    byPair.set(pairKey(rel.playerAId, rel.playerBId), { ...rel });
  }

  // Update pairs that played together
  for (const rel of byPair.values()) {
    const bothPlayed = playedSet.has(rel.playerAId) && playedSet.has(rel.playerBId);
    if (bothPlayed) {
      rel.matchesTogether += 1;
      if (rel.status === 'neutral' && (rel.matchesTogether >= 3 || won)) {
        rel.status = 'compatible';
        rel.note = 'Koneksi menguat setelah tampil bersama di Starting XI.';
      } else if (rel.status === 'conflict' && won && rel.matchesTogether >= 2) {
        rel.status = 'neutral';
        rel.note = 'Ketegangan mereda berkat kemenangan tim.';
      }
    } else if (lost) {
      const a = playerMap.get(rel.playerAId);
      const b = playerMap.get(rel.playerBId);
      if (
        rel.status === 'neutral' &&
        a &&
        b &&
        a.position === b.position &&
        (a.morale < 62 || b.morale < 62)
      ) {
        rel.status = 'conflict';
        rel.note = 'Ketegangan persaingan menit bermain saat tren tim menurun.';
      }
    }
  }

  // Add new link between midfield/forward or defender starters if list is still compact
  const activeStarters = playedLineupIds
    .map((id) => playerMap.get(id))
    .filter((p): p is Player => Boolean(p))
    .filter((p) => p.position !== 'GK');

  if (byPair.size < 6 && activeStarters.length >= 4 && won) {
    const first = activeStarters[activeStarters.length - 1];
    const second = activeStarters[Math.floor(activeStarters.length / 2)];
    if (first && second && first.id !== second.id) {
      const key = pairKey(first.id, second.id);
      if (!byPair.has(key)) {
        byPair.set(key, {
          playerAId: first.id,
          playerBId: second.id,
          status: 'compatible',
          matchesTogether: 2,
          note: 'Memiliki pemahaman taktik yang baik setelah laga.',
        });
      }
    }
  }

  return Array.from(byPair.values()).slice(0, 8);
}

export function applyWeeklyPlayerDevelopment(
  player: Player,
  played: boolean,
  matchRating: number,
  prepFocus?: MatchPreparationFocus | null
): Player {
  const potential = player.potential ?? Math.min(94, player.age <= 22 ? player.ovr + 6 : player.age <= 26 ? player.ovr + 2 : player.ovr);
  const currentProgress = player.trainingProgress ?? 30;
  const deltas = { ...(player.attributeDeltas ?? {}) };
  const attrs = { ...player.attributes };
  let nextOvr = player.ovr;
  let trend: DevelopmentTrend = player.developmentTrend ?? (player.age <= 23 ? 'rising' : player.age >= 31 ? 'declining' : 'steady');

  // Young players progress faster with minutes & match ratings
  if (player.age <= 23 && player.ovr < potential) {
    const gain = (played ? 18 : 7) + (matchRating >= 7.2 ? 12 : 0) + (prepFocus ? 5 : 0);
    const total = currentProgress + gain;
    trend = 'rising';
    if (total >= 100) {
      const targetAttr: keyof PlayerAttributes =
        player.position === 'FWD'
          ? attrs.sho <= attrs.pac ? 'sho' : 'pac'
          : player.position === 'MID'
          ? attrs.pas <= attrs.dri ? 'pas' : 'dri'
          : 'def';
      attrs[targetAttr] = Math.min(96, attrs[targetAttr] + 1);
      deltas[targetAttr] = (deltas[targetAttr] ?? 0) + 1;
      nextOvr = Math.min(potential, player.ovr + 1);
      return {
        ...player,
        ovr: nextOvr,
        potential,
        trainingProgress: total - 100,
        developmentTrend: trend,
        attributeDeltas: deltas,
        attributes: attrs,
      };
    }
    return {
      ...player,
      potential,
      trainingProgress: total,
      developmentTrend: trend,
      attributeDeltas: deltas,
    };
  }

  // Senior players (31+) with heavy fatigue may gradually lose 1 pace/phy
  if (player.age >= 32 && (player.fatigue ?? 20) >= 62 && played && matchRating < 6.4) {
    trend = 'declining';
    if (attrs.pac > 52) {
      attrs.pac -= 1;
      deltas.pac = (deltas.pac ?? 0) - 1;
    }
    return {
      ...player,
      potential,
      trainingProgress: Math.max(0, currentProgress - 10),
      developmentTrend: trend,
      attributeDeltas: deltas,
      attributes: attrs,
    };
  }

  return {
    ...player,
    potential,
    trainingProgress: Math.min(99, currentProgress + (played ? 8 : 3)),
    developmentTrend: player.age >= 31 ? 'declining' : player.age <= 23 && player.ovr < potential ? 'rising' : 'steady',
    attributeDeltas: deltas,
  };
}

export interface SquadWarning {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  message: string;
  detail: string;
}

export function buildSquadSelectionWarnings(club: Club): SquadWarning[] {
  const warnings: SquadWarning[] = [];
  const slots = FORMATIONS[club.tactics.formation];
  const playerMap = new Map(club.players.map((p) => [p.id, p]));
  const chemistry = calculateTeamChemistry(club);
  const sliders = getEffectiveSliders(club.tactics);
  const { captainId } = resolveClubLeadershipAndSetPieces(club);

  // 1. Injured or suspended starters
  slots.forEach((slot, idx) => {
    const p = playerMap.get(club.lineupIds[idx]);
    if (!p) return;
    if ((p.injuredMatches ?? 0) > 0) {
      warnings.push({
        id: `warn-inj-${p.id}`,
        severity: 'critical',
        message: `${slot.roleLabel} (${p.name}) masih cedera (${p.injuredMatches} laga).`,
        detail: 'Segera ganti dengan pemain bugar agar performa tidak merosot.',
      });
    } else if (p.suspendedMatches > 0) {
      warnings.push({
        id: `warn-susp-${p.id}`,
        severity: 'critical',
        message: `${slot.roleLabel} (${p.name}) terkena skorsing.`,
        detail: 'Wajib diganti sebelum kick-off dimulai.',
      });
    }
  });

  // 2. Fatigued starters
  const tiredStarters = slots
    .map((slot, idx) => ({ slot, player: playerMap.get(club.lineupIds[idx]) }))
    .filter(
      (x): x is { slot: (typeof slots)[number]; player: Player } =>
        Boolean(x.player) &&
        ((x.player!.fatigue ?? 15) >= 52 || x.player!.stamina < 68)
    );
  if (tiredStarters.length > 0) {
    const lead = tiredStarters[0];
    warnings.push({
      id: 'warn-fatigue',
      severity: tiredStarters.length >= 3 ? 'critical' : 'warning',
      message:
        tiredStarters.length === 1
          ? `${lead.slot.roleLabel} utama (${lead.player.name}) sedang kelelahan (Stamina ${lead.player.stamina}%).`
          : `${tiredStarters.length} starter kelelahan (termasuk ${lead.player.name}, Stamina ${lead.player.stamina}%).`,
      detail: 'Pemain kelelahan berisiko salah umpan dan cedera lebih cepat di babak kedua.',
    });
  }

  // 3. Low chemistry or starter conflict
  if (chemistry < 68) {
    warnings.push({
      id: 'warn-chem',
      severity: 'warning',
      message: `Chemistry tim rendah (${chemistry}%).`,
      detail: 'Koordinasi umpan dan posisi antar lini kurang konsisten—periksa kesesuaian posisi & role.',
    });
  }

  const starterSet = new Set(club.lineupIds);
  const starterConflicts = (club.relationships ?? []).filter(
    (r) => r.status === 'conflict' && starterSet.has(r.playerAId) && starterSet.has(r.playerBId)
  );
  if (starterConflicts.length > 0) {
    const pA = playerMap.get(starterConflicts[0].playerAId);
    const pB = playerMap.get(starterConflicts[0].playerBId);
    if (pA && pB) {
      warnings.push({
        id: 'warn-rel-conflict',
        severity: 'warning',
        message: `Konflik ruang ganti antara ${pA.name} dan ${pB.name}.`,
        detail: 'Menurunkan chemistry kolektif saat keduanya bermain bersamaan.',
      });
    }
  }

  // 4. Out-of-form striker
  const strikers = slots
    .map((slot, idx) => ({ slot, player: playerMap.get(club.lineupIds[idx]) }))
    .filter((x) => x.slot.requiredPosition === 'FWD' && x.player);
  const coldStriker = strikers.find((x) => {
    const hist = x.player!.formHistory;
    if (!hist || hist.length < 2) return false;
    const avg = hist.reduce((a, b) => a + b, 0) / hist.length;
    return avg < 6.2;
  });
  if (coldStriker?.player) {
    warnings.push({
      id: 'warn-cold-fwd',
      severity: 'info',
      message: `${coldStriker.slot.roleLabel} (${coldStriker.player.name}) sedang dalam performa kurang tajam.`,
      detail: 'Pertimbangkan rotasi atau ubah role menjadi Pressing Forward / Target Man.',
    });
  }

  // 5. Formation / Fullback defensive flank exposure
  const hasAttackingFullback = slots.some((slot, idx) => {
    const r = getSlotDetailedRole(club.tactics, idx, slot.roleLabel, playerMap.get(club.lineupIds[idx]));
    return r === 'attacking_fullback' || r === 'wing_back';
  });
  if (
    (club.tactics.formation === '3-5-2' || (hasAttackingFullback && sliders.defensiveLine >= 70)) &&
    sliders.defensiveWidth >= 56
  ) {
    warnings.push({
      id: 'warn-flank-risk',
      severity: 'info',
      message: 'Formasi & garis pertahanan membuat sisi sayap pertahanan rentan serangan balik.',
      detail: 'Atur salah satu bek sayap ke Defensive Fullback atau turunkan Defensive Line jika menghadapi winger cepat.',
    });
  }

  // 6. Missing backup in DEF / GK
  const readyDefs = club.players.filter(
    (p) => p.position === 'DEF' && p.suspendedMatches === 0 && (p.injuredMatches ?? 0) === 0
  );
  const readyGks = club.players.filter(
    (p) => p.position === 'GK' && p.suspendedMatches === 0 && (p.injuredMatches ?? 0) === 0
  );
  if (readyDefs.length <= 4) {
    warnings.push({
      id: 'warn-def-depth',
      severity: 'warning',
      message: `Pelapis lini pertahanan tipis (hanya ${readyDefs.length} bek siap main).`,
      detail: 'Waspada jadwal padat dan risiko kelelahan di sektor belakang.',
    });
  } else if (readyGks.length < 2) {
    warnings.push({
      id: 'warn-gk-depth',
      severity: 'warning',
      message: 'Tim tidak memiliki kiper pelapis yang siap tampil.',
      detail: 'Pertimbangkan merekrut kiper cadangan di bursa transfer.',
    });
  }

  // 7. Captain not in Starting XI
  if (captainId && !starterSet.has(captainId)) {
    const cap = playerMap.get(captainId);
    if (cap) {
      warnings.push({
        id: 'warn-cap-bench',
        severity: 'info',
        message: `Kapten tim (${cap.name}) tidak berada di Starting XI.`,
        detail: 'Tim akan kehilangan dorongan ketenangan kapten utama di lapangan.',
      });
    }
  }

  return warnings.slice(0, 6);
}

export interface PreMatchTacticalSummary {
  yourTeam: {
    formation: string;
    presetLabel: string;
    approachLabel: string;
    strengthOverall: number;
    chemistry: number;
    avgStamina: number;
    avgFatigue: number;
    captainName: string;
    keyPlayers: string[];
    prepLabel: string;
  };
  opponent: {
    name: string;
    formation: string;
    presetOrStyle: string;
    dangerousPlayer: string;
    recentForm: string;
    tacticalTendency: string;
  };
  matchupInsights: string[];
  warnings: SquadWarning[];
}

export function buildPreMatchTacticalSummary(
  userClub: Club,
  opponentClub: Club,
  opponentAnalysis: OpponentAnalysis | null,
  matchPrep?: MatchPreparationFocus | null
): PreMatchTacticalSummary {
  const userStr = calculateTeamStrength(userClub);
  const oppStr = calculateTeamStrength(opponentClub);
  const userChem = calculateTeamChemistry(userClub);
  const playerMap = new Map(userClub.players.map((p) => [p.id, p]));
  const starters = userClub.lineupIds
    .map((id) => playerMap.get(id))
    .filter((p): p is Player => Boolean(p));

  const avgStamina = Math.round(
    starters.reduce((s, p) => s + p.stamina, 0) / Math.max(1, starters.length)
  );
  const avgFatigue = Math.round(
    starters.reduce((s, p) => s + (p.fatigue ?? Math.max(0, 100 - p.stamina)), 0) /
      Math.max(1, starters.length)
  );
  const { captainId } = resolveClubLeadershipAndSetPieces(userClub);
  const captain = playerMap.get(captainId);
  const keyPlayers = [...starters]
    .sort((a, b) => b.ovr - a.ovr)
    .slice(0, 3)
    .map((p) => `${p.name} (${p.ovr})`);

  const presetLabel =
    userClub.tactics.preset && TEAM_TACTIC_PRESETS[userClub.tactics.preset]
      ? TEAM_TACTIC_PRESETS[userClub.tactics.preset].label
      : getTacticalApproachLabel(userClub.tactics.approach);

  const oppFormStr =
    opponentAnalysis && opponentAnalysis.form.length > 0
      ? opponentAnalysis.form.map((r) => (r === 'W' ? 'M' : r === 'D' ? 'S' : 'K')).join('-')
      : 'Belum ada laga';

  const oppDanger =
    opponentAnalysis?.keyPlayers[0]?.player.name ??
    [...opponentClub.players].sort((a, b) => b.ovr - a.ovr)[0]?.name ??
    '-';

  const oppTendency =
    opponentClub.tactics.pressing === 'high'
      ? 'Menekan tinggi sejak awal dan agresif merebut bola di tengah.'
      : opponentClub.tactics.approach === 'wing_play'
      ? 'Sering membangun serangan lewat sisi sayap.'
      : opponentClub.tactics.approach === 'counter'
      ? 'Menunggu rapat lalu melancarkan serangan balik cepat.'
      : opponentClub.tactics.mentality === 'defensive'
      ? 'Bertahan disiplin menjaga kedalaman kotak penalti.'
      : 'Bermain seimbang dengan pergerakan antarlini.';

  const matchupInsights: string[] = [];
  if (userStr.midfield >= oppStr.midfield + 2) {
    matchupInsights.push(
      `Tim Anda memiliki keunggulan di lini tengah (${userStr.midfield} vs ${oppStr.midfield}).`
    );
  } else if (oppStr.midfield >= userStr.midfield + 2) {
    matchupInsights.push(
      `Lawan unggul kualitas di lini tengah (${oppStr.midfield} vs ${userStr.midfield}); pertimbangkan transisi cepat.`
    );
  }

  if (opponentClub.tactics.approach === 'wing_play' || opponentClub.tactics.formation === '4-3-3') {
    matchupInsights.push(
      `${opponentClub.shortName} sering menyerang melalui koridor sayap — pastikan bek sayap disiplin menutup ruang.`
    );
  } else if (opponentClub.tactics.formation === '3-5-2') {
    matchupInsights.push(
      `Struktur 3-5-2 lawan meninggalkan ruang di belakang bek sayap yang dapat dieksploitasi winger Anda.`
    );
  }

  const dangerPlayerObj = opponentAnalysis?.keyPlayers[0]?.player;
  if (dangerPlayerObj) {
    const cond = getPlayerMatchCondition(dangerPlayerObj);
    if (cond.recentFormAvg >= 7.0 || dangerPlayerObj.goals >= 2) {
      matchupInsights.push(
        `Pemain kunci lawan ${dangerPlayerObj.name} sedang dalam performa tajam (Rating ${cond.recentFormAvg.toFixed(1)}).`
      );
    }
  }

  if (userChem >= 82) {
    matchupInsights.push(
      `Chemistry tinggi (${userChem}%) mendukung kombinasi umpan pendek dan koordinasi posisi tim.`
    );
  }

  if (matchupInsights.length === 0) {
    matchupInsights.push(
      `Kekuatan kedua tim relatif berimbang; pengelolaan stamina babak kedua akan menjadi pembeda.`
    );
  }

  return {
    yourTeam: {
      formation: userClub.tactics.formation,
      presetLabel,
      approachLabel: getTacticalApproachLabel(userClub.tactics.approach),
      strengthOverall: userStr.overall,
      chemistry: userChem,
      avgStamina,
      avgFatigue,
      captainName: captain?.name ?? '-',
      keyPlayers,
      prepLabel: getMatchPrepLabel(matchPrep),
    },
    opponent: {
      name: opponentClub.name,
      formation: opponentClub.tactics.formation,
      presetOrStyle: `${opponentAnalysis?.tactics.mentalityLabel ?? 'Seimbang'} · ${getTacticalApproachLabel(opponentClub.tactics.approach)}`,
      dangerousPlayer: oppDanger,
      recentForm: oppFormStr,
      tacticalTendency: oppTendency,
    },
    matchupInsights,
    warnings: buildSquadSelectionWarnings(userClub),
  };
}

export interface PostMatchTacticalAnalysis {
  verdictTitle: string;
  verdictTone: 'success' | 'neutral' | 'warning';
  dominantArea: string;
  bestPlayer: { name: string; rating: number; teamShort: string } | null;
  worstPlayer: { name: string; rating: number; teamShort: string } | null;
  formationEffectiveness: string;
  staminaReport: string;
  chancesAndPassingReport: string;
  defensiveReport: string;
  tacticalChangesReport: string;
  detailedReasons: string[];
}

export function buildPostMatchTacticalAnalysis(
  liveMatch: LiveMatchState,
  homeClub: Club,
  awayClub: Club,
  userClubId: string
): PostMatchTacticalAnalysis {
  const userIsHome = homeClub.id === userClubId;
  const userClub = userIsHome ? homeClub : awayClub;
  const oppClub = userIsHome ? awayClub : homeClub;
  const userGoals = userIsHome ? liveMatch.homeGoals : liveMatch.awayGoals;
  const oppGoals = userIsHome ? liveMatch.awayGoals : liveMatch.homeGoals;
  const userTactics = (userIsHome ? liveMatch.homeTactics : liveMatch.awayTactics) ?? userClub.tactics;
  const oppTactics = (userIsHome ? liveMatch.awayTactics : liveMatch.homeTactics) ?? oppClub.tactics;

  const stats = liveMatch.stats;
  const userPoss = userIsHome ? stats.homePossession : stats.awayPossession;
  const userShots = userIsHome ? stats.homeShots : stats.awayShots;
  const oppShots = userIsHome ? stats.awayShots : stats.homeShots;
  const userOnTarget = userIsHome ? stats.homeOnTarget : stats.awayOnTarget;
  const userXG = userIsHome ? stats.homeXG : stats.awayXG;
  const oppXG = userIsHome ? stats.awayXG : stats.homeXG;
  const userKeyPasses = userIsHome ? stats.homeKeyPasses ?? 0 : stats.awayKeyPasses ?? 0;
  const userTackles =
    (userIsHome ? stats.homeTackles ?? 0 : stats.awayTackles ?? 0) +
    (userIsHome ? stats.homeInterceptions ?? 0 : stats.awayInterceptions ?? 0);
  const oppTackles =
    (userIsHome ? stats.awayTackles ?? 0 : stats.homeTackles ?? 0) +
    (userIsHome ? stats.awayInterceptions ?? 0 : stats.homeInterceptions ?? 0);

  const presetLabel =
    userTactics.preset && TEAM_TACTIC_PRESETS[userTactics.preset]
      ? TEAM_TACTIC_PRESETS[userTactics.preset].label
      : getTacticalApproachLabel(userTactics.approach);

  const won = userGoals > oppGoals;
  const drawn = userGoals === oppGoals;
  const verdictTone = won ? 'success' : drawn ? 'neutral' : 'warning';
  const verdictTitle = won
    ? `Taktik ${presetLabel} Berhasil (${userGoals}-${oppGoals})`
    : drawn
    ? `Laga Berimbang Secara Taktis (${userGoals}-${oppGoals})`
    : `Evaluasi Taktik ${presetLabel} (${userGoals}-${oppGoals})`;

  // Best and worst player across active lineups
  const allRated: Array<{ name: string; rating: number; teamShort: string }> = [];
  const homeSet = new Set(liveMatch.homeLineupIds);
  const awaySet = new Set(liveMatch.awayLineupIds);
  for (const p of homeClub.players) {
    if (homeSet.has(p.id) || p.appearances > 0) {
      const r = liveMatch.playerRatings[p.id];
      if (typeof r === 'number') allRated.push({ name: p.name, rating: r, teamShort: homeClub.shortName });
    }
  }
  for (const p of awayClub.players) {
    if (awaySet.has(p.id) || p.appearances > 0) {
      const r = liveMatch.playerRatings[p.id];
      if (typeof r === 'number') allRated.push({ name: p.name, rating: r, teamShort: awayClub.shortName });
    }
  }
  const userRated = allRated.filter((x) => x.teamShort === userClub.shortName);
  const sortedAll = [...allRated].sort((a, b) => b.rating - a.rating);
  const sortedUserLow = [...(userRated.length > 0 ? userRated : allRated)].sort(
    (a, b) => a.rating - b.rating
  );
  const bestPlayer = sortedAll[0] ?? null;
  const worstPlayer = sortedUserLow[0] ?? null;

  // Stamina analysis
  const userStarters = (userIsHome ? liveMatch.homeLineupIds : liveMatch.awayLineupIds)
    .map((id) => liveMatch.playerStamina[id] ?? 75);
  const finalAvgStam = Math.round(
    userStarters.reduce((s, v) => s + v, 0) / Math.max(1, userStarters.length)
  );
  const htStam = userIsHome
    ? liveMatch.halfTimeAvgStamina?.home
    : liveMatch.halfTimeAvgStamina?.away;

  const sliders = getEffectiveSliders(userTactics);
  const staminaReport =
    sliders.pressingIntensity >= 72 && finalAvgStam < 58
      ? `Intensitas pressing tinggi (${sliders.pressingIntensity}%) efektif menekan di awal, tetapi stamina turun ke rata-rata ${finalAvgStam}% di akhir sehingga efektivitas pressing menurun setelah menit 65.`
      : `Stamina akhir tim terjaga di rata-rata ${finalAvgStam}%${htStam ? ` (babak I: ${htStam}%)` : ''}, menjaga stabilitas posisi hingga menit 90.`;

  const dominantArea =
    userPoss >= 57
      ? 'Dominasi Sirkulasi & Lini Tengah'
      : userXG >= oppXG + 0.45 && userPoss < 50
      ? 'Efisiensi Transisi & Kotak Penalti'
      : userTackles >= oppTackles + 3
      ? 'Disiplin Pertahanan & Perebutan Bola'
      : 'Pertarungan Seimbang Antar Lini';

  const formProfile = getFormationProfile(userTactics.formation);
  const formationEffectiveness =
    won || userXG >= oppXG
      ? `Formasi ${userTactics.formation} berjalan sesuai rencana: ${formProfile.strengthNote}`
      : `Formasi ${userTactics.formation} tertekan oleh ${oppTactics.formation} lawan (${formProfile.riskNote})`;

  const chancesAndPassingReport = `Penguasaan bola ${userPoss}% menghasilkan ${userShots} tembakan (${userOnTarget} tepat sasaran, ${userXG.toFixed(2)} xG) serta ${userKeyPasses} umpan kunci.`;
  const defensiveReport = `Tim mencatat ${userTackles} tekel & intersep menghadapi ${oppShots} tembakan lawan (${oppXG.toFixed(2)} xG).`;

  const userSubs = userIsHome ? liveMatch.homeSubsUsed : liveMatch.awaySubsUsed;
  const changes = liveMatch.tacticalChangesCount ?? 0;
  const tacticalChangesReport = `Manajer melakukan ${userSubs} pergantian pemain dan ${changes} penyesuaian taktik selama pertandingan berlangsung.`;

  const detailedReasons: string[] = [
    formationEffectiveness,
    staminaReport,
    chancesAndPassingReport,
  ];
  if (userTactics.approach === 'wing_play' && oppTactics.mentality === 'defensive' && userGoals === 0) {
    detailedReasons.push(
      `Serangan sayap kurang efektif menembus gol karena ${oppClub.shortName} menerapkan blok pertahanan yang rapat.`
    );
  }
  if (userSubs > 0) {
    detailedReasons.push(
      `${userSubs} pemain pengganti membantu menjaga kesegaran dan mengubah dinamika babak kedua.`
    );
  }

  return {
    verdictTitle,
    verdictTone,
    dominantArea,
    bestPlayer,
    worstPlayer,
    formationEffectiveness,
    staminaReport,
    chancesAndPassingReport,
    defensiveReport,
    tacticalChangesReport,
    detailedReasons,
  };
}
