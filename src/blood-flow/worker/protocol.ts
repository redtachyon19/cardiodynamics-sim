export interface FlowFrame {
  time: number;
  axial: Float32Array;
  radial: Float32Array;
  stream: Float32Array;
  force: Float32Array;
  pressure: Float32Array;
}
