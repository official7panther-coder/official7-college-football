// body-shape mask for one player crop (U2-Net small): 320x320 RGBA in, one alpha byte per pixel out
const path = require("path");
let session = null;
async function cutout(rgba){
  const ort = require("onnxruntime-node"), N = 320 * 320;
  if (!session) session = ort.InferenceSession.create(path.join(__dirname, "..", "models", "u2netp.onnx").replace("app.asar", "app.asar.unpacked"));
  const model = await session, input = new Float32Array(N * 3), mean = [.485,.456,.406], std = [.229,.224,.225];
  for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) input[c * N + i] = (rgba[i * 4 + c] / 255 - mean[c]) / std[c];
  const out = (await model.run({ [model.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, 320, 320]) }))[model.outputNames[0]].data;
  return Uint8Array.from({ length: N }, (_, i) => out[i] > .5 ? 255 : 0);
}
module.exports = { cutout };
