// Modified: 2026-12-04
import {lstatSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const galleryPath = path.join(root, 'dev', 'schematicGallery.html');
const testsPath = path.join(root, 'engineeringTest');
const gallery = readFileSync(galleryPath, 'utf8');
const start = '    <!-- engineering-test-links:start -->\n';
const end = '    <!-- engineering-test-links:end -->';
const first = gallery.indexOf(start);
const last = gallery.indexOf(end, first + start.length);

if (first === -1 || last === -1) {
    throw new Error('Schematic gallery is missing its engineering test markers.');
}

const before = gallery.slice(0, first);
const after = gallery.slice(last + end.length);
const links = /<a\b[^>]*\shref=["']\.\.\/engineeringTest\/([^"'?#]+)[^"']*["']/gi;
const listed = new Set(Array.from((before + after).matchAll(links), ([, url]) => decodeURIComponent(url)));
const pages = readdirSync(testsPath, {recursive: true})
    .filter(file => /\.html?$/i.test(file))
    .filter(file => {
        const name = path.join(testsPath, file);
        return lstatSync(name).isFile() && /\bnP\.schematic\s*\(/.test(readFileSync(name, 'utf8'));
    })
    .map(file => file.split(path.sep).join('/'))
    .filter(file => !listed.has(file))
    .sort();

const entries = pages.map(file => {
    const url = file.split('/').map(encodeURIComponent).join('/');
    const label = file.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    return `        <li><a href="../engineeringTest/${url}">${label}</a></li>`;
});
const section = entries.length ? [
    '    <section id="additional-engineering-tests">',
    '      <h2>Additional engineering tests</h2>',
    '      <ul>',
    ...entries,
    '      </ul>',
    '    </section>',
    ''
].join('\n') : '';

const updated = before + start + section + end + after;
if (updated !== gallery) writeFileSync(galleryPath, updated);
console.log(`Additional engineering test pages in the gallery: ${pages.length}`);
