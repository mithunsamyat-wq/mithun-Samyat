import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cosineSimilarity,
  extractGroundingCitations,
  extractUrlsFromPrompt,
  inferDocumentMimeType,
  isSupportedBinaryDocument,
  normalizeDecisionScore,
  rankByEmbeddingSimilarity,
} from './superIntelligenceRules';

test('inferDocumentMimeType handles PDF, DOCX, XLSX, PPTX, image, and audio files', () => {
  assert.equal(inferDocumentMimeType('syllabus.pdf'), 'application/pdf');
  assert.equal(
    inferDocumentMimeType('thesis.docx'),
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
  assert.equal(
    inferDocumentMimeType('budget.xlsx'),
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  assert.equal(
    inferDocumentMimeType('pitch.pptx'),
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  );
  assert.equal(inferDocumentMimeType('lecture.mp3', 'audio/mpeg; codecs=mp3'), 'audio/mpeg');
  assert.equal(isSupportedBinaryDocument('notes.txt', 'text/plain'), false);
  assert.equal(isSupportedBinaryDocument('report.pdf'), true);
});

test('extractUrlsFromPrompt deduplicates URLs and strips trailing punctuation', () => {
  const urls = extractUrlsFromPrompt(
    'Compare https://example.com/paper.pdf, and https://arxiv.org/abs/1706.03762! Also https://example.com/paper.pdf.'
  );
  assert.deepEqual(urls, [
    'https://example.com/paper.pdf',
    'https://arxiv.org/abs/1706.03762',
  ]);
});

test('extractGroundingCitations extracts deduplicated web and Google Maps links', () => {
  const chunks = [
    { web: { uri: 'https://google.com/research', title: 'Google Research' } },
    { web: { uri: 'https://google.com/research', title: 'Duplicate' } },
    {
      maps: {
        uri: 'https://maps.google.com/?cid=12345',
        title: 'Central Science Library',
        placeAnswerSources: {
          reviewSnippets: [{ content: 'Quiet study spaces and fast Wi-Fi.' }],
        },
      },
    },
    { web: { uri: 'javascript:alert(1)', title: 'Blocked XSS' } },
  ];

  const citations = extractGroundingCitations(chunks);
  assert.equal(citations.length, 2);
  assert.equal(citations[0].type, 'web');
  assert.equal(citations[0].title, 'Google Research');
  assert.equal(citations[1].type, 'maps');
  assert.equal(citations[1].title, 'Central Science Library');
  assert.equal(citations[1].snippet, 'Quiet study spaces and fast Wi-Fi.');
});

test('cosineSimilarity and rankByEmbeddingSimilarity order semantic matches accurately', () => {
  assert.equal(cosineSimilarity([1, 0], [1, 0]), 1);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
  assert.equal(cosineSimilarity([], [1, 0]), 0);

  const ranked = rankByEmbeddingSimilarity(
    [1, 0, 0],
    [
      { item: 'Unrelated', embedding: [0, 1, 0] },
      { item: 'Exact', embedding: [0.99, 0.1, 0] },
      { item: 'Partial', embedding: [0.6, 0.8, 0] },
    ],
    2
  );

  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].item, 'Exact');
  assert.equal(ranked[1].item, 'Partial');
  assert.ok(ranked[0].matchPercent > ranked[1].matchPercent);
});

test('normalizeDecisionScore scales rubric expected index cleanly into 0..100', () => {
  assert.equal(normalizeDecisionScore(0, 5), 0);
  assert.equal(normalizeDecisionScore(2, 5), 50);
  assert.equal(normalizeDecisionScore(4, 5), 100);
  assert.equal(normalizeDecisionScore(10, 5), 100);
  assert.equal(normalizeDecisionScore(1, 1), 0);
});
