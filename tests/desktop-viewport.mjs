// The floor applies to CSS pixels on both axes, including touch emulation.
// The game still expresses positions in a 1280 × 720 canvas coordinate space.
export function viewport(width, height) {
  if (!(Number.isInteger(width) && width >= 1600 && Number.isInteger(height) && height >= 900)) {
    throw new RangeError('Minimum viewport is 1600 × 900 CSS pixels');
  }
  return Object.freeze({width, height});
}

export const BASE_VIEWPORT = viewport(1600, 900);
export const HD_VIEWPORT = viewport(1920, 1080);
export const QHD_VIEWPORT = viewport(2560, 1440);
export const PC_VIEWPORTS = Object.freeze([BASE_VIEWPORT, HD_VIEWPORT, QHD_VIEWPORT]);

// Sample pages place a review toolbar outside the play area.
export async function checkGameCanvas(page) {
  const box = await page.locator('#game-canvas').boundingBox();
  if (!box || box.width < BASE_VIEWPORT.width || box.height < BASE_VIEWPORT.height) {
    throw new RangeError('Game canvas below the 1600 × 900 floor: ' + JSON.stringify(box));
  }
}

export async function canvasMouse(page) {
  const box = await page.locator('#game-canvas').boundingBox();
  const point = (x, y) => [box.x + x * box.width / 1280, box.y + y * box.height / 720];
  return {
    move: (x, y, options) => page.mouse.move(...point(x, y), options),
    click: (x, y, options) => page.mouse.click(...point(x, y), options)
  };
}
