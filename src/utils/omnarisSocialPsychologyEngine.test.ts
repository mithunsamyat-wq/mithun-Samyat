import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeSocialPsychologyContext,
  buildSocialPsychologyDirective,
} from './omnarisSocialPsychologyEngine';

test('analyzeSocialPsychologyContext detects cognitive biases accurately for decision support', () => {
  const catastrophizing = analyzeSocialPsychologyContext({
    prompt: 'Everything is ruined and my life is over if this demo slips.',
  });
  assert.ok(catastrophizing.detectedBiases.includes('catastrophizing'));
  assert.equal(catastrophizing.concernWarranted, true);
  assert.equal(catastrophizing.humourWelcome, false);

  const sunkCost = analyzeSocialPsychologyContext({
    prompt: 'I already invested three years into this side project, I feel like it is too late to quit now.',
  });
  assert.ok(sunkCost.detectedBiases.includes('sunk_cost'));

  const paralysis = analyzeSocialPsychologyContext({
    prompt: 'I am overthinking and cannot decide between two job offers — what if I pick the wrong one?',
  });
  assert.ok(paralysis.detectedBiases.includes('analysis_paralysis'));

  const imposter = analyzeSocialPsychologyContext({
    prompt: 'Everyone is smarter than me in this engineering team, I feel like a fraud who just got lucky.',
  });
  assert.ok(imposter.detectedBiases.includes('imposter_syndrome'));
});

test('analyzeSocialPsychologyContext distinguishes active listening, practical help, negotiation, conflict, disagreement, compliments, criticism, and boundaries', () => {
  const listening = analyzeSocialPsychologyContext({
    prompt: 'Honestly I just need to vent, had a rough day and feel drained.',
  });
  assert.equal(listening.socialIntent, 'active_listening');
  assert.equal(listening.needsListeningFirst, true);
  assert.equal(listening.recommendedVoicePaceBias, 'slower');

  const negotiation = analyzeSocialPsychologyContext({
    prompt: 'Help me negotiate a fair salary raise and handle my manager objection calmly.',
  });
  assert.equal(negotiation.socialIntent, 'persuasion_negotiation');
  assert.equal(negotiation.involvesNegotiationOrPersuasion, true);

  const conflict = analyzeSocialPsychologyContext({
    prompt: 'I had a frustrating argument with my teammate and I am worried we hurt their feelings.',
  });
  assert.equal(conflict.socialIntent, 'conflict_mediation');
  assert.equal(conflict.formality, 'diplomatic_tactful');

  const disagreement = analyzeSocialPsychologyContext({
    prompt: 'I disagree with that take — I see it differently on the counterpoint.',
  });
  assert.equal(disagreement.socialIntent, 'respectful_disagreement');

  const compliment = analyzeSocialPsychologyContext({
    prompt: 'You are awesome, chala baga cheppav!',
  });
  assert.equal(compliment.socialIntent, 'compliment_response');
  assert.equal(compliment.receivedCompliment, true);

  const criticism = analyzeSocialPsychologyContext({
    prompt: 'Honestly that answer missed the point and sounds too robotic.',
  });
  assert.equal(criticism.socialIntent, 'criticism_response');
  assert.equal(criticism.conversationArc, 'de_escalating');

  const boundary = analyzeSocialPsychologyContext({
    prompt: 'Never mind, I am not comfortable sharing that private stuff.',
  });
  assert.equal(boundary.socialIntent, 'boundary_respect');
  assert.equal(boundary.communicationStyle, 'guarded');
  assert.equal(boundary.humourWelcome, false);
});

test('analyzeSocialPsychologyContext reads indirect cues, sarcasm, formality, and multi-turn conversation arcs', () => {
  const indirect = analyzeSocialPsychologyContext({
    prompt: "I guess it's fine, not a big deal i suppose, if you're not busy.",
  });
  assert.equal(indirect.communicationStyle, 'indirect');

  const sarcastic = analyzeSocialPsychologyContext({
    prompt: 'Oh great, wow genius, slow clap for breaking prod on Friday.',
  });
  assert.equal(sarcastic.communicationStyle, 'sarcastic');

  const formal = analyzeSocialPsychologyContext({
    prompt: 'Prepare an executive summary and stakeholder proposal for our architecture review.',
  });
  assert.equal(formal.formality, 'focused_professional');

  const deepArc = analyzeSocialPsychologyContext({
    prompt: 'Let us explore the second option further.',
    history: [
      { role: 'user', text: 'Turn 1' },
      { role: 'assistant', text: 'Reply 1' },
      { role: 'user', text: 'Turn 2' },
      { role: 'assistant', text: 'Reply 2' },
      { role: 'user', text: 'Turn 3' },
      { role: 'assistant', text: 'Reply 3' },
    ],
  });
  assert.equal(deepArc.conversationArc, 'deepening');
});

test('buildSocialPsychologyDirective strictly enforces anti-diagnosis and anti-manipulation ethical influence guardrails', () => {
  const analysis = analyzeSocialPsychologyContext({
    prompt: 'Help me convince my co-founder to accept our product roadmap proposal.',
  });
  const directive = buildSocialPsychologyDirective(analysis);

  assert.match(directive, /NEVER diagnose mental health conditions or personality disorders/i);
  assert.match(directive, /NEVER exploit emotional vulnerabilities, deceive, use guilt\/fear\/jealousy/i);
  assert.match(directive, /artificial emotional dependency/i);
  assert.match(directive, /Ethical Persuasion & Mutual-Benefit Negotiation/i);
});
