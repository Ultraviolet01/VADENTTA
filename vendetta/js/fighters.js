// Fighter definitions: files, clips, move tables, powers.
// Move fields:
//   clip   animation name in the GLB
//   bone   strike bone ('RightHand' | 'LeftHand' | 'RightFoot' | 'LeftFoot'); its world
//          position at the strike frame is found automatically (see Fighter.calibrate)
//   ext    weapon length beyond the bone, along the facing direction (m)
//   dmg    damage on clean hit (HP out of 100); stun = hit-stun seconds
//   speed  base playback rate; end = fraction of the clip where the move ends (cuts the settle)
//   lunge  max forward slide during startup to connect (m)
//   heavy  true → big hit reaction + camera shake
export const FIGHTERS = {
  VIPER: {
    name: 'VIPER', file: 'Viper_animated.glb', size: 12915520, color: 0xc9a15a,
    walk: 2.6, height: 1.8, idleSpeed: 1.25,
    clips: {
      idle: 'Sword And Shield Idle', walk: 'Sword And Shield Walk', back: 'Walking Backwards',
      block: 'Sword And Shield Block', dash: 'Sprinting Forward Roll',
      hit: ['Head Hit', 'Hit To Body', 'Head Hit 2'], bigHit: 'Hit To Head', stunned: 'Stunned',
      ko: 'Knocked Down', win: 'Victory', getUp: 'Getting Up',
    },
    moves: {
      light: { clip: 'Sword And Shield Slash 2', bone: 'RightHand', ext: .3, dmg: 6, stun: .35, speed: 1.5, end: .7, lunge: .7 },
      combo: { clip: 'Two Hand Sword Combo', bone: 'RightHand', ext: .3, dmg: 5, stun: .3, speed: 1.6, end: .85, lunge: .9, multi: 3 },
      thrust: { clip: 'Stabbing', bone: 'RightHand', ext: .35, dmg: 8, stun: .4, speed: 1.6, end: .65, lunge: 1.0 },
      kick: { clip: 'Mma Kick', bone: 'RightFoot', ext: .05, dmg: 6, stun: .4, speed: 1.5, end: .7, lunge: .6 },
      heavy: { clip: 'Mma Kick 3', bone: 'RightFoot', ext: .05, dmg: 11, stun: .6, speed: 1.3, end: .75, lunge: .8, heavy: true },
    },
    powers: {
      q: { id: 'dustBlind', name: 'DUST BLIND', cd: 5, cast: 'Withdrawing Sword', castSpeed: 2 },
      e: { id: 'bladeDash', name: 'BLADE DASH', cd: 7.5, cast: 'Stabbing', castSpeed: 2.2, dmg: 12 },
    },
  },
  HAVOC: {
    name: 'HAVOC', file: 'Havoc_animated.glb', size: 5228132, color: 0x88bbff,
    walk: 2.0, height: 1.95, idleSpeed: 0.78,
    clips: {
      idle: 'Fighting Idle', walk: 'Walking', back: 'Walking Backwards',
      block: 'Center Block', dash: 'Sprinting Forward Roll',
      hit: ['Head Hit', 'Hit To Body', 'Head Hit 2'], bigHit: 'Hit To Head', stunned: 'Stunned',
      ko: 'Knocked Down', win: 'Victory', getUp: 'Getting Up',
    },
    moves: {
      light: { clip: 'Punching', bone: 'RightHand', ext: .15, dmg: 5, stun: .35, speed: 1.3, end: .75, lunge: 1.0 },
      combo: { clip: 'Punch Combo', bone: 'RightHand', ext: .15, dmg: 4, stun: .3, speed: 1.4, end: .85, lunge: .8, multi: 3 },
      thrust: { clip: 'Cross Punch', bone: 'RightHand', ext: .15, dmg: 7, stun: .45, speed: 1.5, end: .65, lunge: .8 },
      kick: { clip: 'Mma Kick', bone: 'RightFoot', ext: .05, dmg: 6, stun: .45, speed: 1.4, end: .7, lunge: .6 },
      heavy: { clip: 'Elbow Punching', bone: 'RightHand', ext: .15, dmg: 11, stun: .7, speed: 1.2, end: .8, lunge: 1.1, heavy: true },
    },
    powers: {
      q: { id: 'lightning', name: 'LIGHTNING STRIKE', cd: 9, cast: 'Cross Punch', castSpeed: 2, dmg: 11 },
      e: { id: 'stunWave', name: 'STUN WAVE', cd: 9.5, cast: 'Elbow Punching', castSpeed: 2, dmg: 5, radius: 2.6, stun: 1.3 },
    },
  },
  SIREN: {
    name: 'SIREN', file: 'Siren_animated.glb', size: 19952720, color: 0x3fd6e0,
    walk: 2.4, height: 1.75, idleSpeed: 1, range: 2.4,   // zoner: fights at spear length
    clips: {
      idle: 'Staff Idle', walk: 'Walk', back: 'Walking Backwards',
      block: 'Center Block', dash: 'Sprinting Forward Roll',
      hit: ['Head Hit', 'Hit To Body', 'Head Hit 2'], bigHit: 'Hit To Head', stunned: 'Stunned',
      ko: 'Knocked Down', win: 'Victory', getUp: 'Getting Up',
    },
    moves: {
      light: { clip: 'Spear Thrust', bone: 'RightHand', ext: 1.1, dmg: 7, stun: .35, speed: 1.6, end: .6, lunge: .4, push: .85 },
      combo: { clip: 'Spear Thrust Slash', bone: 'RightHand', ext: 1.0, dmg: 5, stun: .3, speed: 1.6, end: .8, lunge: .4, multi: 3, push: .45 },
      thrust: { clip: 'Spear Thrust', bone: 'RightHand', ext: 1.2, dmg: 10, stun: .4, speed: 1.3, end: .65, lunge: .5, push: .95 },
      kick: { clip: 'Mma Kick', bone: 'RightFoot', ext: .05, dmg: 6, stun: .4, speed: 1.5, end: .7, lunge: .5 },
      heavy: { clip: 'Spear Rising Thrust', bone: 'RightHand', ext: 1.0, dmg: 14, stun: .6, speed: 1.3, end: .7, lunge: .5, heavy: true, push: 1.05 },
    },
    powers: {
      q: { id: 'heal', name: 'HEALING WAVE', cd: 11, cast: 'Staff Idle', castSpeed: 3, heal: 13 },
      e: { id: 'shield', name: 'WATER SHIELD', cd: 10, cast: 'Center Block', castSpeed: 1.5, absorb: 20, time: 4 },
    },
  },
};

