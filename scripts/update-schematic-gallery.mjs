// Modified: 2026-12-14
import {readdirSync, readFileSync, writeFileSync} from 'node:fs';

const root = new URL('../examples/', import.meta.url);
const index = new URL('index.html', root);
const gallery = readFileSync(index, 'utf8');

function escapeHtml(value) {
    return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function replaceList(html, key, content) {
    const start = '    <!-- ' + key + ':start -->\n';
    const end = '    <!-- ' + key + ':end -->';
    const first = html.indexOf(start);
    const last = html.indexOf(end, first + start.length);
    if (first < 0 || last < 0) throw new Error('Missing gallery markers for ' + key);
    return html.slice(0, first + start.length) + content + html.slice(last);
}

const pages = readdirSync(root, {withFileTypes: true})
    .filter(entry => entry.isFile() && /\.html?$/i.test(entry.name) && entry.name !== 'index.html')
    .map(entry => entry.name)
    .sort((a, b) => a.localeCompare(b, 'en', {numeric: true}));
const manual = replaceList(replaceList(gallery, 'examples', ''), 'additional-schematics', '');
const listed = new Set([...manual.matchAll(/href="([^"#]+\.html?)(?:#[^"]*)?"/gi)].map(match => match[1]));
const entries = [], extra = [];
for (const file of pages) {
    const url = encodeURIComponent(file);
    const html = readFileSync(new URL(url, root), 'utf8');
    const title = html.match(/<title>([^<]+)<\/title>/i)?.[1].trim() || file;
    const request = html.match(/<!--\s*Request:\s*([\s\S]*?)-->/)?.[1] || '';
    const terms = new Set([...html.matchAll(/\bnP\.(\w+)|['"](s\d\d\w*|NF\w*|IP\w*)['"]/gi)].map(m => m[1] || m[2]));
    const search = escapeHtml([...terms, request].join(' ').replace(/\s+/g, ' '));
    entries.push(`      <li data-search="${search}"><a href="${url}">${escapeHtml(title)}</a> <small>${escapeHtml(file)}</small></li>`);
    if (!listed.has(url) && /\bnP\.schematic\s*\(/.test(html)) {
        extra.push(`        <li><a href="${url}">${escapeHtml(file)}</a></li>`);
    }
}
const section = extra.length ? [
    '    <section id="additional-engineering-tests">',
    '      <h2>Additional schematics</h2>',
    '      <ul>', ...extra, '      </ul>', '    </section>', ''
].join('\n') : '';
const updated = replaceList(replaceList(gallery, 'examples', entries.join('\n') + '\n'), 'additional-schematics', section);
if (updated !== gallery) writeFileSync(index, updated);
console.log(`Indexed ${pages.length} examples and ${extra.length} additional schematics.`);
