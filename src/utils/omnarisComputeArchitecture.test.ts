import test from 'node:test';
import assert from 'node:assert/strict';
import {
  planComputeGraph,
  runDeterministicComputeKernel,
} from './omnarisComputeArchitecture';

test('deterministic compute kernel solves exact binary/hex base conversions', () => {
  const toBin = runDeterministicComputeKernel('Convert 255 to binary');
  assert.ok(toBin);
  assert.equal(toBin.domain, 'Computer Science');
  assert.equal(toBin.exactOutput, '0b11111111');
  assert.match(toBin.verifiedMarkdown, /0xFF/);

  const fromBin = runDeterministicComputeKernel('Convert 101010 binary to decimal');
  assert.ok(fromBin);
  assert.equal(fromBin.exactOutput, '42');
});

test('deterministic compute kernel computes exact network transfer time and combinatorics', () => {
  const net = runDeterministicComputeKernel('How long to download 50 GB at 200 Mbps?');
  assert.ok(net);
  assert.equal(net.domain, 'Computer Science');
  assert.match(net.verifiedMarkdown, /33m 20\.0s/);

  const comb = runDeterministicComputeKernel('Calculate 10 choose 3');
  assert.ok(comb);
  assert.equal(comb.domain, 'Combinatorics');
  assert.equal(comb.exactOutput, '120');
});

test('deterministic compute kernel solves physics (kinetic energy & Ohm law) accurately', () => {
  const ke = runDeterministicComputeKernel('Calculate kinetic energy for mass 4 kg and velocity 10 m/s');
  assert.ok(ke);
  assert.equal(ke.domain, 'Physics');
  assert.equal(ke.exactOutput, '200 J');
  assert.match(ke.verifiedMarkdown, /40 kg·m\/s/);

  const ohm = runDeterministicComputeKernel("Ohm's law with 12 V and 4 ohms");
  assert.ok(ohm);
  assert.match(ohm.exactOutput, /I = 3 A/);
  assert.match(ohm.exactOutput, /P = 36 W/);
});

test('deterministic compute kernel solves finance compound interest and trading risk-reward', () => {
  const ci = runDeterministicComputeKernel('Compound interest for $10000 at 8% for 10 years');
  assert.ok(ci);
  assert.equal(ci.domain, 'Finance & Trading');
  assert.equal(ci.exactOutput, '21,589.25');

  const trade = runDeterministicComputeKernel(
    'Calculate risk-reward and position size: entry 100, stop loss 95, target 115, account 10000, risk 2%'
  );
  assert.ok(trade);
  assert.equal(trade.exactOutput, '1:3 R:R');
  assert.match(trade.verifiedMarkdown, /40 units/);
  assert.match(trade.verifiedMarkdown, /25%/);
});

test('planComputeGraph routes compute-ultra and systems architecture with verification pass', () => {
  const ultraPlan = planComputeGraph({
    prompt: 'Design a low-latency distributed matching engine architecture',
    requestedChoice: 'omnaris-compute',
    hasDeterministicCompute: false,
    useWebSearch: false,
    useMapsGrounding: false,
    hasCreationPipeline: false,
  });
  assert.equal(ultraPlan.track, 'systems-architecture');
  assert.equal(ultraPlan.useVerificationPass, true);
  assert.ok(ultraPlan.plannedStages.length >= 3);

  const quantPlan = planComputeGraph({
    prompt: 'Convert 42 to binary',
    requestedChoice: 'omnaris-auto',
    hasDeterministicCompute: true,
    useWebSearch: false,
    useMapsGrounding: false,
    hasCreationPipeline: false,
  });
  assert.equal(quantPlan.track, 'quantitative-compute');
  assert.equal(quantPlan.useVerificationPass, false);
});
