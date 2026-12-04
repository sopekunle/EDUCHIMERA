'use strict'
// This file is intentionally CommonJS and listed in serverComponentsExternalPackages
// so Next.js/webpack never bundles it. That keeps require.resolve working correctly
// on the Netlify Lambda where the pdfjs worker .mjs must be found at runtime.
const path = require('node:path')
const { pathToFileURL } = require('node:url')

function setupPDFWorker(PDFParse) {
  const workerPath = require.resolve('pdfjs-dist/legacy/build/pdf.worker.mjs')
  PDFParse.setWorker(pathToFileURL(workerPath).href)
}

module.exports = { setupPDFWorker }
