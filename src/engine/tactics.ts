import type {
  Club,
  DetailedPlayerRole,
  FormationId,
  InstructionAttacking,
  InstructionDefensive,
  InstructionPassing,
  InstructionPositioning,
  Mentality,
  PassingStyle,
  Player,
  PlayerInstructions,
  PlayerRole,
  Position,
  Pressing,
  SetPieceTactics,
  TacticalApproach,
  TacticalSliders,
  Tactics,
  TeamTacticPreset,
} from './types';

export interface FormationSlot {
  slotIndex: number;
  roleLabel: string;
  requiredPosition: Position;
  // Coordinates on a 0..100 pitch where y=90 is own goal, y=10 is opponent goal
  x: number;
  y: number;
}

export const FORMATIONS: Record<FormationId, FormationSlot[]> = {
  '4-3-3': [
    { slotIndex: 0, roleLabel: 'GK', requiredPosition: 'GK', x: 50, y: 90 },
    { slotIndex: 1, roleLabel: 'LB', requiredPosition: 'DEF', x: 16, y: 72 },
    { slotIndex: 2, roleLabel: 'LCB', requiredPosition: 'DEF', x: 38, y: 75 },
    { slotIndex: 3, roleLabel: 'RCB', requiredPosition: 'DEF', x: 62, y: 75 },
    { slotIndex: 4, roleLabel: 'RB', requiredPosition: 'DEF', x: 84, y: 72 },
    { slotIndex: 5, roleLabel: 'LCM', requiredPosition: 'MID', x: 26, y: 49 },
    { slotIndex: 6, roleLabel: 'CDM', requiredPosition: 'MID', x: 50, y: 55 },
    { slotIndex: 7, roleLabel: 'RCM', requiredPosition: 'MID', x: 74, y: 49 },
    { slotIndex: 8, roleLabel: 'LW', requiredPosition: 'FWD', x: 20, y: 23 },
    { slotIndex: 9, roleLabel: 'ST', requiredPosition: 'FWD', x: 50, y: 17 },
    { slotIndex: 10, roleLabel: 'RW', requiredPosition: 'FWD', x: 80, y: 23 },
  ],
  '4-4-2': [
    { slotIndex: 0, roleLabel: 'GK', requiredPosition: 'GK', x: 50, y: 90 },
    { slotIndex: 1, roleLabel: 'LB', requiredPosition: 'DEF', x: 16, y: 73 },
    { slotIndex: 2, roleLabel: 'LCB', requiredPosition: 'DEF', x: 38, y: 76 },
    { slotIndex: 3, roleLabel: 'RCB', requiredPosition: 'DEF', x: 62, y: 76 },
    { slotIndex: 4, roleLabel: 'RB', requiredPosition: 'DEF', x: 84, y: 73 },
    { slotIndex: 5, roleLabel: 'LM', requiredPosition: 'MID', x: 16, y: 47 },
    { slotIndex: 6, roleLabel: 'LCM', requiredPosition: 'MID', x: 39, y: 51 },
    { slotIndex: 7, roleLabel: 'RCM', requiredPosition: 'MID', x: 61, y: 51 },
    { slotIndex: 8, roleLabel: 'RM', requiredPosition: 'MID', x: 84, y: 47 },
    { slotIndex: 9, roleLabel: 'LST', requiredPosition: 'FWD', x: 37, y: 20 },
    { slotIndex: 10, roleLabel: 'RST', requiredPosition: 'FWD', x: 63, y: 20 },
  ],
  '3-5-2': [
    { slotIndex: 0, roleLabel: 'GK', requiredPosition: 'GK', x: 50, y: 90 },
    { slotIndex: 1, roleLabel: 'LCB', requiredPosition: 'DEF', x: 26, y: 74 },
    { slotIndex: 2, roleLabel: 'CB', requiredPosition: 'DEF', x: 50, y: 76 },
    { slotIndex: 3, roleLabel: 'RCB', requiredPosition: 'DEF', x: 74, y: 74 },
    { slotIndex: 4, roleLabel: 'LWB', requiredPosition: 'MID', x: 14, y: 49 },
    { slotIndex: 5, roleLabel: 'LCM', requiredPosition: 'MID', x: 35, y: 53 },
    { slotIndex: 6, roleLabel: 'CAM', requiredPosition: 'MID', x: 50, y: 40 },
    { slotIndex: 7, roleLabel: 'RCM', requiredPosition: 'MID', x: 65, y: 53 },
    { slotIndex: 8, roleLabel: 'RWB', requiredPosition: 'MID', x: 86, y: 49 },
    { slotIndex: 9, roleLabel: 'LST', requiredPosition: 'FWD', x: 37, y: 19 },
    { slotIndex: 10, roleLabel: 'RST', requiredPosition: 'FWD', x: 63, y: 19 },
  ],
  '4-2-3-1': [
    { slotIndex: 0, roleLabel: 'GK', requiredPosition: 'GK', x: 50, y: 90 },
    { slotIndex: 1, roleLabel: 'LB', requiredPosition: 'DEF', x: 16, y: 74 },
    { slotIndex: 2, roleLabel: 'LCB', requiredPosition: 'DEF', x: 38, y: 76 },
    { slotIndex: 3, roleLabel: 'RCB', requiredPosition: 'DEF', x: 62, y: 76 },
    { slotIndex: 4, roleLabel: 'RB', requiredPosition: 'DEF', x: 84, y: 74 },
    { slotIndex: 5, roleLabel: 'LDM', requiredPosition: 'MID', x: 37, y: 57 },
    { slotIndex: 6, roleLabel: 'RDM', requiredPosition: 'MID', x: 63, y: 57 },
    { slotIndex: 7, roleLabel: 'LAM', requiredPosition: 'MID', x: 20, y: 36 },
    { slotIndex: 8, roleLabel: 'CAM', requiredPosition: 'MID', x: 50, y: 37 },
    { slotIndex: 9, roleLabel: 'RAM', requiredPosition: 'MID', x: 80, y: 36 },
    { slotIndex: 10, roleLabel: 'ST', requiredPosition: 'FWD', x: 50, y: 17 },
  ],
  '5-4-1': [
    { slotIndex: 0, roleLabel: 'GK', requiredPosition: 'GK', x: 50, y: 90 },
    { slotIndex: 1, roleLabel: 'LB', requiredPosition: 'DEF', x: 14, y: 71 },
    { slotIndex: 2, roleLabel: 'LCB', requiredPosition: 'DEF', x: 32, y: 76 },
    { slotIndex: 3, roleLabel: 'CB', requiredPosition: 'DEF', x: 50, y: 77 },
    { slotIndex: 4, roleLabel: 'RCB', requiredPosition: 'DEF', x: 68, y: 76 },
    { slotIndex: 5, roleLabel: 'RB', requiredPosition: 'DEF', x: 86, y: 71 },
    { slotIndex: 6, roleLabel: 'LM', requiredPosition: 'MID', x: 17, y: 48 },
    { slotIndex: 7, roleLabel: 'LCM', requiredPosition: 'MID', x: 39, y: 52 },
    { slotIndex: 8, roleLabel: 'RCM', requiredPosition: 'MID', x: 61, y: 52 },
    { slotIndex: 9, roleLabel: 'RM', requiredPosition: 'MID', x: 83, y: 48 },
    { slotIndex: 10, roleLabel: 'ST', requiredPosition: 'FWD', x: 50, y: 20 },
  ],
};

