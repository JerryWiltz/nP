#!/usr/bin/env node
// Modified: 2026-12-23
import { lstatSync, readFileSync, writeFileSync } from 'node:fs';

const environments = ['html', 'nodejs', 'websites'];
const usage = 'Usage: npx np-init ' + environments.join('|');
const target = 'AGENTS.md';

function initialize(environment) {
    const guide = new URL('../nP-agents/' + environment + '/AGENTS.md', import.meta.url);
    const instructions = readFileSync(guide);
    try {
        writeFileSync(target, instructions, { flag: 'wx' });
    } catch (error) {
        if (error.code !== 'EEXIST') throw error;
        if (lstatSync(target).isFile() && readFileSync(target).equals(instructions)) {
            console.log('AGENTS.md already contains the nP ' + environment + ' guide.');
            return;
        }
        throw new Error('AGENTS.md already exists. Nothing changed. Use another folder or back up and move the existing file first.', {cause: error});
    }
    console.log('Created AGENTS.md for nP ' + environment + '. Start your coding assistant in this folder.');
}

const args = process.argv.slice(2);
if (args.length === 1 && ['-h', '--help'].includes(args[0])) {
    console.log(usage);
} else if (args.length !== 1 || !environments.includes(args[0])) {
    console.error(usage);
    process.exitCode = 1;
} else {
    try {
        initialize(args[0]);
    } catch (error) {
        console.error('np-init: ' + error.message);
        process.exitCode = 1;
    }
}
