const base = new URL('.', location.href);
window.KESHBEKER_NATIVE = {
  ocr: {
    script: new URL('vendor/tesseract/tesseract.min.js', base).href,
    workerPath: new URL('vendor/tesseract/worker.min.js', base).href,
    corePath: new URL('vendor/tesseract/core/', base).href.replace(/\/$/, ''),
  },
};
document.documentElement.dataset.native = '';
