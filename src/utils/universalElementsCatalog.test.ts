import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_UNIVERSAL_MATERIALS,
  ENGINEERING_MATERIALS,
  PERIODIC_ELEMENTS,
  searchUniversalMaterials,
  simulateMaterialsReaction,
} from './universalElementsCatalog';

test('PERIODIC_ELEMENTS contains all 118 elements sequentially from H (1) to Og (118)', () => {
  assert.equal(PERIODIC_ELEMENTS.length, 118);
  assert.equal(PERIODIC_ELEMENTS[0].atomicNumber, 1);
  assert.equal(PERIODIC_ELEMENTS[0].symbol, 'H');
  assert.equal(PERIODIC_ELEMENTS[117].atomicNumber, 118);
  assert.equal(PERIODIC_ELEMENTS[117].symbol, 'Og');
  for (let i = 0; i < 118; i += 1) {
    assert.equal(PERIODIC_ELEMENTS[i].atomicNumber, i + 1);
  }
  assert.ok(ENGINEERING_MATERIALS.length >= 16);
  assert.equal(
    ALL_UNIVERSAL_MATERIALS.length,
    PERIODIC_ELEMENTS.length + ENGINEERING_MATERIALS.length
  );
});

test('searchUniversalMaterials finds elements by atomic number, symbol, name, and engineered filter', () => {
  const silicon = searchUniversalMaterials('14', 'elements');
  assert.equal(silicon.some((m) => m.symbol === 'Si'), true);

  const graphene = searchUniversalMaterials('graphene', 'engineered');
  assert.equal(graphene.length, 1);
  assert.equal(graphene[0].id, 'mat-graphene');
});

test('simulateMaterialsReaction predicts superconducting, ionic exothermic, and plasma states accurately', () => {
  const sc = simulateMaterialsReaction({
    materialIds: ['mat-ybco'],
    temperatureK: 77,
    pressureAtm: 1,
    electricFieldKvM: 0,
    environment: 'cryogenic',
  });
  assert.equal(sc.dominantPhase, 'superconducting');

  const alkaliWater = simulateMaterialsReaction({
    materialIds: ['el-11-na', 'mat-h2o'],
    temperatureK: 298,
    pressureAtm: 1,
    electricFieldKvM: 0,
    environment: 'aqueous',
  });
  assert.equal(alkaliWater.predictedBondType, 'Ionic / Exothermic');
  assert.ok(alkaliWater.reactivityIndex >= 60);

  const plasma = simulateMaterialsReaction({
    materialIds: ['el-1-h', 'el-2-he'],
    temperatureK: 5500,
    pressureAtm: 10,
    electricFieldKvM: 80,
    environment: 'plasma',
  });
  assert.equal(plasma.dominantPhase, 'plasma');
  assert.ok(plasma.plasmaIonizationPct >= 60);
});