export function getSlotRole(roleLabel: string): PlayerRole {
  if (roleLabel === 'GK') return 'goalkeeper';
  if (roleLabel === 'CB' || roleLabel === 'LCB' || roleLabel === 'RCB') return 'center_back';
  if (roleLabel === 'LB' || roleLabel === 'RB' || roleLabel === 'LWB' || roleLabel === 'RWB') {
    return 'fullback';
  }
  if (roleLabel === 'CDM' || roleLabel === 'LDM' || roleLabel === 'RDM') return 'defensive_mid';
  if (roleLabel === 'CAM') return 'attacking_mid';
  if (
    roleLabel === 'LW' ||
    roleLabel === 'RW' ||
    roleLabel === 'LM' ||
    roleLabel === 'RM' ||
    roleLabel === 'LAM' ||
    roleLabel === 'RAM'
  ) {
    return 'winger';
  }
  if (roleLabel === 'ST' || roleLabel === 'LST' || roleLabel === 'RST') return 'striker';
  return 'central_mid';
}

export function getRoleLabelIndonesian(role: PlayerRole): string {
  switch (role) {
    case 'goalkeeper':
      return 'Kiper';
    case 'center_back':
      return 'Bek Tengah';
    case 'fullback':
      return 'Bek Sayap';
    case 'defensive_mid':
      return 'Gelandang Bertahan';
    case 'central_mid':
      return 'Gelandang Tengah';
    case 'attacking_mid':
      return 'Gelandang Serang';
    case 'winger':
      return 'Pemain Sayap';
    case 'striker':
      return 'Penyerang Utama';
  }
}

export interface DetailedRoleMeta {
  id: DetailedPlayerRole;
  label: string;
  shortLabel: string;
  group: PlayerRole | 'midfield';
  summary: string;
  effectHint: string;
}

export const DETAILED_ROLE_CATALOG: Record<DetailedPlayerRole, DetailedRoleMeta> = {
  shot_stopper: {
    id: 'shot_stopper',
    label: 'Shot Stopper',
    shortLabel: 'GK-SS',
    group: 'goalkeeper',
    summary: 'Fokus refleks di garis gawang dan duel satu lawan satu.',
    effectHint: '+Penyelamatan di kotak penalti',
  },
  sweeper_keeper: {
    id: 'sweeper_keeper',
    label: 'Sweeper Keeper',
    shortLabel: 'GK-SW',
    group: 'goalkeeper',
    summary: 'Aktif keluar memotong umpan terobosan di belakang garis bek tinggi.',
    effectHint: '+Antisipasi bola terobosan & distribusi pendek',
  },
  ball_playing_def: {
    id: 'ball_playing_def',
    label: 'Ball Playing Defender',
    shortLabel: 'BPD',
    group: 'center_back',
    summary: 'Memulai build-up dengan umpan progresif dari lini belakang.',
    effectHint: '+Penguasaan bola & build-up · Sedikit risiko salah umpan saat ditekan',
  },
  stopper: {
    id: 'stopper',
    label: 'Stopper',
    shortLabel: 'STP',
    group: 'center_back',
    summary: 'Agresif memutus serangan sejak awal dengan duel fisik & tekel.',
    effectHint: '+Tekel & duel udara · Risiko pelanggaran sedikit naik',
  },
  cover: {
    id: 'cover',
    label: 'Cover Defender',
    shortLabel: 'COV',
    group: 'center_back',
    summary: 'Menjaga kedalaman garis belakang untuk meredam serangan balik.',
    effectHint: '+Intersep bola terobosan & meredam xG serangan balik',
  },
  defensive_fullback: {
    id: 'defensive_fullback',
    label: 'Defensive Fullback',
    shortLabel: 'DFB',
    group: 'fullback',
    summary: 'Bertahan disiplin menutup sisi sayap tanpa sering naik.',
    effectHint: '+Pertahanan sayap rapat · Dukungan umpan silang berkurang',
  },
  attacking_fullback: {
    id: 'attacking_fullback',
    label: 'Attacking Fullback',
    shortLabel: 'AFB',
    group: 'fullback',
    summary: 'Aktif overlap membantu serangan lebar & mengirim umpan kunci.',
    effectHint: '+Ancaman sayap & assist · Ruang belakang bek terbuka saat transisi',
  },
  wing_back: {
    id: 'wing_back',
    label: 'Wing Back',
    shortLabel: 'WB',
    group: 'fullback',
    summary: 'Menjelajah seluruh koridor tepi dari bertahan hingga sepertiga akhir.',
    effectHint: '+Lebar & dribel flank · Stamina lebih cepat terkuras',
  },
  playmaker: {
    id: 'playmaker',
    label: 'Playmaker',
    shortLabel: 'PM',
    group: 'midfield',
    summary: 'Pengatur tempo dan pengirim umpan kunci penembus blok lawan.',
    effectHint: '+Umpan kunci & peluang assist · Kontribusi tekel lebih ringan',
  },
  box_to_box: {
    id: 'box_to_box',
    label: 'Box-to-Box',
    shortLabel: 'B2B',
    group: 'midfield',
    summary: 'Menghubungkan pertahanan dan kotak penalti secara konstan.',
    effectHint: '+Tembakan kedua & perebutan bola · Konsumsi stamina lebih tinggi',
  },
  ball_winner: {
    id: 'ball_winner',
    label: 'Ball Winner',
    shortLabel: 'BWM',
    group: 'midfield',
    summary: 'Memburu bola dengan tekel dan pressing agresif di pusat lapangan.',
    effectHint: '+Tekel & intersep · Peluang pelanggaran taktis naik',
  },
  deep_lying: {
    id: 'deep_lying',
    label: 'Deep-Lying Midfielder',
    shortLabel: 'DLP',
    group: 'midfield',
    summary: 'Menjaga keseimbangan di depan bek sambil mengedarkan umpan terukur.',
    effectHint: '+Kontrol penguasaan bola & stabilitas transisi bertahan',
  },
  winger: {
    id: 'winger',
    label: 'Winger',
    shortLabel: 'WG',
    group: 'winger',
    summary: 'Melebarkan pertahanan lawan, menggiring bola di tepi, dan mengirim umpan silang.',
    effectHint: '+Dribel flank, sudut & assist · Peluang gol langsung moderat',
  },
  inside_forward: {
    id: 'inside_forward',
    label: 'Inside Forward',
    shortLabel: 'IF',
    group: 'winger',
    summary: 'Menusuk ke half-space untuk melepaskan tembakan berbahaya.',
    effectHint: '+Frekuensi tembakan & gol · Lebar serangan berkurang',
  },
  wide_playmaker: {
    id: 'wide_playmaker',
    label: 'Wide Playmaker',
    shortLabel: 'WP',
    group: 'winger',
    summary: 'Bergerak ke dalam dari sisi sayap untuk menciptakan umpan terobosan.',
    effectHint: '+Umpan kunci & kontrol tengah · Tusukan vertikal berkurang',
  },
  target_man: {
    id: 'target_man',
    label: 'Target Man',
    shortLabel: 'TM',
    group: 'striker',
    summary: 'Menahan bola dengan kekuatan fisik dan memaksimalkan umpan silang/langsung.',
    effectHint: '+Efektif di umpan langsung/sayap & duel fisik · Mobilitas pressing rendah',
  },
  poacher: {
    id: 'poacher',
    label: 'Poacher',
    shortLabel: 'PCH',
    group: 'striker',
    summary: 'Menunggu celah di garis akhir untuk penyelesaian satu sentuhan.',
    effectHint: '+Efisiensi penyelesaian akhir · Risiko offside & minim kontribusi build-up',
  },
  pressing_forward: {
    id: 'pressing_forward',
    label: 'Pressing Forward',
    shortLabel: 'PF',
    group: 'striker',
    summary: 'Memimpin tekanan dari lini depan terhadap bek dan kiper lawan.',
    effectHint: '+Efektivitas high press & perebutan bola tinggi · Stamina cepat turun',
  },
  complete_forward: {
    id: 'complete_forward',
    label: 'Complete Forward',
    shortLabel: 'CF',
    group: 'striker',
    summary: 'Serba bisa dalam menahan bola, menggiring, membuka ruang, dan mencetak gol.',
    effectHint: '+Keseimbangan gol, umpan kunci & dribel di lini depan',
  },
};

