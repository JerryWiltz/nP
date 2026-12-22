#!/usr/bin/env node
// Modified: 2026-12-19
'use strict';

const fs = require('fs');
const path = require('path');
const {listCanonicalSymbols, resolveSchematicPaths} = require('./symbol-library');
const {checkGallery} = require('./generate-symbol-gallery');
const {checkRuntimeSymbols} = require('./generate-runtime-symbols');

const {symbolRoot, repositoryRoot} = resolveSchematicPaths(__dirname);

function publicNames(relativePath) {
  const source = fs.readFileSync(path.join(repositoryRoot, relativePath), 'utf8');
  return [...source.matchAll(/export\s*\{([^}]+)\}/g)]
    .flatMap(match => match[1].split(',').map(name => name.trim()))
    .filter(Boolean);
}

function checkGroundMarks(symbols, constructors) {
  const geometry = new Map(symbols.map(symbol => [symbol.filename, symbol.geometry]));
  for (const [name, filename] of Object.entries(constructors)) {
    if (name !== 'Ground' && !/^pa[A-Z]/.test(name)) continue;
    const paths = geometry.get(filename);
    const matches = [...paths.matchAll(/M(\d+) (\d+) V/g)];
    const found = matches.some(([, left, top]) => {
      const x = Number(left), y = Number(top) + 20;
      const bars = [10, 6, 2].map((half, i) => 'M' + (x - half) + ' ' + (y + i * 8) + ' H' + (x + half));
      return paths.includes('M' + x + ' ' + top + ' V' + y + ' ' + bars.join(' '));
    });
    if (!found) throw new Error(filename + ' must use the standard ground lead and three bars');
  }
}

try {
  const symbols = listCanonicalSymbols(symbolRoot);
  const symbolNames = new Set(symbols.map(symbol => symbol.filename));
  const catalog = JSON.parse(fs.readFileSync(
    path.join(repositoryRoot, 'schematics/symbol-catalog.json'), 'utf8'));
  checkGroundMarks(symbols, catalog.constructors);
  const documentedHelpers = new Set([
    'chebyLPgk', 'chebyLPLCs', 'chebyLPNsec'
  ]);
  const expected = new Set([
    ...publicNames('src/np-nport/src/index.js').filter(name => !documentedHelpers.has(name)),
    ...publicNames('src/np-digital/index.js'),
    'FFT', 'invFFT'
  ]);
  const actual = new Set(Object.keys(catalog.constructors || {}));
  for (const name of expected) {
    if (!actual.has(name)) throw new Error(`public constructor has no symbol: ${name}`);
  }
  for (const name of actual) {
    if (!expected.has(name)) throw new Error(`catalog entry is not a public constructor: ${name}`);
    if (!symbolNames.has(catalog.constructors[name])) {
      throw new Error(`catalog symbol is missing: ${name} -> ${catalog.constructors[name]}`);
    }
  }
  for (const [name, variants] of Object.entries(catalog.symbolVariants || {})) {
    if (!actual.has(name)) throw new Error(`symbol variant has no catalog entry: ${name}`);
    for (const variant of Object.values(variants)) {
      if (!symbolNames.has(variant)) throw new Error(`symbol variant is missing: ${variant}`);
    }
  }
  const mapped = new Set([
    ...Object.values(catalog.constructors),
    ...Object.values(catalog.sourceSymbols || {}),
    ...Object.values(catalog.deviceSymbols || {}),
    ...Object.values(catalog.symbolVariants || {}).flatMap(variants => Object.values(variants))
  ]);
  const drawingNames = new Set();
  const drawingEntries = Object.entries(catalog.sourceSymbols || {}).concat(Object.entries(catalog.deviceSymbols || {}));
  for (const [name, filename] of drawingEntries) {
    if (!/^[A-Za-z][A-Za-z0-9]*$/.test(name) || actual.has(name) || drawingNames.has(name)) {
      throw new Error(`drawing symbol needs a distinct symbol-only name: ${name}`);
    }
    if (!symbolNames.has(filename)) throw new Error(`drawing symbol is missing: ${name} -> ${filename}`);
    drawingNames.add(name);
  }
  const signalSymbols = catalog.signalSymbols || [];
  if (new Set(signalSymbols).size !== signalSymbols.length) {
    throw new Error('signalSymbols contains duplicate filenames');
  }
  for (const filename of signalSymbols) {
    if (!symbolNames.has(filename) || !mapped.has(filename)) {
      throw new Error(`signal symbol is missing or unmapped: ${filename}`);
    }
  }
  for (const filename of symbolNames) {
    if (!mapped.has(filename)) throw new Error(`canonical symbol has no catalog mapping: ${filename}`);
  }
  const gallerySources = checkGallery();
  const runtimeSymbolCount = checkRuntimeSymbols();
  const galleryNames = new Set(gallerySources);
  for (const filename of symbolNames) {
    if (!galleryNames.has(filename)) throw new Error(`canonical symbol is absent from gallery: ${filename}`);
  }
  for (const filename of galleryNames) {
    if (!symbolNames.has(filename)) throw new Error(`gallery has no canonical symbol: ${filename}`);
  }
  if (process.argv.includes('--json')) {
    process.stdout.write(`${JSON.stringify(symbols.map(symbol => ({
      filename: symbol.filename,
      sha256: symbol.sourceHash,
      geometrySha256: symbol.geometryHash,
      ports: symbol.ports
    })), null, 2)}\n`);
  } else {
    process.stdout.write(`Validated ${symbols.length} canonical symbol(s), ${actual.size} public mappings, the gallery, and ${runtimeSymbolCount} bundled runtime symbols.\n`);
  }
} catch (error) {
  process.stderr.write(`validate-symbol-library: ${error.message}\n`);
  process.exit(1);
}
