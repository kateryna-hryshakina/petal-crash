function coordinate(value, size) {
  if (!value) return 0;
  return parseFloat(value) * (value.endsWith('%') ? size / 100 : 1);
}

export function readTransform(style, size) {
  const [ox, oy] = style.transformOrigin.split(' ').map(parseFloat);
  const [x, y] = style.translate === 'none' ? [] : style.translate.split(' ');
  return new DOMMatrix().translateSelf(ox + coordinate(x, size.width), oy + coordinate(y, size.height))
    .multiplySelf(new DOMMatrixReadOnly(style.transform === 'none' ? undefined : style.transform))
    .translateSelf(-ox, -oy);
}