export function getAvailableRolesForSlot(roleLabel: string): DetailedPlayerRole[] {
  const base = getSlotRole(roleLabel);
  switch (base) {
    case 'goalkeeper':
      return ['shot_stopper', 'sweeper_keeper'];
    case 'center_back':
      return ['ball_playing_def', 'stopper', 'cover'];
    case 'fullback':
      return ['defensive_fullback', 'attacking_fullback', 'wing_back'];
    case 'defensive_mid':
      return ['deep_lying', 'ball_winner', 'box_to_box', 'playmaker'];
    case 'central_mid':
    case 'attacking_mid':
      return ['playmaker', 'box_to_box', 'ball_winner', 'deep_lying'];
    case 'winger':
      return ['winger', 'inside_forward', 'wide_playmaker'];
    case 'striker':
      return ['complete_forward', 'poacher', 'target_man', 'pressing_forward'];
  }
}

export function getDefaultRoleForSlot(roleLabel: string, player?: Player): DetailedPlayerRole {
  const allowed = getAvailableRolesForSlot(roleLabel);
  if (player?.preferredRole && allowed.includes(player.preferredRole)) {
    return player.preferredRole;
  }
  const base = getSlotRole(roleLabel);
  if (base === 'goalkeeper') return 'shot_stopper';
  if (base === 'center_back') {
    if (player && player.attributes.pas >= player.attributes.phy + 2) return 'ball_playing_def';
    return roleLabel === 'LCB' ? 'stopper' : 'cover';
  }
  if (base === 'fullback') {
    if (roleLabel === 'LWB' || roleLabel === 'RWB') return 'wing_back';
    if (player && player.attributes.pac >= 80 && player.attributes.pas >= 73) return 'attacking_fullback';
    return 'defensive_fullback';
  }
  if (base === 'defensive_mid') {
    if (player && player.attributes.def >= player.attributes.pas + 2) return 'ball_winner';
    return 'deep_lying';
  }
  if (base === 'attacking_mid') return 'playmaker';
  if (base === 'central_mid') {
    if (player && player.attributes.pas >= 78) return 'playmaker';
    return 'box_to_box';
  }
  if (base === 'winger') {
    if (player && player.attributes.sho >= player.attributes.pas + 2) return 'inside_forward';
    if (roleLabel === 'LAM' || roleLabel === 'RAM') return 'wide_playmaker';
    return 'winger';
  }
  if (player && player.attributes.phy >= 81 && player.attributes.pac < 77) return 'target_man';
  if (player && player.attributes.sho >= 82 && player.attributes.pas < 73) return 'poacher';
  return 'complete_forward';
}

export function getSlotDetailedRole(
  tactics: Tactics,
  slotIndex: number,
  roleLabel: string,
  player?: Player
): DetailedPlayerRole {
  const allowed = getAvailableRolesForSlot(roleLabel);
  const assigned = tactics.slotRoles?.[slotIndex];
  if (assigned && allowed.includes(assigned)) return assigned;
  return getDefaultRoleForSlot(roleLabel, player);
}

export const DEFAULT_PLAYER_INSTRUCTIONS: PlayerInstructions = {
  attacking: 'balanced',
  defensive: 'balanced',
  passing: 'mixed',
  positioning: 'hold',
};

export function getSlotInstructions(tactics: Tactics, slotIndex: number): PlayerInstructions {
  return tactics.slotInstructions?.[slotIndex] ?? DEFAULT_PLAYER_INSTRUCTIONS;
}

export const INSTRUCTION_LABELS: {
  attacking: Record<InstructionAttacking, string>;
  defensive: Record<InstructionDefensive, string>;
  passing: Record<InstructionPassing, string>;
  positioning: Record<InstructionPositioning, string>;
} = {
  attacking: {
    balanced: 'Seimbang',
    stay_forward: 'Tetap di Depan (Stay Forward)',
    get_into_box: 'Masuk Kotak Penalti (Get Into Box)',
    roam: 'Jelajah Bebas (Roam)',
  },
  defensive: {
    balanced: 'Seimbang',
    stay_back: 'Jaga Belakang (Stay Back)',
    press_more: 'Tekan Agresif (Press More)',
    mark_tighter: 'Tempel Ketat (Mark Tighter)',
  },
  passing: {
    mixed: 'Campuran',
    short: 'Umpan Pendek',
    direct: 'Umpan Langsung',
  },
  positioning: {
    hold: 'Jaga Posisi (Hold Position)',
    roam: 'Bebas Bergerak (Roam)',
    stay_wide: 'Melebar (Stay Wide)',
    cut_inside: 'Tusuk ke Dalam (Cut Inside)',
  },
};

export const DEFAULT_TACTICAL_SLIDERS: TacticalSliders = {
  defensiveLine: 52,
  pressingIntensity: 55,
  passingTempo: 55,
  passingDirectness: 50,
  attackingWidth: 58,
  defensiveWidth: 55,
  mentality: 55,
  buildUpSpeed: 55,
};

export interface TeamTacticPresetSpec {
  id: TeamTacticPreset;
  label: string;
  mentality: Mentality;
  pressing: Pressing;
  passing: PassingStyle;
  approach: TacticalApproach;
  sliders: TacticalSliders;
  pros: string;
  cons: string;
  description: string;
}

