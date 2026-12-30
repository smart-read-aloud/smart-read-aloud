// Makes the small download out of the normal one: the same extension without Heart and Michael, whose files
// are most of its size. Without their names in the list nothing asks for these files.
//
//   node .github/small.mjs [folder of the extension] [folder for the small one]

import fs from 'node:fs';
import path from 'node:path';

const from = path.resolve(process.argv[2] || 'extension');
const to = path.resolve(process.argv[3] || 'small');
const apart = ['kokoro.js', 'sounds.js', 'ways.js', 'cut.js', 'guess.js', 'lib/kokoro'].map(f => path.join(from, f));

for (const f of apart) if (!fs.existsSync(f)) throw new Error('not there: ' + f);
fs.rmSync(to, {recursive: true, force: true});
fs.cpSync(from, to, {recursive: true, filter: f => !apart.includes(f)});

const choices = path.join(to, 'choices.js');
const text = fs.readFileSync(choices, 'utf8');
const names = /signs = \{\s*Heart: 'af_heart',\s*Michael: 'am_michael'\s*\}/;
if (!names.test(text)) throw new Error('choices.js: the names of the two voices were not found');
fs.writeFileSync(choices, text.replace(names, 'signs = {}'));
