// Person detector (YOLOX-tiny, Apache-2.0, Megvii). Input: a 416x416 RGBA picture.
const path = require("node:path");
const SIZE = 416;
let session = null;

async function load() {
  const ort = require("onnxruntime-node");
  // The model sits outside the app archive in the installed app so the native runtime can read it.
  const file = path.join(__dirname, "..", "models", "yolox_tiny.onnx").replace("app.asar", "app.asar.unpacked");
  if (!session) session = ort.InferenceSession.create(file);
  return { ort, model: await session };
}

async function detectPlayers(rgba) {
  if (!rgba || rgba.length !== SIZE * SIZE * 4) throw new Error("Bad frame for the player scanner.");
  const { ort, model } = await load();
  const input = new Float32Array(3 * SIZE * SIZE);
  for (let i = 0; i < SIZE * SIZE; i += 1) {
    for (let c = 0; c < 3; c += 1) input[c * SIZE * SIZE + i] = rgba[i * 4 + 2 - c];
  }
  const result = await model.run({ [model.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, SIZE, SIZE]) });
  const out = result[model.outputNames[0]].data;
  const found = [];
  let row = 0;
  for (const stride of [8, 16, 32]) {
    const cells = SIZE / stride;
    for (let gy = 0; gy < cells; gy += 1) {
      for (let gx = 0; gx < cells; gx += 1, row += 85) {
        const score = out[row + 4] * out[row + 5];
        if (score < 0.15) continue;
        const w = Math.exp(out[row + 2]) * stride;
        const h = Math.exp(out[row + 3]) * stride;
        const x = (out[row] + gx) * stride;
        const y = (out[row + 1] + gy) * stride;
        found.push({ score, box: [x - w / 2, y - h / 2, x + w / 2, y + h / 2] });
      }
    }
  }
  const overlap = (a, b) => {
    const area = (r) => (r[2] - r[0]) * (r[3] - r[1]);
    const both = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    return both / (area(a) + area(b) - both);
  };
  const keep = [];
  for (const item of found.sort((a, b) => b.score - a.score)) {
    if (keep.every((other) => overlap(item.box, other.box) < 0.5)) keep.push(item);
  }
  return keep.slice(0, 40);
}

module.exports = { detectPlayers };
