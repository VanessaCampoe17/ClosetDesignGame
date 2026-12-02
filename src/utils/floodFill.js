export function floodFill(imageData, startX, startY, hexColor) {
  const { width, height, data } = imageData;

  const x = Math.floor(startX);
  const y = Math.floor(startY);

  if (x < 0 || y < 0 || x >= width || y >= height) {
    return null;
  }

  const startIndex = (y * width + x) * 4;

  const target = [
    data[startIndex],
    data[startIndex + 1],
    data[startIndex + 2],
    data[startIndex + 3],
  ];

  // Do not fill transparent areas or dark outlines.
  if (
    target[3] < 128 ||
    Math.max(target[0], target[1], target[2]) < 65
  ) {
    return null;
  }

  const hex = hexColor.replace("#", "");

  const replacement = [
    parseInt(hex.substring(0, 2), 16),
    parseInt(hex.substring(2, 4), 16),
    parseInt(hex.substring(4, 6), 16),
  ];

  const tolerance = 45;

  const visited = new Uint8Array(width * height);
  const output = new ImageData(width, height);
  const stack = [y * width + x];

  function matches(pixel) {
    const i = pixel * 4;

    return (
      data[i + 3] >= 128 &&
      Math.abs(data[i] - target[0]) <= tolerance &&
      Math.abs(data[i + 1] - target[1]) <= tolerance &&
      Math.abs(data[i + 2] - target[2]) <= tolerance
    );
  }

  while (stack.length > 0) {
    const pixel = stack.pop();

    if (visited[pixel]) continue;
    visited[pixel] = 1;

    if (!matches(pixel)) continue;

    const i = pixel * 4;

    output.data[i] = replacement[0];
    output.data[i + 1] = replacement[1];
    output.data[i + 2] = replacement[2];
    output.data[i + 3] = 255;

    const px = pixel % width;
    const py = Math.floor(pixel / width);

    if (px > 0) stack.push(pixel - 1);
    if (px < width - 1) stack.push(pixel + 1);
    if (py > 0) stack.push(pixel - width);
    if (py < height - 1) stack.push(pixel + width);
  }

  return output;
}