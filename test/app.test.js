const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseIngredientLine,
  toBaseQuantity,
  findIngredient,
  calculateCost,
  escapeHtml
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

test('XSS: escapeHtml neutraliza tags e atributos', () => {
  const out = escapeHtml('<img src=x onerror="alert(1)"> "quoted" & \'single\'');
  assert.ok(!out.includes('<img'));
  assert.ok(!out.includes('"'));
  assert.ok(out.includes('&lt;img'));
  assert.ok(out.includes('&quot;quoted&quot;'));
  assert.ok(out.includes('&amp;'));
  assert.ok(out.includes('&#39;single&#39;'));
});

test('falsos positivos: sal não casa com salsinha nem salmão', () => {
  assert.equal(findIngredient('salsinha').label, 'Salsinha');
  assert.equal(findIngredient('salmão').label, 'Salmão em postas');
  assert.equal(findIngredient('sal').label, 'Sal');
  assert.equal(findIngredient('sal grosso').label, 'Sal grosso');
});

test('falsos positivos: farinhas específicas não viram farinha de trigo', () => {
  assert.equal(findIngredient('farinha de rosca').label, 'Farinha de rosca');
  assert.equal(findIngredient('farinha de mandioca').label, 'Farinha de mandioca');
  assert.equal(findIngredient('farinha de amêndoas').label, 'Farinha de amêndoas');
  assert.equal(findIngredient('farinha de trigo').label, 'Farinha de trigo');
});

test('falsos positivos: queijo parmesão, extrato de tomate, amido de milho, doce de leite', () => {
  assert.equal(findIngredient('queijo parmesão ralado').label, 'Queijo parmesão');
  assert.equal(findIngredient('extrato de tomate').label, 'Extrato de tomate');
  assert.equal(findIngredient('amido de milho').label, 'Amido de milho');
  assert.equal(findIngredient('maisena').label, 'Amido de milho');
  assert.equal(findIngredient('doce de leite').label, 'Doce de leite');
  assert.equal(findIngredient('óleo de coco').label, 'Óleo de coco');
  assert.equal(findIngredient('batata-doce').label, 'Batata-doce');
});

test('falsos positivos: extrato de tomate não é tomate', () => {
  assert.equal(findIngredient('tomate').label, 'Tomate');
  assert.equal(findIngredient('molho de tomate').label, 'Molho de tomate');
  assert.equal(findIngredient('extrato de tomate').label, 'Extrato de tomate');
});

test('parser: frações de xícara 1/4 e 3/4', () => {
  const q = parseIngredientLine('1/4 de xícara de leite');
  assert.equal(q.quantity, 0.25);
  assert.equal(q.unit, 'xicara');
  const q2 = parseIngredientLine('3/4 de xícara de açúcar');
  assert.equal(q2.quantity, 0.75);
  assert.equal(q2.unit, 'xicara');
  assert.deepEqual(toBaseQuantity(q2.quantity, q2.unit, q2.name), { amount: 150, base: 'g' });
});

test('parser: dúzia e bandeja de ovos viram 12', () => {
  const d = parseIngredientLine('1 dúzia de ovos');
  assert.equal(d.unit, 'duzia');
  assert.deepEqual(toBaseQuantity(d.quantity, d.unit, d.name), { amount: 12, base: 'un' });

  const b = parseIngredientLine('1 bandeja de ovos');
  assert.equal(b.unit, 'bandeja');
  assert.deepEqual(toBaseQuantity(b.quantity, b.unit, b.name), { amount: 12, base: 'un' });
});

test('parser: colher de café = 2,5 ml', () => {
  const c = parseIngredientLine('1 colher de café de baunilha');
  assert.equal(c.unit, 'colher_cafe');
  assert.deepEqual(toBaseQuantity(c.quantity, c.unit, c.name), { amount: 2.5, base: 'ml' });
});

test('parser: milhar brasileiro sem quebrar decimal', () => {
  const a = parseIngredientLine('1.000 g de farinha de trigo');
  assert.equal(a.quantity, 1000);
  assert.equal(a.unit, 'g');

  const b = parseIngredientLine('2.500 ml de leite');
  assert.equal(b.quantity, 2500);
  assert.equal(b.unit, 'ml');

  const c = parseIngredientLine('1.5 kg de batata');
  assert.equal(c.quantity, 1.5);
  assert.equal(c.unit, 'kg');
  assert.deepEqual(toBaseQuantity(c.quantity, c.unit, c.name), { amount: 1500, base: 'g' });

  const d = parseIngredientLine('1,5 litro de leite');
  assert.equal(d.quantity, 1.5);
  assert.equal(d.unit, 'l');
});

test('validação: valores negativos são clampados a zero no cálculo', () => {
  const result = calculateCost(
    [{ name: 'Farinha de trigo', amount: -100, base: 'g', packageAmount: 1000, packagePrice: -5 }],
    {
      laborMinutes: -30,
      laborRate: -20,
      energyTariff: -1,
      gasBottlePrice: -130,
      packagingCost: -10,
      otherCost: -20,
      margin: -0.5,
      yieldUnits: -10,
      equipment: [{ type: 'electric', powerKw: -2, minutes: -30 }]
    }
  );
  assert.equal(result.ingredientsCost, 0);
  assert.equal(result.laborCost, 0);
  assert.equal(result.energyCost, 0);
  assert.equal(result.gasCost, 0);
  assert.equal(result.packagingCost, 0);
  assert.equal(result.otherCost, 0);
  assert.equal(result.totalCost, 0);
  assert.equal(result.yieldUnits, 0);
  assert.ok(result.margin >= 0);
});

test('hortifruti vendido em kg e pedido em unidade converte pelo peso médio', () => {
  const cenoura = parseIngredientLine('2 cenouras');
  assert.equal(cenoura.name, 'cenouras');
  assert.equal(cenoura.unit, null);
  const base = toBaseQuantity(cenoura.quantity, cenoura.unit, cenoura.name);
  assert.equal(base.base, 'g');
  assert.equal(base.amount, 240);

  const cebola = toBaseQuantity(1, null, 'cebola');
  assert.equal(cebola.base, 'g');
  assert.equal(cebola.amount, 150);

  const banana = toBaseQuantity(2, null, 'banana');
  assert.equal(banana.base, 'g');
  assert.equal(banana.amount, 240);
});

test('base de ingredientes: leite condensado conhecido fica em gramas (395 g)', () => {
  const found = findIngredient('leite condensado');
  assert.equal(found.label, 'Leite condensado');
  assert.equal(found.base, 'g');
  assert.equal(found.packageAmount, 395);
});

test('base de ingredientes: fermento biológico seco em gramas (10 g)', () => {
  const found = findIngredient('fermento biológico seco');
  assert.equal(found.label, 'Fermento biológico seco');
  assert.equal(found.base, 'g');
  assert.equal(found.packageAmount, 10);
});