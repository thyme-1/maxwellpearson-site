// Start here for mood. Every section in index.html names one of these with data-look="...".
// x, y   where the camera points (0, 0 is the statue's face)
// h      how much of the world fits on screen top to bottom. Smaller is closer.
// gold   how far the gold has spread over the statue, 0 to 1
// halo   how much of the halo has grown, 0 to 1
// night  0 is the white hall, 1 is the golden tree in the dark
// eyes   light behind the eyelids
// mist   cloud along the bottom. Above 1 it climbs far enough to put words on.
export const LOOKS = {
  hero: { x: 0, y: 0.12, h: 2.95, gold: 0.11, halo: 0.5, night: 0, eyes: 0, mist: 0.42 },
  face: { x: -0.7, y: -0.1, h: 1.8, gold: 0.3, halo: 0.36, night: 0, eyes: 0, mist: 0.35 },
  work: { x: 0, y: 4.3, h: 3.0, gold: 0.4, halo: 0.36, night: 0, eyes: 0, mist: 0.9 },
  chest: { x: 0.98, y: -0.5, h: 2.15, gold: 0.62, halo: 0.36, night: 0, eyes: 0, mist: 0.3 },
  turn: { x: 0, y: -0.1, h: 1.5, gold: 0.86, halo: 1, night: 0.12, eyes: 0.25, mist: 0.35 },
  ascend: { x: 0, y: -0.3, h: 3.7, gold: 1.12, halo: 1.1, night: 1, eyes: 1, mist: 1.2 },
};

// Changes for tall, narrow screens
export const PHONE = {
  hero: { y: -0.36, h: 2.6, mist: 1.55 },
  face: { x: 0, y: -0.42, h: 1.9, mist: 1.5 },
  chest: { x: 0, y: -0.2, h: 2.3 },
  turn: { h: 1.9 },
  ascend: { y: -0.45, h: 3.3, mist: 1.6 },
};
