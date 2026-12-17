const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseIngredientLine,
  toBaseQuantity,
  findIngredient,
  calculateCost
} = require('../app.js');

test('interpreta xícaras e converte farinha para gramas', () => {
  const parsed = parseIngredientLine('2 xícaras (chá) de farinha de trigo');
  assert.equal(parsed.quantity, 2);
  assert.equal(parsed.unit, 'xicara');
  assert.equal(parsed.name, 'farinha de trigo');
  assert.deepEqual(toBaseQuantity(parsed.quantity, parsed.unit, parsed.name), { amount: 240, base: 'g' });
});

test('interpreta fração e colher de chá no singular', () => {
  const parsed = parseIngredientLine('1/2 colher de chá de sal');
  assert.equal(parsed.quantity, 0.5);
  assert.equal(parsed.unit, 'colher_cha');
  assert.equal(parsed.name, 'sal');
  assert.deepEqual(toBaseQuantity(parsed.quantity, parsed.unit, parsed.name), { amount: 2.84375, base: 'g' });
});

test('interpreta ovos como unidades e lata como unidade', () => {
  const eggs = parseIngredientLine('3 ovos');
  assert.deepEqual(toBaseQuantity(eggs.quantity, eggs.unit, eggs.name), { amount: 3, base: 'un' });
  const can = parseIngredientLine('1 lata de leite condensado (395 g)');
  assert.equal(can.unit, 'lata');
  assert.equal(findIngredient(can.name).label, 'Leite condensado');
});

test('calcula compra, sobra, custos e margem líquida de 30%', () => {
  const result = calculateCost(
    [{ name: 'Farinha de trigo', amount: 240, base: 'g', packageAmount: 1000, packagePrice: 5 }],
    {
      laborMinutes: 30,
      laborRate: 20,
      energyTariff: 1,
      gasBottlePrice: 130,
      packagingCost: 0,
      otherCost: 0,
      margin: 0.3,
      yieldUnits: 10,
      equipment: [
        { type: 'electric', powerKw: 2, minutes: 30 },
        { type: 'gas', consumptionKgPerHour: 0.25, minutes: 60 }
      ]
    }
  );
  assert.equal(result.items[0].packages, 1);
  assert.equal(result.items[0].leftoverAmount, 760);
  assert.equal(result.investment, 5);
  assert.ok(Math.abs(result.ingredientsCost - 1.2) < 1e-9);
  assert.equal(result.laborCost, 10);
  assert.equal(result.energyCost, 1);
  assert.equal(result.gasCost, 2.5);
  assert.ok(Math.abs(result.totalCost - 14.7) < 1e-9);
  assert.ok(Math.abs(result.salePrice - 21) < 1e-9);
  assert.ok(Math.abs(result.profit / result.salePrice - 0.3) < 1e-9);
  assert.ok(Math.abs(result.pricePerUnit - 2.1) < 1e-9);
});

test('interpreta colher (sopa), colher (chá) e 1 e 1/2', () => {
  const sopa = parseIngredientLine('2 colheres (sopa) de chocolate em pó 50%');
  assert.equal(sopa.unit, 'colher_sopa');
  assert.equal(sopa.name, 'chocolate em pó 50%');
  assert.deepEqual(toBaseQuantity(sopa.quantity, sopa.unit, sopa.name), { amount: 12.5, base: 'g' });

  const cha = parseIngredientLine('1 colher (chá) de sal');
  assert.equal(cha.unit, 'colher_cha');
  assert.equal(cha.name, 'sal');

  const misto = parseIngredientLine('1 e 1/2 xícara de açúcar mascavo');
  assert.equal(misto.quantity, 1.5);
  assert.equal(misto.unit, 'xicara');
  assert.deepEqual(toBaseQuantity(misto.quantity, misto.unit, misto.name), { amount: 300, base: 'g' });
});

test('não confunde leite de coco, fermento biológico e queijo minas', () => {
  assert.equal(findIngredient('leite de coco').label, 'Leite de coco');
  assert.equal(findIngredient('fermento biológico seco (10 g)').label, 'Fermento biológico seco');
  assert.equal(findIngredient('queijo minas curado ralado').label, 'Queijo minas');
  assert.equal(findIngredient('polvilho azedo').label, 'Polvilho');
  assert.equal(findIngredient('chocolate granulado').label, 'Chocolate granulado');
});

test('colher de manteiga e xícara de cacau viram gramas', () => {
  const manteiga = parseIngredientLine('1 colher de sopa de manteiga');
  const baseManteiga = toBaseQuantity(manteiga.quantity, manteiga.unit, manteiga.name);
  assert.equal(baseManteiga.base, 'g');
  assert.ok(Math.abs(baseManteiga.amount - 14.1875) < 1e-9);

  const cacau = parseIngredientLine('meia xícara de cacau em pó');
  assert.deepEqual(toBaseQuantity(cacau.quantity, cacau.unit, cacau.name), { amount: 50, base: 'g' });
});
