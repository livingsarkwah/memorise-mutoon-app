/**
 * Makes public/memorise-sample.zip, the example behind Settings → "Download a
 * sample zip". Run it after changing the sample:  npm run sample
 *
 * The audio is a plain tone per segment, not a recitation: it only shows how
 * the timings line up with the recording.
 */
import { writeFileSync } from 'node:fs';
import { strToU8, zipSync } from 'fflate';

const seg = (ar, en) => ({ ar, en });
const sections = [
  { title: 'Introduction', titleAr: 'المقدمة', verses: [
    { segments: [seg('يَقُولُ رَاجِي رَحْمَةِ الْغَفُورِ', 'Says the one hoping for the mercy of the Forgiving,'), seg('دَوْمًا سُلَيْمَانُ هُوَ الْجَمْزُورِي', 'always, Sulaymaan — he is al-Jamzoori.')] },
    { segments: [seg('الْحَمْدُ لِلَّهِ مُصَلِّيًا عَلَى', 'All praise is for Allah, as I send blessings upon'), seg('مُحَمَّدٍ وَآلِهِ وَمَنْ تَلَا', 'Muhammad, his family, and those who follow him.')] },
  ] },
  { title: 'Rules of the noon sakinah and tanween', titleAr: 'أحكام النون الساكنة والتنوين', heading: { id: 'h2', text: 'أَحْكَامُ النُّونِ السَّاكِنَةِ وَالتَّنْوِينِ' }, verses: [
    { segments: [seg('لِلنُّونِ إِنْ تَسْكُنْ وَلِلتَّنْوِينِ', 'For the noon when unvowelled, and for the tanween,'), seg('أَرْبَعُ أَحْكَامٍ فَخُذْ تَبْيِينِي', 'there are four rules — take my explanation.')] },
  ] },
];
const timings = [[0, 2], [2, 4], [4, 6.5], [6.5, 8.5], [8.5, 10.5], [10.5, 12.5], [12.5, 14]];

const content = {
  id: 'sample-text',
  title: 'Sample text',
  titleAr: 'نص تجريبي',
  short: 'نص',
  tone: 'amber',
  sections,
  reciters: [{ id: 'sample-reciter', name: 'Sample reciter', description: 'Tones, not a recitation', audio: 'recitation.wav', timings }],
};
// Keep each segment and each [start, end] on one line, so it is easy to edit.
const json = JSON.stringify(content, null, 2)
  .replace(/\{\s+"ar": (".*"),\s+"en": (".*")\s+\}/g, '{ "ar": $1, "en": $2 }')
  .replace(/\[\s+([\d.]+),\s+([\d.]+)\s+\]/g, '[$1, $2]');

/** One soft tone per segment, 8 kHz 16-bit mono. */
function tones() {
  const rate = 8000;
  const n = rate * timings.at(-1)[1];
  const wav = Buffer.alloc(44 + n * 2);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
  wav.write('data', 36); wav.writeUInt32LE(n * 2, 40);
  timings.forEach(([start, end], i) => {
    const pitch = [262, 294, 330, 349, 392, 440, 494][i];
    const length = end - start - 0.3; // a short silence between segments
    for (let k = 0; k < length * rate; k++) {
      const t = k / rate;
      const fade = Math.min(1, t / 0.05, (length - t) / 0.3);
      wav.writeInt16LE(Math.round(6000 * fade * Math.sin(2 * Math.PI * pitch * t)), 44 + (Math.round(start * rate) + k) * 2);
    }
  });
  return new Uint8Array(wav);
}

const guide = `HOW TO MAKE YOUR OWN TEXT FOR MEMORISE

This zip works as it is: in the app, open Settings, tap "Import a zip" and
choose it. To add your own text, change the files and zip them again.

WHAT IS IN THE ZIP
  content.json     the wording, the translation and the timings
  recitation.wav   the recording. Here it is only tones, one per segment.
                   Yours can be an .mp3 or .m4a file.
  READ ME.txt      this guide. You can leave it out.

CHANGING content.json (open it in any text editor)
  id         A short name for your text: small letters, numbers and dashes.
             Importing a text with the same id replaces the old one.
  title      The name shown in the app. titleAr is the Arabic name, and short
             is the Arabic word on the tile.
  tone       The colour of the tile: teal or amber.
  sections   The chapters. Each has verses, and each verse has segments: the
             short pieces you hear and repeat one at a time.
             ar is the Arabic, en is the translation (you can leave en out).
             A section can have a heading that is read before its verses. Leave
             heading out if the reciter doesn't say one.
  reciters   One for each recording.
             audio must be exactly the name of the sound file in the zip.
             timings has one [start, end] for every segment, in seconds, in
             the same order as the segments. A heading counts as a segment.
             This sample has 6 segments and 1 heading, so it has 7 timings.

ZIPPING IT
  Select content.json and the recording, then:
  Windows: right-click, Send to, Compressed (zipped) folder
  Mac:     right-click, Compress
  Phone:   select them in your files app, then choose Compress or Zip

IF IT DOESN'T IMPORT
  - The file must be called content.json, not content.json.txt.
  - The audio name in content.json must match the file, capital letters too.
  - Keep every quote mark, comma and bracket. A missing one stops the import.
  - If the wrong words play, check the timings.
`;

const zip = zipSync({
  'content.json': strToU8(json),
  'recitation.wav': tones(),
  'READ ME.txt': strToU8('\uFEFF' + guide.replace(/\n/g, '\r\n')), // for Windows Notepad
}, { level: 9, mtime: new Date('2026-01-01T00:00:00') });
writeFileSync('public/memorise-sample.zip', zip);
console.log(`public/memorise-sample.zip  ${Math.round(zip.length / 1024)} KB`);
