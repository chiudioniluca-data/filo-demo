self.ocrAssets = [
  'tesseract.min.js', 'worker.min.js', 'tesseract-core-lstm.wasm.js',
  'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js',
  'ita.traineddata', 'eng.traineddata', 'fra.traineddata'
].map(name => 'vendor/' + name)