export const TEAM_TACTIC_PRESETS: Record<TeamTacticPreset, TeamTacticPresetSpec> = {
  balanced: {
    id: 'balanced',
    label: 'Balanced (Seimbang)',
    mentality: 'balanced',
    pressing: 'medium',
    passing: 'mixed',
    approach: 'balanced',
    sliders: {
      defensiveLine: 52,
      pressingIntensity: 55,
      passingTempo: 55,
      passingDirectness: 50,
      attackingWidth: 58,
      defensiveWidth: 55,
      mentality: 54,
      buildUpSpeed: 55,
    },
    pros: 'Fleksibel menghadapi berbagai formasi tanpa celah ekstrem',
    cons: 'Tidak memiliki dominasi spesifik di satu fase permainan',
    description: 'Struktur seimbang antara build-up sabar dan transisi bertahan.',
  },
  attacking: {
    id: 'attacking',
    label: 'Attacking (Menyerang)',
    mentality: 'attacking',
    pressing: 'high',
    passing: 'mixed',
    approach: 'wing_play',
    sliders: {
      defensiveLine: 72,
      pressingIntensity: 74,
      passingTempo: 74,
      passingDirectness: 56,
      attackingWidth: 76,
      defensiveWidth: 62,
      mentality: 80,
      buildUpSpeed: 72,
    },
    pros: 'Volume tembakan tinggi, dukungan penuh di kotak penalti & sayap',
    cons: 'Garis belakang terbuka lebar terhadap serangan balik cepat',
    description: 'Mendorong bek sayap dan gelandang naik menekan di area lawan.',
  },
  defensive: {
    id: 'defensive',
    label: 'Defensive (Disiplin)',
    mentality: 'defensive',
    pressing: 'low',
    passing: 'direct',
    approach: 'counter',
    sliders: {
      defensiveLine: 30,
      pressingIntensity: 34,
      passingTempo: 44,
      passingDirectness: 68,
      attackingWidth: 44,
      defensiveWidth: 38,
      mentality: 30,
      buildUpSpeed: 52,
    },
    pros: 'Lini belakang kompak, hemat stamina & minim ruang antar lini',
    cons: 'Kesulitan mengontrol bola dan suplai ke striker terbatas',
    description: 'Memprioritaskan keamanan gawang dengan dua lapis pertahanan rapat.',
  },
  possession: {
    id: 'possession',
    label: 'Possession (Penguasaan Bola)',
    mentality: 'balanced',
    pressing: 'medium',
    passing: 'short',
    approach: 'possession',
    sliders: {
      defensiveLine: 64,
      pressingIntensity: 62,
      passingTempo: 46,
      passingDirectness: 24,
      attackingWidth: 64,
      defensiveWidth: 52,
      mentality: 58,
      buildUpSpeed: 40,
    },
    pros: 'Dominasi penguasaan bola, umpan pendek rapi & peluang berkualitas',
    cons: 'Rentan serangan balik kilat & terhambat lapangan basah',
    description: 'Sirkulasi bola sabar dari belakang untuk membongkar blok lawan.',
  },
  counter: {
    id: 'counter',
    label: 'Counter Attack (Serangan Balik)',
    mentality: 'defensive',
    pressing: 'medium',
    passing: 'direct',
    approach: 'counter',
    sliders: {
      defensiveLine: 36,
      pressingIntensity: 48,
      passingTempo: 76,
      passingDirectness: 78,
      attackingWidth: 62,
      defensiveWidth: 44,
      mentality: 44,
      buildUpSpeed: 86,
    },
    pros: 'xG tinggi saat lawan naik menyerang & transisi vertikal tajam',
    cons: 'Menyerahkan penguasaan bola sehingga terus menerima tekanan',
    description: 'Menunggu lawan terbuka sebelum melancarkan umpan terobosan kilat.',
  },
  high_press: {
    id: 'high_press',
    label: 'High Press (Tekanan Tinggi)',
    mentality: 'attacking',
    pressing: 'high',
    passing: 'mixed',
    approach: 'balanced',
    sliders: {
      defensiveLine: 78,
      pressingIntensity: 88,
      passingTempo: 78,
      passingDirectness: 58,
      attackingWidth: 66,
      defensiveWidth: 64,
      mentality: 70,
      buildUpSpeed: 74,
    },
    pros: 'Tekel & intersep tinggi, memaksa lawan salah umpan di wilayahnya',
    cons: 'Stamina terkuras drastis & celah belakang bek membesar setelah 65’',
    description: 'Gegenpressing agresif untuk merebut bola secepat mungkin.',
  },
  low_block: {
    id: 'low_block',
    label: 'Low Block (Blok Rendah)',
    mentality: 'defensive',
    pressing: 'low',
    passing: 'direct',
    approach: 'counter',
    sliders: {
      defensiveLine: 22,
      pressingIntensity: 24,
      passingTempo: 40,
      passingDirectness: 74,
      attackingWidth: 46,
      defensiveWidth: 32,
      mentality: 26,
      buildUpSpeed: 64,
    },
    pros: 'Pertahanan sangat rapat di kotak penalti & stamina terjaga penuh',
    cons: 'Penguasaan bola sangat rendah & serangan bergantung penuh pada transisi',
    description: 'Menutup ruang tembak lawan dengan blok dalam di dekat kotak penalti.',
  },
  direct_play: {
    id: 'direct_play',
    label: 'Direct Play (Umpan Langsung)',
    mentality: 'balanced',
    pressing: 'medium',
    passing: 'direct',
    approach: 'wing_play',
    sliders: {
      defensiveLine: 48,
      pressingIntensity: 54,
      passingTempo: 80,
      passingDirectness: 86,
      attackingWidth: 74,
      defensiveWidth: 54,
      mentality: 62,
      buildUpSpeed: 88,
    },
    pros: 'Cepat mencapai kotak penalti lewat bola panjang & target man',
    cons: 'Akurasi umpan turun, kehilangan bola lebih sering & risiko offside naik',
    description: 'Melewati lini tengah secepat mungkin menuju penyerang dan sayap.',
  },
};

export function getEffectiveSliders(tactics: Tactics): TacticalSliders {
  const base: TacticalSliders = tactics.sliders
    ? { ...tactics.sliders }
    : tactics.preset && TEAM_TACTIC_PRESETS[tactics.preset]
    ? { ...TEAM_TACTIC_PRESETS[tactics.preset].sliders }
    : { ...DEFAULT_TACTICAL_SLIDERS };

  if (tactics.mentality === 'attacking') {
    base.mentality = Math.max(base.mentality, 76);
    base.defensiveLine = Math.max(base.defensiveLine, 66);
    base.attackingWidth = Math.max(base.attackingWidth, 68);
  } else if (tactics.mentality === 'defensive') {
    base.mentality = Math.min(base.mentality, 32);
    base.defensiveLine = Math.min(base.defensiveLine, 34);
    base.defensiveWidth = Math.min(base.defensiveWidth, 42);
  }
  if (tactics.pressing === 'high') {
    base.pressingIntensity = Math.max(base.pressingIntensity, 82);
    base.defensiveLine = Math.max(base.defensiveLine, 70);
  } else if (tactics.pressing === 'low') {
    base.pressingIntensity = Math.min(base.pressingIntensity, 32);
    base.defensiveLine = Math.min(base.defensiveLine, 36);
  }
  if (tactics.passing === 'short') {
    base.passingDirectness = Math.min(base.passingDirectness, 32);
  } else if (tactics.passing === 'direct') {
    base.passingDirectness = Math.max(base.passingDirectness, 76);
  }
  if (tactics.approach === 'possession') {
    base.passingDirectness = Math.min(base.passingDirectness, 34);
  } else if (tactics.approach === 'counter') {
    base.buildUpSpeed = Math.max(base.buildUpSpeed, 78);
    base.defensiveLine = Math.min(base.defensiveLine, 42);
  } else if (tactics.approach === 'wing_play') {
    base.attackingWidth = Math.max(base.attackingWidth, 76);
  }
  return base;
}

export function applyPresetToTactics(current: Tactics, presetId: TeamTacticPreset): Tactics {
  const spec = TEAM_TACTIC_PRESETS[presetId];
  return {
    ...current,
    preset: presetId,
    mentality: spec.mentality,
    pressing: spec.pressing,
    passing: spec.passing,
    approach: spec.approach,
    sliders: { ...spec.sliders },
  };
}

