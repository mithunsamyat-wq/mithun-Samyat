import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractNextSpeakableSentence,
  normalizeTextForSpeech,
} from './speechTextNormalizer.ts';

test('strips emojis completely without pronouncing emoji names while keeping displayText intact', () => {
  const res1 = normalizeTextForSpeech("That's incredible! 🔥🔥");
  assert.equal(res1.displayText, "That's incredible! 🔥🔥");
  assert.equal(res1.spokenText, "That's incredible!");
  assert.ok(res1.strippedEmojisCount >= 2);
  assert.ok(!/fire|🔥/i.test(res1.spokenText));

  const res2 = normalizeTextForSpeech('OMNARIS is AMAZING 🚀');
  assert.equal(res2.spokenText, 'Omnaris is amazing!');
  assert.ok(!/rocket|🚀/i.test(res2.spokenText));

  const res3 = normalizeTextForSpeech('Hello 😊 How are you?');
  assert.equal(res3.spokenText, 'Hello! How are you?');
  assert.ok(!/smile|blush|😊/i.test(res3.spokenText));

  const res4 = normalizeTextForSpeech("That's absolutely amazing! 🔥🚀");
  assert.equal(res4.spokenText, "That's absolutely amazing!");
  assert.ok(res4.strippedEmojisCount >= 2);
});

test('normalizes OMNARIS pronunciation while keeping acronyms intact', () => {
  const res = normalizeTextForSpeech('Hello, welcome to OMNARIS. API and AI work seamlessly.');
  assert.ok(res.spokenText.includes('Omnaris'));
  assert.ok(!res.spokenText.includes('OMNARIS'));
  assert.ok(res.spokenText.includes('API'));
  assert.ok(res.spokenText.includes('AI'));
});

test('strips markdown, fenced code blocks, raw JSON payloads, URLs, and internal metadata', () => {
  const raw = [
    '## Quick Summary',
    'Check **this link**: [OlymGate](https://olymgate.example/docs) and https://example.com/raw.',
    '```ts\nconst x = 42;\nconsole.log(x);\n```',
    '{"tool":"search","status":"ok","count":3}',
    'Here is what matters: it works fast.',
  ].join('\n');

  const res = normalizeTextForSpeech(raw);
  assert.equal(res.strippedFormatting, true);
  assert.equal(res.strippedCodeOrJson, true);
  assert.ok(!res.spokenText.includes('##'));
  assert.ok(!res.spokenText.includes('**'));
  assert.ok(!res.spokenText.includes('https://'));
  assert.ok(!res.spokenText.includes('const x = 42'));
  assert.ok(!res.spokenText.includes('"tool"'));
  assert.ok(res.spokenText.includes('OlymGate'));
  assert.ok(res.spokenText.includes('Here is what matters: it works fast.'));
});

test('expands common abbreviations, units, currency, and math cleanly for natural speech', () => {
  const res = normalizeTextForSpeech('Dr. Rao drove 80 km/h and saved ₹500 (25% off) — e.g. 2 + 2 = 4.');
  assert.ok(res.spokenText.includes('Doctor Rao'));
  assert.ok(res.spokenText.includes('kilometers per hour'));
  assert.ok(res.spokenText.includes('500 rupees'));
  assert.ok(res.spokenText.includes('25 percent'));
  assert.ok(res.spokenText.includes('for example'));
  assert.ok(res.spokenText.includes('plus'));
  assert.ok(res.spokenText.includes('equals'));
});

test('preserves Kannada-English, Hindi, and Telugu multilingual code-switching verbatim without translating', () => {
  const kannadaMix = 'ನಮಸ್ಕಾರ! Today weather tumbha nice ide, right?';
  const resKn = normalizeTextForSpeech(kannadaMix);
  assert.ok(resKn.spokenText.includes('ನಮಸ್ಕಾರ'));
  assert.ok(resKn.spokenText.includes('Today weather tumbha nice ide, right?'));
  assert.equal(resKn.bcp47, 'kn-IN');

  const teluguMix = 'అరే, this is super interesting కదా!';
  const resTe = normalizeTextForSpeech(teluguMix);
  assert.ok(resTe.spokenText.includes('అరే'));
  assert.ok(resTe.spokenText.includes('కదా!'));
  assert.equal(resTe.bcp47, 'te-IN');
});

test('extractNextSpeakableSentence splits cleanly on sentence boundaries without breaking abbreviations or decimals', () => {
  const step1 = extractNextSpeakableSentence('Dr. Sharma scored 9.8 points today. That was awesome! Next part', 20);
  assert.ok(step1 !== null);
  assert.equal(step1.sentence, 'Dr. Sharma scored 9.8 points today.');
  assert.equal(step1.remainder, 'That was awesome! Next part');

  const step2 = extractNextSpeakableSentence(step1.remainder, 10);
  assert.ok(step2 !== null);
  assert.equal(step2.sentence, 'That was awesome!');
  assert.equal(step2.remainder, 'Next part');

  const step3 = extractNextSpeakableSentence(step2.remainder, 10);
  assert.equal(step3, null);
});
