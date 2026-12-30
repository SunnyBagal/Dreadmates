// Which skulls are taken from the owner's two pictures, in the order of the skulls in FLAG_BADGES. Everything is in pixels of the picture.
//   from   0 for skulls.jpg, 1 for 12skulls.jpg
//   box    x, y, width and height round one skull
//   lined  drawn in black lines on white, so the white inside is bone. The rest are solid black
//   gaps   a point in each white part that is not bone but open air
//   bone   white parts whose outline is left open in the picture
//   middle the line down the middle: `gaps` and `bone` are then given for the left half, and mirrored
//   drop   areas where every shape that lies wholly inside is left out: neighbours and lettering
//   wipe   areas painted white before anything is traced
export const SKULLS = [
  { name: 'Skull over crossbones', from: 1, box: [75, 45, 230, 205] },
  { name: 'Skull and crossbones', from: 1, box: [420, 50, 265, 200] },
  { name: 'Crowned skull', from: 1, box: [780, 25, 265, 250] },
  { name: 'Eyepatch skull', from: 1, box: [1125, 50, 260, 200] },
  { name: 'Neckerchief skull', from: 1, box: [440, 330, 225, 265] },
  { name: 'Smoke mask skull', from: 1, box: [805, 350, 215, 225] },
  { name: 'Crowned skull over swords', from: 1, box: [50, 615, 285, 290] },
  { name: 'Skull and swords', from: 1, box: [405, 645, 290, 235] },
  { name: 'Skull in thorns', from: 1, box: [785, 620, 260, 285] },
  { name: 'Captain and swords', from: 1, box: [1100, 650, 290, 220] },
  { name: 'Grinning captain', from: 0, lined: true, box: [85, 82, 345, 232], middle: 257.5, drop: [[[413, 195], [432, 195], [432, 230], [413, 230]]],
    bone: [[[225, 236.3], [160, 250.5], [95, 298.5], [130, 305], [190, 297.5], [240, 275.5], [257.5, 260]], [[186.3, 190], [205, 198.8], [210, 230], [177.5, 208]]] },
  { name: 'Bearded captain', from: 0, lined: true, box: [655, 82, 225, 235], drop: [[[650, 190], [686, 190], [686, 225], [650, 225]]] },
  { name: 'Moustache and anchor', from: 0, lined: true, box: [398, 230, 280, 268], middle: 537.6, gaps: [[537.6, 254]], drop: [[[396, 275], [426, 275], [426, 310], [396, 310]], [[652, 435], [680, 435], [680, 500], [652, 500]]],
    bone: [[[405.2, 322.6], [437.1, 317.5], [500.9, 330.3], [496.8, 365.9], [457.7, 361.2], [430.9, 337.1]], [[475.2, 393.7], [490.6, 383.4], [495.8, 402.9], [480.4, 409.1]]] },
  { name: 'Captain and anchor', from: 0, lined: true, box: [97, 312, 255, 382], gaps: [[225, 345]] },
  { name: 'Skull in uniform', from: 0, lined: true, box: [660, 340, 225, 130], middle: 772.5, wipe: [[[649.6, 431.8], [673.8, 446.5], [679, 456], [685.9, 462.9], [689.7, 457], [695.9, 458.4], [715.3, 462.2], [737.8, 464.3], [772.5, 465.1], [807.2, 464.3], [829.7, 462.2], [849, 458.4], [855.3, 457], [859.1, 462.9], [866, 456], [871.2, 446.5], [895, 431.8], [895, 490.5], [649.6, 490.5]]],
    bone: [[[685.9, 433.8], [694.6, 427.1], [717, 424.9], [723.1, 429.2], [717, 439.2], [701.5, 439.9]]] },
  { name: 'Bandana skull', from: 0, lined: true, box: [345, 498, 322, 220], middle: 505, gaps: [[399, 613]], drop: [[[638, 490], [670, 490], [670, 535], [638, 535]], [[588, 645], [670, 645], [670, 720], [588, 720]]] },
  { name: 'Skull, anchor and ribbon', from: 0, lined: true, box: [568, 566, 330, 312], middle: 731.7, gaps: [[731.7, 588], [633, 741], [685, 783]],
    drop: [[[560, 560], [655, 560], [655, 645], [560, 645]], [[560, 655], [640, 655], [640, 700], [560, 700]], [[628, 820], [655, 826], [700, 845], [732, 850], [765, 845], [808, 826], [836, 818], [836, 880], [628, 880]]] },
  { name: 'Weathered captain', from: 0, lined: true, box: [343, 715, 218, 180] },
];