export function resolveClubLeadershipAndSetPieces(
  club: Club,
  customLineupIds?: string[]
): { captainId: string; setPieces: SetPieceTactics } {
  const lineupIds = customLineupIds ?? club.lineupIds;
  const playerMap = new Map(club.players.map((p) => [p.id, p]));
  const starters = lineupIds
    .map((id) => playerMap.get(id))
    .filter((p): p is Player => Boolean(p));
  const pool = starters.length > 0 ? starters : club.players;
  const outfield = pool.filter((p) => p.position !== 'GK');
  const activeOutfield = outfield.length > 0 ? outfield : pool;

  const existingCaptain = club.tactics.captainId ? playerMap.get(club.tactics.captainId) : undefined;
  const defaultCaptain =
    [...pool].sort(
      (a, b) =>
        (b.leadership ?? b.ovr) * 0.55 +
        b.age * 0.8 +
        b.ovr * 0.35 -
        ((a.leadership ?? a.ovr) * 0.55 + a.age * 0.8 + a.ovr * 0.35)
    )[0]?.id ?? '';

  const sp = club.tactics.setPieces;
  const byShot = [...activeOutfield].sort((a, b) => b.attributes.sho - a.attributes.sho || b.ovr - a.ovr);
  const byPass = [...activeOutfield].sort((a, b) => b.attributes.pas - a.attributes.pas || b.ovr - a.ovr);
  const bySetPiece = [...activeOutfield].sort(
    (a, b) =>
      b.attributes.sho + b.attributes.pas - (a.attributes.sho + a.attributes.pas) || b.ovr - a.ovr
  );
  const byAerial = [...activeOutfield].sort(
    (a, b) =>
      b.attributes.phy * 0.6 +
      (b.position === 'DEF' || b.position === 'FWD' ? 8 : 0) -
      (a.attributes.phy * 0.6 + (a.position === 'DEF' || a.position === 'FWD' ? 8 : 0))
  );

  const penPrimary =
    sp?.penaltyTakerId && playerMap.has(sp.penaltyTakerId)
      ? sp.penaltyTakerId
      : byShot[0]?.id;
  const penBackup =
    sp?.penaltyBackupId && playerMap.has(sp.penaltyBackupId) && sp.penaltyBackupId !== penPrimary
      ? sp.penaltyBackupId
      : byShot.find((p) => p.id !== penPrimary)?.id ?? penPrimary;

  return {
    captainId: existingCaptain ? existingCaptain.id : defaultCaptain,
    setPieces: {
      cornerRoutine: sp?.cornerRoutine ?? 'near_post',
      cornerTakerId:
        sp?.cornerTakerId && playerMap.has(sp.cornerTakerId) ? sp.cornerTakerId : byPass[0]?.id,
      cornerTargetId:
        sp?.cornerTargetId && playerMap.has(sp.cornerTargetId)
          ? sp.cornerTargetId
          : byAerial[0]?.id,
      freeKickRoutine: sp?.freeKickRoutine ?? 'direct',
      freeKickTakerId:
        sp?.freeKickTakerId && playerMap.has(sp.freeKickTakerId)
          ? sp.freeKickTakerId
          : bySetPiece[0]?.id,
      penaltyTakerId: penPrimary,
      penaltyBackupId: penBackup,
      defensiveMarking: sp?.defensiveMarking ?? 'mixed',
    },
  };
}

export type FormationVulnerability =
  | 'flanks'
  | 'half_spaces'
  | 'between_lines'
  | 'flank_transitions'
  | 'isolated_attack';

export interface FormationTacticalProfile {
  formation: FormationId;
  width: number; // 0..100
  centralDensity: number; // 0..100
  defensiveStability: number; // 0..100
  pressingReach: number; // 0..100
  transitionThreat: number; // 0..100
  vulnerableArea: FormationVulnerability;
  summary: string;
  strengthNote: string;
  riskNote: string;
}

const FORMATION_PROFILES: Record<FormationId, FormationTacticalProfile> = {
  '4-3-3': {
    formation: '4-3-3',
    width: 84,
    centralDensity: 72,
    defensiveStability: 74,
    pressingReach: 86,
    transitionThreat: 82,
    vulnerableArea: 'between_lines',
    summary: 'Lebar sayap agresif dengan tiga gelandang untuk pressing tinggi.',
    strengthNote: 'Menekan sisi sayap lawan dan dominan saat transisi cepat lewat LW/RW.',
    riskNote: 'Ruang di antara bek dan gelandang mudah terbuka jika dua CM terlalu maju.',
  },
  '4-4-2': {
    formation: '4-4-2',
    width: 76,
    centralDensity: 66,
    defensiveStability: 82,
    pressingReach: 72,
    transitionThreat: 80,
    vulnerableArea: 'half_spaces',
    summary: 'Dua blok empat pemain yang kompak dengan duet dua penyerang di depan.',
    strengthNote: 'Solid saat bertahan rapat dan berbahaya lewat umpan langsung ke duet striker.',
    riskNote: 'Kalah jumlah di pusat lapangan melawan tiga gelandang serta rentan di half-space.',
  },
  '3-5-2': {
    formation: '3-5-2',
    width: 68,
    centralDensity: 88,
    defensiveStability: 73,
    pressingReach: 76,
    transitionThreat: 77,
    vulnerableArea: 'flanks',
    summary: 'Kepadatan lima gelandang di pusat permainan dengan tiga bek sentral.',
    strengthNote: 'Menguasai lini tengah dan membangun kombinasi umpan pendek dari dalam.',
    riskNote: 'Area belakang bek sayap (flanks) sangat rentan saat lawan menyerang lewat sisi lebar.',
  },
  '4-2-3-1': {
    formation: '4-2-3-1',
    width: 78,
    centralDensity: 84,
    defensiveStability: 80,
    pressingReach: 80,
    transitionThreat: 79,
    vulnerableArea: 'flank_transitions',
    summary: 'Double pivot menjaga keseimbangan sementara CAM dan sayap menyuplai striker tunggal.',
    strengthNote: 'Kontrol ruang antar lini sangat rapi dengan perlindungan dua gelandang bertahan.',
    riskNote: 'Transisi balik di sisi sayap terbuka jika fullback dan gelandang serang telat turun.',
  },
  '5-4-1': {
    formation: '5-4-1',
    width: 64,
    centralDensity: 74,
    defensiveStability: 91,
    pressingReach: 60,
    transitionThreat: 70,
    vulnerableArea: 'isolated_attack',
    summary: 'Lima bek dan empat gelandang membentuk blok ultra-kompak dengan striker tunggal.',
    strengthNote: 'Menutup rapat kotak penalti, melindungi sisi sayap, dan sangat sulit ditembus.',
    riskNote: 'Striker tunggal mudah terisolasi jika gelandang gagal cepat mendukung transisi.',
  },
};

export function getFormationProfile(formation: FormationId): FormationTacticalProfile {
  return FORMATION_PROFILES[formation];
}

export function getTacticalApproachLabel(approach?: TacticalApproach): string {
  switch (approach) {
    case 'possession':
      return 'Penguasaan Bola';
    case 'counter':
      return 'Serangan Balik';
    case 'wing_play':
      return 'Eksploitasi Sayap';
    default:
      return 'Seimbang';
  }
}

export type PositionFit = 'natural' | 'adjacent' | 'out';

export function getPositionFit(playerPos: Position, slotPos: Position): PositionFit {
  if (playerPos === slotPos) return 'natural';
  if (playerPos === 'GK' || slotPos === 'GK') return 'out';
  if (
    (playerPos === 'DEF' && slotPos === 'MID') ||
    (playerPos === 'MID' && (slotPos === 'DEF' || slotPos === 'FWD')) ||
    (playerPos === 'FWD' && slotPos === 'MID')
  ) {
    return 'adjacent';
  }
  return 'out';
}

