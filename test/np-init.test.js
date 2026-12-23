// Modified: 2026-12-23
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../scripts/np-init.js', import.meta.url));

function workspace(t) {
    const cwd = mkdtempSync(join(tmpdir(), 'np init '));
    t.after(() => rmSync(cwd, {recursive: true, force: true}));
    return {
        cwd,
        target: join(cwd, 'AGENTS.md'),
        run(...args) {
            const result = spawnSync(process.execPath, [cli, ...args], {cwd, encoding: 'utf8'});
            if (result.error) throw result.error;
            return result;
        }
    };
}

for (const environment of ['html', 'nodejs', 'websites']) {
    test('np-init installs only the ' + environment + ' guide and is repeatable', t => {
        const {cwd, target, run} = workspace(t);
        const guide = new URL('../nP-agents/' + environment + '/AGENTS.md', import.meta.url);
        assert.equal(run(environment).status, 0);
        assert.equal(run(environment).status, 0);
        assert.equal(run(environment === 'html' ? 'nodejs' : 'html').status, 1);
        assert.deepEqual(readdirSync(cwd), ['AGENTS.md']);
        assert.deepEqual(readFileSync(target), readFileSync(guide));
    });
}

test('np-init rejects invalid arguments without writing files', t => {
    const {cwd, run} = workspace(t);
    assert.equal(run('--help').status, 0);
    for (const args of [[], ['obsidian'], ['../html'], ['html', '--force']]) {
        const result = run(...args);
        assert.equal(result.status, 1);
        assert.match(result.stderr, /Usage/);
    }
    assert.deepEqual(readdirSync(cwd), []);
});

test('np-init preserves local instructions', t => {
    const {target, run} = workspace(t);
    writeFileSync(target, 'Local project');
    assert.equal(run('html').status, 1);
    assert.equal(readFileSync(target, 'utf8'), 'Local project');
});

test('np-init leaves dangling links untouched', {skip: process.platform === 'win32'}, t => {
    const {cwd, target, run} = workspace(t);
    symlinkSync('missing.md', target);
    assert.equal(run('html').status, 1);
    assert.deepEqual(readdirSync(cwd), ['AGENTS.md']);
});
