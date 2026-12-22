// Modified: 2026-12-21
// Bounds are [left, top, right, bottom]. Exactly the requested gap is clear.
export function boundsOverlap(a, b, gap = 0) {
    return a[0] < b[2] + gap && a[2] > b[0] - gap && a[1] < b[3] + gap && a[3] > b[1] - gap;
}

export function boxesClear(boxes, occupied, gap = 8) {
    return boxes.every((box, index) =>
        !occupied.some(other => boundsOverlap(box, other, gap)) &&
        !boxes.slice(index + 1).some(other => boundsOverlap(box, other, gap)));
}
