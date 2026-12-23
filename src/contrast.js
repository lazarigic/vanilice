/** How well one colour reads on another, 1 to 21, as WCAG 2 counts it. Takes #rgb and #rrggbb. */
export function contrast(a, b) {
  const [light, dark] = [a, b].map(color => {
    const digits = color.slice(1).replace(/^(.)(.)(.)$/, '$1$1$2$2$3$3');
    const [red, green, blue] = [0, 2, 4].map(at => {
      const part = parseInt(digits.slice(at, at + 2), 16) / 255;
      return part <= .04045 ? part / 12.92 : ((part + .055) / 1.055) ** 2.4;
    });
    return .2126 * red + .7152 * green + .0722 * blue;
  }).sort((x, y) => y - x);
  return (light + .05) / (dark + .05);
}
