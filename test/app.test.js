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
  assert.deepEqual(toBaseQuantity(parsed.quantity, parsed.unit, parsed.name), { amount: 2.5, base: 'ml' });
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