export interface PlayerMatchCondition {
  stamina: number;
  fitness: number;
  fatigue: number;
  matchSharpness: number;
  recovery: number;
  morale: number;
  recentFormAvg: number;
  isFatigued: boolean;
  isLowMorale: boolean;
  executionMultiplier: number; // 0.62..1.08
  pressingMultiplier: number; // 0.45..1.10
  errorRiskBonus: number; // 0..0.34
  injuryRiskMultiplier: number; // 1.0..2.8
}

export function getPlayerMatchCondition(
  player: Player,
  liveStamina?: number,
  isInjuredInMatch = false
): PlayerMatchCondition {
  const stamina = Math.max(15, Math.min(100, liveStamina ?? player.stamina));
  const fitness = Math.max(30, Math.min(100, player.fitness ?? Math.min(100, stamina + 4)));
  const fatigue = Math.max(0, Math.min(100, player.fatigue ?? Math.max(0, 100 - stamina)));
  const matchSharpness = Math.max(40, Math.min(100, player.matchSharpness ?? 78));
  const recovery = Math.max(45, Math.min(100, player.recovery ?? Math.round(70 + (player.attributes.phy - 70) * 0.4)));
  const morale = Math.max(25, Math.min(100, player.morale));
  const recentFormAvg =
    player.formHistory && player.formHistory.length > 0
      ? player.formHistory.reduce((acc, r) => acc + r, 0) / player.formHistory.length
      : 6.7;

  const isFatigued = stamina < 58 || fatigue >= 58 || fitness < 65;
  const isLowMorale = morale < 56;

  // Non-linear stamina + fitness/fatigue + sharpness + morale + form model
  const staminaExec =
    stamina >= 62 ? 0.94 + (stamina - 62) * 0.0018 : 0.72 + ((stamina - 15) / 47) * 0.22;
  const fatigueExec = fatigue <= 35 ? 1.0 : Math.max(0.84, 1 - (fatigue - 35) * 0.0024);
  const sharpnessExec = 0.96 + (matchSharpness - 75) * 0.0012; // 0.918..1.03
  const moraleExec = 0.92 + (morale / 100) * 0.1; // 0.94..1.02
  const formExec = 0.96 + Math.max(-0.04, Math.min(0.05, (recentFormAvg - 6.7) * 0.025));
  const injuryPenalty = isInjuredInMatch ? 0.85 : 1;

  const executionMultiplier = Number(
    Math.max(
      0.62,
      Math.min(1.08, staminaExec * fatigueExec * sharpnessExec * moraleExec * formExec * injuryPenalty)
    ).toFixed(3)
  );

  // Pressing effectiveness decays sharply once stamina falls under 60% or fatigue >= 58
  const staminaPress =
    stamina >= 68
      ? 1 + (stamina - 68) * 0.002
      : Math.max(0.5, 0.5 + ((stamina - 15) / 53) * 0.5);
  const phyPress = 0.92 + (player.attributes.phy / 100) * 0.14;
  const fatiguePressPenalty = fatigue > 45 ? Math.max(0.75, 1 - (fatigue - 45) * 0.004) : 1;
  const pressingMultiplier = Number(
    Math.max(0.45, Math.min(1.1, staminaPress * phyPress * fatiguePressPenalty * (isInjuredInMatch ? 0.78 : 1))).toFixed(3)
  );

  let errorRiskBonus = 0;
  if (stamina < 58) errorRiskBonus += ((58 - stamina) / 43) * 0.16;
  if (fatigue >= 52) errorRiskBonus += ((fatigue - 52) / 48) * 0.08;
  if (matchSharpness < 62) errorRiskBonus += 0.03;
  if (morale < 56) errorRiskBonus += ((56 - morale) / 31) * 0.07;
  if (recentFormAvg < 6.3) errorRiskBonus += 0.04;
  if (isInjuredInMatch) errorRiskBonus += 0.08;

  let injuryRiskMultiplier = 1;
  if (stamina < 52) injuryRiskMultiplier += (52 - stamina) * 0.026;
  if (fatigue >= 55) injuryRiskMultiplier += (fatigue - 55) * 0.018;
  if (player.attributes.phy < 68) injuryRiskMultiplier += 0.18;
  if (isInjuredInMatch) injuryRiskMultiplier += 0.4;

  return {
    stamina,
    fitness,
    fatigue,
    matchSharpness,
    recovery,
    morale,
    recentFormAvg: Number(recentFormAvg.toFixed(1)),
    isFatigued,
    isLowMorale,
    executionMultiplier,
    pressingMultiplier,
    errorRiskBonus: Number(Math.min(0.35, errorRiskBonus).toFixed(3)),
    injuryRiskMultiplier: Number(Math.min(2.8, injuryRiskMultiplier).toFixed(2)),
  };
}

export function getRoleFitScore(
  player: Player,
  slot: FormationSlot,
  role: DetailedPlayerRole
): number {
  const basePosFit = getPositionFit(player.position, slot.requiredPosition);
  const baseScore = basePosFit === 'natural' ? 100 : basePosFit === 'adjacent' ? 76 : 42;
  // Mild role-attribute suitability adjustment (-6 to +4)
  const attr = player.attributes;
  if (role === 'playmaker' || role === 'wide_playmaker' || role === 'deep_lying') {
    return baseScore + (attr.pas >= 78 ? 3 : attr.pas < 68 ? -5 : 0);
  }
  if (role === 'inside_forward' || role === 'poacher') {
    return baseScore + (attr.sho >= 78 ? 3 : attr.sho < 68 ? -4 : 0);
  }
  if (role === 'target_man' || role === 'stopper' || role === 'ball_winner') {
    return baseScore + (attr.phy >= 78 ? 3 : attr.phy < 68 ? -4 : 0);
  }
  if (role === 'attacking_fullback' || role === 'wing_back' || role === 'winger') {
    return baseScore + (attr.pac >= 79 ? 3 : attr.pac < 68 ? -4 : 0);
  }
  return baseScore;
}

export function calculateTeamChemistry(club: Club, customLineupIds?: string[]): number {
  const slots = FORMATIONS[club.tactics.formation];
  const lineupIds = customLineupIds ?? club.lineupIds;
  const playerMap = new Map(club.players.map((p) => [p.id, p]));
  const starterSet = new Set(lineupIds.filter(Boolean));

  let fitPoints = 0;
  let moraleSum = 0;
  let formSum = 0;
  let staminaSum = 0;
  let starterCount = 0;
  const nationalities: string[] = [];

  slots.forEach((slot, idx) => {
    const pid = lineupIds[idx];
    const p = pid ? playerMap.get(pid) : undefined;
    if (!p) return;
    starterCount += 1;
    const role = getSlotDetailedRole(club.tactics, idx, slot.roleLabel, p);
    fitPoints += getRoleFitScore(p, slot, role);
    moraleSum += p.morale;
    staminaSum += p.stamina;
    const avgForm =
      p.formHistory.length > 0
        ? p.formHistory.reduce((acc, r) => acc + r, 0) / p.formHistory.length
        : 6.7;
    formSum += avgForm;
    nationalities.push(p.nationality);
  });

  if (starterCount === 0) return 55;

  const avgFit = Math.min(100, fitPoints / starterCount); // 42..100
  const avgMorale = moraleSum / starterCount; // 25..100
  const avgStamina = staminaSum / starterCount; // 15..100
  const avgForm = formSum / starterCount; // 5..9

  // Shared nationality links among starters
  const natCounts = new Map<string, number>();
  for (const nat of nationalities) {
    natCounts.set(nat, (natCounts.get(nat) ?? 0) + 1);
  }
  let sharedLinks = 0;
  for (const count of natCounts.values()) {
    if (count >= 2) sharedLinks += count - 1;
  }
  const nationalityBonus = Math.min(7, sharedLinks * 1.4);

  // Player relationships & matches played together among active starters
  let relationshipDelta = 0;
  for (const rel of club.relationships ?? []) {
    if (!starterSet.has(rel.playerAId) || !starterSet.has(rel.playerBId)) continue;
    if (rel.status === 'compatible') relationshipDelta += 1.6;
    else if (rel.status === 'conflict') relationshipDelta -= 3.2;
  }
  relationshipDelta = Math.max(-10, Math.min(7, relationshipDelta));

  // Lineup continuity stability (too many abrupt changes temporarily dips cohesion)
  const stability = club.lineupStability ?? 84;
  const stabilityAdj = (stability - 80) * 0.14;

  const formScore = Math.max(45, Math.min(98, 68 + (avgForm - 6.7) * 14));

  const rawChemistry =
    avgFit * 0.43 +
    avgMorale * 0.24 +
    avgStamina * 0.11 +
    formScore * 0.1 +
    nationalityBonus +
    relationshipDelta +
    stabilityAdj;

  return Math.max(38, Math.min(99, Math.round(rawChemistry)));
}

