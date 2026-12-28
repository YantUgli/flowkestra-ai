export interface Point {
  x: number;
  y: number;
}

export interface RectBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function sign(p1: Point, p2: Point, p3: Point): number {
  return (p1.x - p3.x) * (p2.y - p3.y) - (p2.x - p3.x) * (p1.y - p3.y);
}

/**
 * Returns true when the pointer is travelling diagonally inside the safe triangle
 * formed between the exit point and the submenu edge facing that point, preventing
 * accidental submenu dismissal while cutting across neighboring items.
 */
export function isPointInSafeTriangle(
  point: Point,
  origin: Point,
  submenu: RectBox,
): boolean {
  const targetX = origin.x < submenu.left ? submenu.left : submenu.right;
  const cornerA: Point = { x: targetX, y: submenu.top };
  const cornerB: Point = { x: targetX, y: submenu.bottom };

  const d1 = sign(point, origin, cornerA);
  const d2 = sign(point, cornerA, cornerB);
  const d3 = sign(point, cornerB, origin);

  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}
