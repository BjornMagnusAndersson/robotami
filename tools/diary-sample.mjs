/* A made-up month of free play as the diary keeps it (version 2, src/core/diary.js): the week of the approved mockup
   (notes/mockups/diary.html, Monday 18 – Sunday 24 January 2027) and three quieter weeks before it. Used by the
   report's tests (tools/test/report.test.mjs) and by `npm run shot -- --menu --diary --date=2027-01-21`, which opens
   the learning report on that Thursday. Nothing here is real play. */

/** A day line (see DayLine in src/types.d.ts) with the defaults filled in. */
const line = (d, more) => ({ d, min: {}, s: 1, ep: [], new: [], ex: [], loops: 0, robots: 0, hard: [], goals: [0, 0], ...more });

/** The sample diary, a fresh copy every call. */
export function sampleBook() {
  return {
    v: 2,
    detail: [{ day: '2027-01-21', notes: {
      'session:': [1, '14:02'], 'time:shop': [1560, '14:44'], 'time:build': [900, '14:30'], 'time:wires': [240, '14:29'], 'time:paint': [180, '14:36'],
      'time:garage': [120, '14:40'], 'time:hall': [960, '14:35'], 'partOn:mover-caster': [1, '14:05'], 'missed:mover-caster': [1, '14:05'],
      'tipped:': [1, '14:11'], 'partOn:arm-short': [1, '14:24'], 'partOff:arm-long': [1, '14:24'], 'partOn:servo-disk': [1, '14:29'], 'wire:': [2, '14:29'],
      'fuse:': [2, '14:33'], 'quickExit:paint': [1, '14:36'], 'paint:': [3, '14:36'], 'squares:': [61, '14:35'],
    } }],
    days: [
      line('2026-12-28', { min: { build: 40, hall: 50, shop: 20 }, ep: [['balance', 'met', '', 0, '', '', 'tipped']], new: ['arm-long'] }),
      line('2026-12-30', { min: { build: 20, hall: 10 }, ep: [['powerShare', 'met', '', 0, '', '', 'powerFuse']], new: ['power-pack'] }),
      line('2027-01-02', { min: { build: 25, hall: 15 }, ep: [['wire', 'fixed', 'wired', 0, 'h', '', 'noPowerWheels']], loops: 2 }),
      line('2027-01-06', { min: { build: 30, hall: 25 }, new: ['light'], ex: ['geysir'] }),
      line('2027-01-09', { min: { build: 20, hall: 20 }, ep: [['snap', 'fixed', 'claw', 4, '', '', '']], loops: 1 }),
      line('2027-01-12', { min: { build: 40, hall: 30 }, ep: [['wire', 'fixed', 'wired', 1, '', '', 'needWireArm']], robots: 1, loops: 3 }),
      line('2027-01-14', { min: { build: 50, hall: 50 }, ep: [['balance', 'met', '', 0, '', '', 'red']], new: ['mover-wheel-big'], loops: 2 }),
      line('2027-01-18', { min: { build: 10, hall: 12, shop: 3 }, ep: [['armLoad', 'met', '', 0, '', '', 'tooHeavy']], hard: [['heavy', 2]], goals: [1, 1] }),
      line('2027-01-20', { min: { build: 14, hall: 16, wires: 4, shop: 4 }, ep: [['powerShare', 'fixed', 'bigger', 1, 'h', '', 'powerFuse']], hard: [['fuse', 2]], loops: 2 }),
      line('2027-01-21', {
        min: { build: 15, hall: 16, wires: 4, paint: 3, garage: 2, shop: 2 },
        ep: [
          ['grip', 'fixed', 'pin', 4, '', '', ''],
          ['balance', 'confirmed', 'wider', 1, '', '', 'tipped'],
          ['snap', 'fixed', 'mover-caster', 3, '', '', ''],
          ['armLoad', 'fixed', 'shorter', 2, 'l', '2027-01-18', 'tooHeavy'],
          ['wire', 'known', 'wired', 0, '', '', ''],
          ['powerShare', 'met', '', 0, '', '', 'powerFuse'],
        ],
        new: ['mover-caster'], loops: 4, hard: [['fuse', 2], ['tipped', 1], ['quickExit', 1], ['missed', 1]], goals: [4, 3],
      }),
      line('2027-01-22', { min: { build: 8, hall: 12 }, ep: [['energy', 'met', '', 0, '', '', 'powerEmpty']], hard: [['empty', 1]] }),
      line('2027-01-23', { s: 2, min: { build: 25, hall: 22, garage: 4, shop: 4 }, robots: 1, loops: 6, ex: ['moon'], new: ['booster'] }),
      line('2027-01-24', { min: { build: 6, hall: 9 } }),
    ],
    weeks: [],
    ideas: {
      wire: ['2026-12-12', '2027-01-02', '2027-01-21'], balance: ['2026-12-14', '2027-01-21', ''], powerShare: ['2026-12-30', '2027-01-20', ''],
      armLoad: ['2027-01-18', '2027-01-21', ''], energy: ['2027-01-22', '', ''],
    },
    open: [],
    seen: ['chassis-car3', 'brain', 'power-aa', 'servo-disk', 'arm-short', 'claw', 'arm-long', 'power-pack', 'light', 'mover-wheel-big', 'mover-caster', 'booster'],
    v1: '',
  };
}