export function getEffectivePlayerRating(player: Player, slotPos: Position): number {
  const fit = getPositionFit(player.position, slotPos);
  const fitMultiplier = fit === 'natural' ? 1 : fit === 'adjacent' ? 0.9 : 0.72;
  const condition = getPlayerMatchCondition(player);
  const injFactor = (player.injuredMatches ?? 0) > 0 ? 0.8 : 1;
  return Math.round(player.ovr * fitMultiplier * condition.executionMultiplier * injFactor);
}

export interface TeamStrength {
  attack: number;
  midfield: number;
  defense: number;
  overall: number;
}

export function calculateTeamStrength(
  club: Club,
  customLineupIds?: string[],
  customTactics?: Tactics
): TeamStrength {
  const tactics = customTactics ?? club.tactics;
  const slots = FORMATIONS[tactics.formation];
  const lineupIds = customLineupIds ?? club.lineupIds;
  const playerMap = new Map(club.players.map((p) => [p.id, p]));
  const sliders = getEffectiveSliders(tactics);

  let defSum = 0;
  let defCount = 0;
  let midSum = 0;
  let midCount = 0;
  let fwdSum = 0;
  let fwdCount = 0;
  let roleAttMod = 0;
  let roleMidMod = 0;
  let roleDefMod = 0;

  slots.forEach((slot, idx) => {
    const pid = lineupIds[idx];
    const player = pid ? playerMap.get(pid) : undefined;
    const rating = player ? getEffectivePlayerRating(player, slot.requiredPosition) : 60;
    const role = getSlotDetailedRole(tactics, idx, slot.roleLabel, player);
    const instr = getSlotInstructions(tactics, idx);

    if (slot.requiredPosition === 'GK' || slot.requiredPosition === 'DEF') {
      defSum += rating;
      defCount += 1;
    } else if (slot.requiredPosition === 'MID') {
      midSum += rating;
      midCount += 1;
    } else {
      fwdSum += rating;
      fwdCount += 1;
    }

    // Detailed role & instruction micro-shifts (always paired with trade-offs)
    if (role === 'attacking_fullback' || role === 'wing_back') {
      roleAttMod += 0.45;
      roleDefMod -= 0.3;
    } else if (role === 'defensive_fullback' || role === 'cover') {
      roleDefMod += 0.5;
      roleAttMod -= 0.25;
    } else if (role === 'inside_forward' || role === 'poacher') {
      roleAttMod += 0.45;
      roleMidMod -= 0.2;
    } else if (role === 'playmaker' || role === 'deep_lying' || role === 'wide_playmaker') {
      roleMidMod += 0.45;
    } else if (role === 'ball_winner' || role === 'stopper') {
      roleDefMod += 0.35;
      roleMidMod += 0.25;
    }

    if (instr.attacking === 'get_into_box' || instr.attacking === 'stay_forward') {
      roleAttMod += 0.25;
      roleDefMod -= 0.2;
    }
    if (instr.defensive === 'stay_back' || instr.defensive === 'mark_tighter') {
      roleDefMod += 0.28;
      roleAttMod -= 0.18;
    }
  });

  let defense = (defCount > 0 ? defSum / defCount : 65) + roleDefMod;
  let midfield = (midCount > 0 ? midSum / midCount : 65) + roleMidMod;
  let attack = (fwdCount > 0 ? fwdSum / fwdCount : 65) + roleAttMod;

  // Apply tactical mentality + slider modifiers (every choice has gains & trade-offs)
  const mentalityShift = (sliders.mentality - 52) * 0.08; // -2.5 .. +3.0
  attack += mentalityShift;
  defense -= mentalityShift * 0.82;

  const pressShift = (sliders.pressingIntensity - 54) * 0.05; // -1.9 .. +2.0
  midfield += pressShift;
  if (sliders.defensiveLine >= 68) {
    defense -= 0.8; // high line leaves space behind
    midfield += 0.6;
  } else if (sliders.defensiveLine <= 36) {
    defense += 1.4; // deep compact line
    attack -= 0.7;
  }

  // Defensive compactness trade-off
  if (sliders.defensiveWidth <= 40) {
    defense += 0.9;
  }

  // Tactical approach modifiers (with explicit trade-offs)
  const approach = tactics.approach ?? 'balanced';
  if (approach === 'possession') {
    midfield += 1.6;
    attack -= 0.5;
  } else if (approach === 'counter') {
    defense += 1.1;
    attack += 1.1;
    midfield -= 1.4;
  } else if (approach === 'wing_play') {
    attack += 1.4;
    midfield -= 0.7;
  }

  // Subtle formation profile influence
  const profile = getFormationProfile(tactics.formation);
  midfield += (profile.centralDensity - 75) * 0.05;
  defense += (profile.defensiveStability - 76) * 0.05;

  const overall = Math.round((attack + midfield + defense) / 3);
  return {
    attack: Math.round(attack),
    midfield: Math.round(midfield),
    defense: Math.round(defense),
    overall,
  };
}

export function pickBestLineup(players: Player[], formation: FormationId): string[] {
  const slots = FORMATIONS[formation];
  const isAvailable = (p: Player) => p.suspendedMatches === 0 && (p.injuredMatches ?? 0) === 0;
  const available = [...players]
    .filter(isAvailable)
    .sort((a, b) => {
      const aFat = a.fatigue ?? 15;
      const bFat = b.fatigue ?? 15;
      const aScore = a.ovr * (0.7 + (a.stamina / 100) * 0.25) - aFat * 0.08;
      const bScore = b.ovr * (0.7 + (b.stamina / 100) * 0.25) - bFat * 0.08;
      return bScore - aScore;
    });

  const picked = new Set<string>();
  const lineup: string[] = new Array(11).fill('');

  // Pass 1: natural position fit
  slots.forEach((slot, idx) => {
    const match = available.find((p) => !picked.has(p.id) && p.position === slot.requiredPosition);
    if (match) {
      picked.add(match.id);
      lineup[idx] = match.id;
    }
  });

  // Pass 2: fill any remaining slot with highest available player
  const fallbackPool = [...players].sort((a, b) => b.ovr - a.ovr);
  slots.forEach((slot, idx) => {
    if (!lineup[idx]) {
      const candidate =
        available.find(
          (p) => !picked.has(p.id) && getPositionFit(p.position, slot.requiredPosition) === 'adjacent'
        ) ??
        available.find((p) => !picked.has(p.id)) ??
        fallbackPool.find((p) => !picked.has(p.id));
      if (candidate) {
        picked.add(candidate.id);
        lineup[idx] = candidate.id;
      }
    }
  });

  return lineup;
}

