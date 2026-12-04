export function overlaps(left, right) {
  return left.start <= right.end && right.start <= left.end;
}
