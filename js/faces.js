// Where each team photo's face is, for the daily crybaby (הבכיין היומי).
// All numbers are percents of photos/<teamId>-full.jpg: x of its width, y of its height.
// - aspect: the photo's width / height.
// - center: the point the close-up is centered on, and width: how much of the photo's width it shows.
// - tears: where each tear starts, just under the eye. Profile photos show one eye; photo 6 is
//   the back of a head, so its tears fall from both sides of it.
// A team without an entry gets its photo or logo whole, with tears at generic eye positions.
export const FACES = {
  1: { aspect: 813 / 900, center: [48.5, 22], width: 30, tears: [[46.0, 21.3], [51.0, 21.2]] },
  4: { aspect: 755 / 900, center: [55, 46], width: 70, tears: [[51.5, 45.8], [68.6, 43.2]] },
  5: { aspect: 900 / 811, center: [47, 28], width: 32, tears: [[46.2, 26.2]] },
  6: { aspect: 672 / 900, center: [61, 43], width: 40, tears: [[55.2, 41.0], [66.8, 41.5]] },
  10: { aspect: 719 / 900, center: [48, 25], width: 30, tears: [[45.0, 24.8], [50.6, 24.4]] },
  11: { aspect: 567 / 900, center: [31, 45], width: 70, tears: [[21.5, 43.2], [41.5, 43.0]] },
  12: { aspect: 803 / 900, center: [63, 17], width: 26, tears: [[66.0, 16.4]] }
};

export const GENERIC_FACE = { aspect: 1, center: [50, 50], width: 100, tears: [[36, 46], [64, 46]] };

// The close-up's square as a layer: the photo's size and offset in percents of the square.
export function faceLayout(face) {
  const scale = 100 / face.width;
  const layerWidth = 100 * scale;
  const layerHeight = layerWidth / face.aspect;
  const clamp = (value, max) => Math.min(0, Math.max(value, 100 - max));
  const left = clamp(50 - face.center[0] / 100 * layerWidth, layerWidth);
  const top = clamp(50 - face.center[1] / 100 * layerHeight, layerHeight);
  return { left, top, width: layerWidth, height: layerHeight };
}