export function swapLineupPlayers(lineupIds: string[], indexA: number, playerIdB: string): string[] {
  const next = [...lineupIds];
  const indexB = next.indexOf(playerIdB);
  const playerIdA = next[indexA];
  if (indexB !== -1) {
    next[indexA] = playerIdB;
    next[indexB] = playerIdA;
  } else {
    next[indexA] = playerIdB;
  }
  return next;
}

export type MoraleLevel = 'high' | 'steady' | 'low';
export type MoraleTrend = 'up' | 'flat' | 'down';

export interface PlayerMoraleIndicator {
  value: number;
  level: MoraleLevel;
  label: string;
  trend: MoraleTrend;
  delta: number;
  sourceLabel: string | null;
  textColorClass: string;
  trendColorClass: string;
  barColorClass: string;
}

export function getPlayerMoraleIndicator(
  player: Pick<Player, 'morale' | 'lastMoraleDelta' | 'lastMoraleSource'>
): PlayerMoraleIndicator {
  const value = Math.max(0, Math.min(100, Math.round(player.morale)));
  const level: MoraleLevel = value >= 78 ? 'high' : value >= 58 ? 'steady' : 'low';
  const label = level === 'high' ? 'Tinggi' : level === 'steady' ? 'Stabil' : 'Rendah';

  const delta = Math.round(player.lastMoraleDelta ?? 0);
  const trend: MoraleTrend = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';

  const sourceLabel =
    player.lastMoraleSource === 'match'
      ? 'Hasil laga terakhir'
      : player.lastMoraleSource === 'press'
      ? 'Konferensi pers'
      : player.lastMoraleSource === 'squad'
      ? 'Manajemen skuad'
      : null;

  const textColorClass =
    level === 'high'
      ? 'text-emerald-400'
      : level === 'steady'
      ? 'text-amber-400'
      : 'text-rose-400';

  const trendColorClass =
    trend === 'up'
      ? 'text-emerald-400'
      : trend === 'down'
      ? 'text-rose-400'
      : 'text-slate-400';

  const barColorClass =
    level === 'high'
      ? 'bg-emerald-400'
      : level === 'steady'
      ? 'bg-amber-400'
      : 'bg-rose-500';

  return {
    value,
    level,
    label,
    trend,
    delta,
    sourceLabel,
    textColorClass,
    trendColorClass,
    barColorClass,
  };
}

export type RecruitmentPriority = 'prioritas' | 'pantau' | 'aman';
export type SquadDepthTier = 'Strong' | 'Adequate' | 'Weak' | 'Critical';

export interface SquadDepthPositionSummary {
  position: Position;
  label: string;
  count: number;
  availableCount: number;
  recommendedCount: number;
  avgOvr: number;
  avgStamina: number;
  avgMorale: number;
  priority: RecruitmentPriority;
  depthTier: SquadDepthTier;
  depthTierLabel: string;
  statusLabel: string;
  reason: string;
  rankedPlayers: Player[];
}

const POSITION_DEPTH_CONFIG: Array<{
  position: Position;
  label: string;
  recommendedCount: number;
}> = [
  { position: 'GK', label: 'Kiper', recommendedCount: 2 },
  { position: 'DEF', label: 'Bek', recommendedCount: 5 },
  { position: 'MID', label: 'Gelandang', recommendedCount: 5 },
  { position: 'FWD', label: 'Penyerang', recommendedCount: 4 },
];

export function computeSquadDepthByPosition(players: Player[]): SquadDepthPositionSummary[] {
  return POSITION_DEPTH_CONFIG.map(({ position, label, recommendedCount }) => {
    const group = players
      .filter((p) => p.position === position)
      .sort((a, b) => b.ovr - a.ovr);
    const count = group.length;
    const availableCount = group.filter(
      (p) => p.suspendedMatches === 0 && (p.injuredMatches ?? 0) === 0
    ).length;

    if (count === 0) {
      return {
        position,
        label,
        count: 0,
        availableCount: 0,
        recommendedCount,
        avgOvr: 0,
        avgStamina: 0,
        avgMorale: 0,
        priority: 'prioritas',
        depthTier: 'Critical',
        depthTierLabel: 'Kritis',
        statusLabel: 'Prioritas Rekrut',
        reason: `Belum ada pemain (ideal ${recommendedCount}+)`,
        rankedPlayers: [],
      };
    }

    const avgOvr = Math.round(group.reduce((sum, p) => sum + p.ovr, 0) / count);
    const avgStamina = Math.round(group.reduce((sum, p) => sum + p.stamina, 0) / count);
    const avgMorale = Math.round(group.reduce((sum, p) => sum + p.morale, 0) / count);

    let priority: RecruitmentPriority = 'aman';
    let depthTier: SquadDepthTier = 'Strong';
    let depthTierLabel = 'Kuat';
    let statusLabel = 'Kedalaman Aman';
    let reason = `Komposisi terjaga (${availableCount}/${count} siap tampil)`;

    if (availableCount < Math.max(1, Math.floor(recommendedCount / 2)) || count <= 1) {
      priority = 'prioritas';
      depthTier = 'Critical';
      depthTierLabel = 'Kritis';
      statusLabel = 'Prioritas Rekrut';
      reason = `Stok siap main kritis (${availableCount}/${recommendedCount})`;
    } else if (count < recommendedCount) {
      priority = 'prioritas';
      depthTier = 'Weak';
      depthTierLabel = 'Lemah';
      statusLabel = 'Prioritas Rekrut';
      reason = `Hanya ${count} pemain (ideal ${recommendedCount}+)`;
    } else if (avgOvr < 74) {
      priority = 'prioritas';
      depthTier = 'Weak';
      depthTierLabel = 'Lemah';
      statusLabel = 'Prioritas Rekrut';
      reason = `Rata-rata OVR rendah (${avgOvr})`;
    } else if (avgStamina < 68) {
      priority = 'prioritas';
      depthTier = 'Weak';
      depthTierLabel = 'Lemah';
      statusLabel = 'Prioritas Rekrut';
      reason = `Stamina lini menipis (${avgStamina}%)`;
    } else if (avgOvr < 78 || avgStamina < 76 || availableCount < count) {
      priority = 'pantau';
      depthTier = 'Adequate';
      depthTierLabel = 'Memadai';
      statusLabel = 'Perlu Pelapis';
      reason =
        availableCount < count
          ? `${count - availableCount} pemain absen · Pelapis tersedia`
          : avgStamina < 76
          ? `Stamina perlu rotasi (${avgStamina}%)`
          : `Kualitas pelapis bisa ditingkatkan (OVR ${avgOvr})`;
    }

    return {
      position,
      label,
      count,
      availableCount,
      recommendedCount,
      avgOvr,
      avgStamina,
      avgMorale,
      priority,
      depthTier,
      depthTierLabel,
      statusLabel,
      reason,
      rankedPlayers: group,
    };
  });
}



