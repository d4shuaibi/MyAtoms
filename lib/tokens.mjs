export function contrast(a, b) {
  const lum = (hex) =>
    hex
      .slice(1)
      .match(/../g)
      .reduce((n, p, i) => {
        const c = parseInt(p, 16) / 255;
        return (
          n +
          [0.2126, 0.7152, 0.0722][i] *
            (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
        );
      }, 0);
  const x = lum(a),
    y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
export function recolor(palette, primary) {
  if (!/^#[0-9a-f]{6}$/i.test(primary)) return palette;
  const onPrimary = contrast(primary, "#ffffff") >= 4.5 ? "#FFFFFF" : "#000000";
  return {
    ...palette,
    primary,
    onPrimary,
    ring: contrast(primary, palette.bg) >= 3 ? primary : palette.text,
  };
}
