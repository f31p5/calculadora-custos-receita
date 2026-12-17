'use strict';
/* Parser de ingredientes em português: primeira versão gerada pelo DeepSeek flash,
   revisada e corrigida por Muse (colher de chá no singular e unidade). */
function parseQuantity(texto) {
  if (typeof texto !== 'string') return null;
  const s = texto.replace(/^\s+/, '');
  if (!s) return null;

  const unicodeFracs = {
    '½': 1 / 2, '¼': 1 / 4, '¾': 3 / 4, '⅓': 1 / 3,
    '⅔': 2 / 3, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8,
    '⅕': 1 / 5, '⅖': 2 / 5, '⅗': 3 / 5, '⅘': 4 / 5, '⅙': 1 / 6, '⅚': 5 / 6
  };
  const fracChars = Object.keys(unicodeFracs).join('');
  const fracClass = '[' + fracChars.replace(/[\]\\^-]/g, '\\$&') + ']';

  // número misto com fração unicode: "1 ½"
  let m = s.match(new RegExp('^(\\d+)\\s+(' + fracClass + ')'));
  if (m) {
    const value = parseInt(m[1], 10) + unicodeFracs[m[2]];
    return { value: value, rest: s.slice(m[0].length).replace(/^\s+/, '') };
  }

  // fração unicode sozinha
  m = s.match(new RegExp('^(' + fracClass + ')'));
  if (m) {
    return { value: unicodeFracs[m[1]], rest: s.slice(m[0].length).replace(/^\s+/, '') };
  }

  // número misto com "e": "1 e 1/2" / "1 e meia"
  m = s.match(/^(\d+)\s+e\s+(\d+)\s*\/\s*(\d+)/i);
  if (m) {
    const den = parseInt(m[3], 10);
    if (den !== 0) {
      const value = parseInt(m[1], 10) + parseInt(m[2], 10) / den;
      return { value: value, rest: s.slice(m[0].length).replace(/^\s+/, '') };
    }
  }
  m = s.match(/^(\d+)\s+e\s+(meio|meia)\b/i);
  if (m) {
    return { value: parseInt(m[1], 10) + 0.5, rest: s.slice(m[0].length).replace(/^\s+/, '') };
  }

  // número misto com fração ascii: "1 1/2"
  m = s.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)/);
  if (m) {
    const den = parseInt(m[3], 10);
    if (den !== 0) {
      const value = parseInt(m[1], 10) + parseInt(m[2], 10) / den;
      return { value: value, rest: s.slice(m[0].length).replace(/^\s+/, '') };
    }
  }

  // fração ascii: "1/2"
  m = s.match(/^(\d+)\s*\/\s*(\d+)/);
  if (m) {
    const den = parseInt(m[2], 10);
    if (den !== 0) {
      return { value: parseInt(m[1], 10) / den, rest: s.slice(m[0].length).replace(/^\s+/, '') };
    }
  }

  // decimal com vírgula ou ponto: "1,5" / "1.5"
  m = s.match(/^(\d+)[.,](\d+)/);
  if (m) {
    const value = parseFloat(m[1] + '.' + m[2]);
    return { value: value, rest: s.slice(m[0].length).replace(/^\s+/, '') };
  }

  // inteiro
  m = s.match(/^(\d+)/);
  if (m) {
    return { value: parseInt(m[1], 10), rest: s.slice(m[0].length).replace(/^\s+/, '') };
  }

  // palavras
  const words = {
    'um': 1, 'uma': 1, 'dois': 2, 'duas': 2, 'três': 3, 'tres': 3,
    'meio': 0.5, 'meia': 0.5, 'quatro': 4, 'cinco': 5, 'seis': 6,
    'sete': 7, 'oito': 8, 'nove': 9, 'dez': 10
  };
  m = s.match(/^([A-Za-zÀ-ÿ]+)/);
  if (m) {
    const w = m[1].toLowerCase();
    if (Object.prototype.hasOwnProperty.call(words, w)) {
      return { value: words[w], rest: s.slice(m[0].length).replace(/^\s+/, '') };
    }
  }

  return null;
}

function parseIngredientLine(linha) {
  const raw = typeof linha === 'string' ? linha : '';
  let s = raw.trim();
  s = s.replace(/^\s*(?:[-*•·–—]|\d+[.)])\s+/, '');

  const qty = parseQuantity(s);
  let quantity = null;
  let rest = s;
  if (qty) {
    quantity = qty.value;
    rest = qty.rest;
  }

  const unitRules = [
    { re: /^(kg|kilo|quilos?)\b\.?/i, unit: 'kg' },
    { re: /^(g|gr|gramas?)\b\.?/i, unit: 'g' },
    { re: /^(ml|mililitros?)\b\.?/i, unit: 'ml' },
    { re: /^(l|litros?)\b\.?/i, unit: 'l' },
    { re: /^(x[ií]caras?)\s*(?:\([^)]*\))?/i, unit: 'xicara' },
    { re: /^(colher(?:es)?\s*(?:de\s+|\(\s*)sopa\s*\)?\s*(?:rasas?|cheias?|bem\s+cheias?)?)/i, unit: 'colher_sopa' },
    { re: /^(colher(?:es)?\s*(?:de\s+|\(\s*)ch[aá]\s*\)?\s*(?:rasas?|cheias?|bem\s+cheias?)?)/i, unit: 'colher_cha' },
    { re: /^(colher(?:es)?\s*(?:de\s+|\(\s*)sobremesa\s*\)?\s*(?:rasas?|cheias?|bem\s+cheias?)?)/i, unit: 'colher_sobremesa' },
    { re: /^(copos?)\b/i, unit: 'copo' },
    { re: /^(unidades?|un)\b\.?/i, unit: 'unidade' },
    { re: /^(pitadas?)\b/i, unit: 'pitada' },
    { re: /^(dentes?)\b/i, unit: 'dente' },
    { re: /^(latas?)\b/i, unit: 'lata' },
    { re: /^(pacotes?|pacotinhos?)\b/i, unit: 'pacote' },
    { re: /^(caixas?|caixinhas?)\b/i, unit: 'caixa' },
    { re: /^(fatias?)\b/i, unit: 'fatia' },
    { re: /^(folhas?)\b/i, unit: 'folha' },
    { re: /^(colher(?:es)?\s+de\s+ch[aá]\s+rasas?)/i, unit: 'colher_cha' }
  ];

  let unit = null;
  if (quantity !== null) {
    for (let i = 0; i < unitRules.length; i++) {
      const r = unitRules[i];
      const m = rest.match(r.re);
      if (m) {
        unit = r.unit;
        rest = rest.slice(m[0].length);
        rest = rest.replace(/^\s*(?:de\s+)?/i, '');
        break;
      }
    }
  }

  if (unit === null && quantity !== null) {
    // tenta unidade mesmo com quantidade em texto antes? já tentamos acima.
  }

  const name = rest.replace(/\s+/g, ' ').trim();

  return { raw: raw, quantity: quantity, unit: unit, name: name };
}

function toBaseQuantity(quantity, unit, ingredientName) {
  if (quantity === null || quantity === undefined || isNaN(quantity)) {
    return { amount: null, base: null };
  }
  const q = Number(quantity);
  const name = (ingredientName || '').toLowerCase();

  const volumeToMl = {
    xicara: 240,
    colher_sopa: 15,
    colher_cha: 5,
    colher_sobremesa: 10,
    copo: 200
  };

  const dryGramsPerCup = [
    { keys: ['farinha'], g: 120 },
    { keys: ['açúcar', 'acucar'], g: 200 },
    { keys: ['arroz'], g: 185 },
    { keys: ['aveia'], g: 90 },
    { keys: ['chocolate em pó', 'chocolate em po', 'chocolate em p'], g: 100 },
    { keys: ['leite em pó', 'leite em po', 'leite em p'], g: 120 },
    { keys: ['cacau'], g: 100 },
    { keys: ['manteiga', 'margarina'], g: 227 },
    { keys: ['fermento'], g: 220 },
    { keys: ['sal'], g: 273 },
    { keys: ['canela'], g: 125 },
    { keys: ['coco ralado'], g: 85 },
    { keys: ['polvilho'], g: 150 },
    { keys: ['chocolate granulado', 'granulado'], g: 160 }
  ];

  function dryFactor() {
    for (let i = 0; i < dryGramsPerCup.length; i++) {
      const item = dryGramsPerCup[i];
      for (let j = 0; j < item.keys.length; j++) {
        if (name.indexOf(item.keys[j]) !== -1) return item.g / 240;
      }
    }
    return null;
  }

  if (unit === 'g') return { amount: q, base: 'g' };
  if (unit === 'kg') return { amount: q * 1000, base: 'g' };
  if (unit === 'ml') return { amount: q, base: 'ml' };
  if (unit === 'l') return { amount: q * 1000, base: 'ml' };

  if (unit && Object.prototype.hasOwnProperty.call(volumeToMl, unit)) {
    const ml = q * volumeToMl[unit];
    const factor = dryFactor();
    if (factor !== null) {
      return { amount: ml * factor, base: 'g' };
    }
    return { amount: ml, base: 'ml' };
  }

  if (unit === 'pitada') return { amount: q * 1, base: 'g' };
  if (unit === 'dente') return { amount: q * 5, base: 'g' };

  if (unit === 'lata' || unit === 'pacote' || unit === 'caixa' ||
      unit === 'fatia' || unit === 'folha' || unit === 'unidade') {
    return { amount: q, base: 'un' };
  }

  if (unit === null || unit === undefined) {
    return { amount: q, base: 'un' };
  }

  return { amount: q, base: 'un' };
}

/* ---------- Base inicial de preços médios estimados (editável no app) ----------
   Valores de referência nacional para a primeira versão, ajustados por um
   fator regional por UF. Não são preços ao vivo: a interface mostra a data
   da base e permite corrigir cada preço, salvando a correção no navegador. */
const PRICE_BASE_DATE = 'dezembro de 2026';
const UF_FACTOR = {
  AC: 1.18, AL: 1.02, AP: 1.15, AM: 1.16, BA: 1.0, CE: 1.0, DF: 1.08,
  ES: 1.04, GO: 1.0, MA: 1.04, MT: 1.02, MS: 1.0, MG: 0.98, PA: 1.08,
  PB: 1.0, PR: 0.98, PE: 1.02, PI: 1.02, RJ: 1.1, RN: 1.02, RS: 1.02,
  RO: 1.1, RR: 1.2, SC: 1.02, SP: 1.06, SE: 1.02, TO: 1.04
};
/* packageAmount está na mesma base do consumo: g, ml ou un. */
const INGREDIENT_DB = [
  { keys: ['leite de coco'], label: 'Leite de coco', packageAmount: 200, base: 'ml', packageLabel: 'garrafa de 200 ml', price: 6.49 },
  { keys: ['fermento biologico seco', 'fermento biológico seco', 'fermento biologico', 'fermento biológico'], label: 'Fermento biológico seco', packageAmount: 1, base: 'un', packageLabel: 'pacote de 10 g', price: 1.99 },
  { keys: ['queijo minas'], label: 'Queijo minas', packageAmount: 500, base: 'g', packageLabel: 'peça de 500 g', price: 24.95 },
  { keys: ['polvilho azedo', 'polvilho doce', 'polvilho'], label: 'Polvilho', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 6.99 },
  { keys: ['chocolate granulado', 'granulado'], label: 'Chocolate granulado', packageAmount: 150, base: 'g', packageLabel: 'pacote de 150 g', price: 7.99 },
  { keys: ['pimenta-do-reino', 'pimenta do reino'], label: 'Pimenta-do-reino', packageAmount: 50, base: 'g', packageLabel: 'pacote de 50 g', price: 6.99 },
  { keys: ['farinha de trigo', 'farinha'], label: 'Farinha de trigo', packageAmount: 1000, base: 'g', packageLabel: 'pacote de 1 kg', price: 5.49 },
  { keys: ['acucar', 'açúcar'], label: 'Açúcar', packageAmount: 1000, base: 'g', packageLabel: 'pacote de 1 kg', price: 4.79 },
  { keys: ['arroz'], label: 'Arroz', packageAmount: 5000, base: 'g', packageLabel: 'pacote de 5 kg', price: 24.9 },
  { keys: ['feijao', 'feijão'], label: 'Feijão', packageAmount: 1000, base: 'g', packageLabel: 'pacote de 1 kg', price: 8.49 },
  { keys: ['oleo', 'óleo'], label: 'Óleo', packageAmount: 900, base: 'ml', packageLabel: 'garrafa de 900 ml', price: 7.99 },
  { keys: ['azeite'], label: 'Azeite', packageAmount: 500, base: 'ml', packageLabel: 'garrafa de 500 ml', price: 29.99 },
  { keys: ['leite condensado'], label: 'Leite condensado', packageAmount: 1, base: 'un', packageLabel: 'lata de 395 g', price: 6.99 },
  { keys: ['creme de leite'], label: 'Creme de leite', packageAmount: 1, base: 'un', packageLabel: 'caixa de 200 g', price: 3.99 },
  { keys: ['leite em po', 'leite em pó'], label: 'Leite em pó', packageAmount: 400, base: 'g', packageLabel: 'pacote de 400 g', price: 16.99 },
  { keys: ['leite'], label: 'Leite', packageAmount: 1000, base: 'ml', packageLabel: 'caixa de 1 litro', price: 5.49 },
  { keys: ['ovo', 'ovos'], label: 'Ovos', packageAmount: 12, base: 'un', packageLabel: 'dúzia', price: 11.99 },
  { keys: ['manteiga'], label: 'Manteiga', packageAmount: 200, base: 'g', packageLabel: 'tablete de 200 g', price: 11.99 },
  { keys: ['margarina'], label: 'Margarina', packageAmount: 500, base: 'g', packageLabel: 'pote de 500 g', price: 8.99 },
  { keys: ['chocolate em po', 'chocolate em pó'], label: 'Chocolate em pó', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 16.99 },
  { keys: ['cacau'], label: 'Cacau em pó', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 24.99 },
  { keys: ['fermento quimico', 'fermento químico', 'fermento em po', 'fermento em pó', 'fermento'], label: 'Fermento químico', packageAmount: 100, base: 'g', packageLabel: 'pote de 100 g', price: 6.49 },
  { keys: ['sal'], label: 'Sal', packageAmount: 1000, base: 'g', packageLabel: 'pacote de 1 kg', price: 2.99 },
  { keys: ['aveia'], label: 'Aveia', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 7.99 },
  { keys: ['cafe', 'café'], label: 'Café', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 19.99 },
  { keys: ['coco ralado'], label: 'Coco ralado', packageAmount: 100, base: 'g', packageLabel: 'pacote de 100 g', price: 5.99 },
  { keys: ['canela'], label: 'Canela', packageAmount: 50, base: 'g', packageLabel: 'pacote de 50 g', price: 6.99 },
  { keys: ['baunilha'], label: 'Essência de baunilha', packageAmount: 30, base: 'ml', packageLabel: 'frasco de 30 ml', price: 7.99 },
  { keys: ['queijo mussarela', 'mussarela', 'queijo'], label: 'Queijo mussarela', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 24.95 },
  { keys: ['presunto'], label: 'Presunto', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 19.95 },
  { keys: ['frango'], label: 'Frango', packageAmount: 1000, base: 'g', packageLabel: '1 kg', price: 18.99 },
  { keys: ['carne moida', 'carne moída'], label: 'Carne moída', packageAmount: 1000, base: 'g', packageLabel: '1 kg', price: 39.9 },
  { keys: ['cebola'], label: 'Cebola', packageAmount: 1000, base: 'g', packageLabel: '1 kg', price: 6.99 },
  { keys: ['alho'], label: 'Alho', packageAmount: 200, base: 'g', packageLabel: 'pacote de 200 g', price: 7.99 },
  { keys: ['tomate'], label: 'Tomate', packageAmount: 1000, base: 'g', packageLabel: '1 kg', price: 8.99 },
  { keys: ['batata'], label: 'Batata', packageAmount: 1000, base: 'g', packageLabel: '1 kg', price: 6.49 },
  { keys: ['cenoura'], label: 'Cenoura', packageAmount: 1000, base: 'g', packageLabel: '1 kg', price: 7.99 },
  { keys: ['banana'], label: 'Banana', packageAmount: 1000, base: 'g', packageLabel: '1 kg', price: 6.99 },
  { keys: ['limao', 'limão'], label: 'Limão', packageAmount: 1000, base: 'g', packageLabel: '1 kg', price: 7.99 },
  { keys: ['macarrao', 'macarrão', 'espaguete'], label: 'Macarrão', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 5.99 },
  { keys: ['molho de tomate'], label: 'Molho de tomate', packageAmount: 1, base: 'un', packageLabel: 'sachê de 340 g', price: 4.49 },
  { keys: ['milho'], label: 'Milho em conserva', packageAmount: 1, base: 'un', packageLabel: 'lata', price: 4.99 },
  { keys: ['ervilha'], label: 'Ervilha em conserva', packageAmount: 1, base: 'un', packageLabel: 'lata', price: 4.99 },
  { keys: ['vinagre'], label: 'Vinagre', packageAmount: 750, base: 'ml', packageLabel: 'garrafa de 750 ml', price: 4.99 },
  { keys: ['agua', 'água'], label: 'Água', packageAmount: 1000, base: 'ml', packageLabel: '1 litro da rede', price: 0.01 }
];

function normalizeText(text) {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function findIngredient(name) {
  const normalized = normalizeText(name);
  let best = null;
  let bestLength = 0;
  for (const item of INGREDIENT_DB) {
    for (const key of item.keys) {
      const normalizedKey = normalizeText(key);
      if (normalized.includes(normalizedKey) && normalizedKey.length > bestLength) {
        best = item;
        bestLength = normalizedKey.length;
      }
    }
  }
  return best;
}

function estimatePrice(ingredient, uf) {
  const factor = UF_FACTOR[uf] || 1;
  return Math.round(ingredient.price * factor * 100) / 100;
}

/* ---------- Cálculo de custo ---------- */
function calculateItem(item) {
  const amount = Number(item.amount) || 0;
  const packageAmount = Number(item.packageAmount) || 0;
  const packagePrice = Number(item.packagePrice) || 0;
  const packages = packageAmount > 0 && amount > 0 ? Math.ceil(amount / packageAmount) : 0;
  const boughtAmount = packages * packageAmount;
  const leftoverAmount = Math.max(0, boughtAmount - amount);
  const unitPrice = packageAmount > 0 ? packagePrice / packageAmount : 0;
  return {
    ...item,
    packages,
    boughtAmount,
    leftoverAmount,
    investment: packages * packagePrice,
    consumedCost: amount * unitPrice,
    leftoverValue: leftoverAmount * unitPrice
  };
}

function calculateCost(items, options) {
  const calculatedItems = items.map(calculateItem);
  const ingredientsCost = calculatedItems.reduce((sum, item) => sum + item.consumedCost, 0);
  const investment = calculatedItems.reduce((sum, item) => sum + item.investment, 0);
  const leftoverValue = calculatedItems.reduce((sum, item) => sum + item.leftoverValue, 0);
  const laborCost = (Number(options.laborMinutes) || 0) / 60 * (Number(options.laborRate) || 0);
  let energyCost = 0;
  let gasCost = 0;
  let equipmentMinutes = 0;
  for (const equipment of options.equipment || []) {
    const minutes = Number(equipment.minutes) || 0;
    equipmentMinutes += minutes;
    if (equipment.type === 'gas') {
      const gasKg = (Number(equipment.consumptionKgPerHour) || 0) * minutes / 60;
      gasCost += gasKg * ((Number(options.gasBottlePrice) || 0) / 13);
    } else {
      const kwh = (Number(equipment.powerKw) || 0) * minutes / 60;
      energyCost += kwh * (Number(options.energyTariff) || 0);
    }
  }
  const packagingCost = Number(options.packagingCost) || 0;
  const otherCost = Number(options.otherCost) || 0;
  const totalCost = ingredientsCost + laborCost + energyCost + gasCost + packagingCost + otherCost;
  const margin = Math.min(0.95, Math.max(0, Number(options.margin) || 0));
  const salePrice = margin < 1 ? totalCost / (1 - margin) : totalCost;
  const profit = salePrice - totalCost;
  const yieldUnits = Number(options.yieldUnits) || 0;
  return {
    items: calculatedItems,
    ingredientsCost,
    investment,
    leftoverValue,
    laborCost,
    energyCost,
    gasCost,
    packagingCost,
    otherCost,
    totalCost,
    margin,
    salePrice,
    profit,
    yieldUnits,
    pricePerUnit: yieldUnits > 0 ? salePrice / yieldUnits : null,
    costPerUnit: yieldUnits > 0 ? totalCost / yieldUnits : null,
    equipmentMinutes
  };
}

function formatMoney(value) {
  return (Number(value) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatAmount(amount, base) {
  const value = Number(amount) || 0;
  if (base === 'g') {
    return value >= 1000
      ? `${(value / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} kg`
      : `${value.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} g`;
  }
  if (base === 'ml') {
    return value >= 1000
      ? `${(value / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} litros`
      : `${value.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ml`;
  }
  return `${value.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} un`;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    parseQuantity,
    parseIngredientLine,
    toBaseQuantity,
    findIngredient,
    estimatePrice,
    calculateItem,
    calculateCost,
    formatMoney,
    formatAmount
  };
}

/* ---------- Interface ---------- */
if (typeof document !== 'undefined') {
  const $ = (id) => document.getElementById(id);
  const SAMPLE_RECIPE = [
    'Bolo de chocolate',
    '2 xícaras (chá) de farinha de trigo',
    '1 1/2 xícara de açúcar',
    '1 xícara de chocolate em pó',
    '3 ovos',
    '1/2 xícara de óleo',
    '1 xícara de leite',
    '1 colher de sopa de fermento químico',
    '1/2 colher de chá de sal',
    'Rendimento: 12 fatias. Tempo de preparo: 20 minutos. Forno: 40 minutos.'
  ].join('\n');

  let currentItems = [];

  function savedPrices() {
    try { return JSON.parse(localStorage.getItem('precos-receita') || '{}'); }
    catch { return {}; }
  }

  function savePrice(key, price) {
    const prices = savedPrices();
    prices[key] = price;
    localStorage.setItem('precos-receita', JSON.stringify(prices));
  }

  function recipeLines(text) {
    return text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .filter((line) => !/^(ingredientes|modo de preparo|preparo|rendimento|tempo)\b/i.test(line));
  }

  function parseRecipeText(text) {
    const uf = $('uf').value;
    const prices = savedPrices();
    const items = [];
    for (const line of recipeLines(text)) {
      const parsed = parseIngredientLine(line);
      if (parsed.quantity === null || !parsed.name) continue;
      const baseQuantity = toBaseQuantity(parsed.quantity, parsed.unit, parsed.name);
      if (!baseQuantity || baseQuantity.amount === null) continue;
      const known = findIngredient(parsed.name);
      const key = normalizeText(parsed.name);
      if (known && known.base === baseQuantity.base) {
        items.push({
          name: known.label,
          raw: line,
          amount: baseQuantity.amount,
          base: baseQuantity.base,
          packageAmount: known.packageAmount,
          packageLabel: known.packageLabel,
          packagePrice: prices[key] ?? estimatePrice(known, uf),
          priceKey: key,
          known: true
        });
      } else {
        items.push({
          name: parsed.name,
          raw: line,
          amount: baseQuantity.amount,
          base: baseQuantity.base,
          packageAmount: baseQuantity.amount,
          packageLabel: 'embalagem informada por você',
          packagePrice: prices[key] ?? 0,
          priceKey: key,
          known: false
        });
      }
    }
    return items;
  }

  function extractJsonLdRecipe(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const scripts = doc.querySelectorAll('script[type="application/ld+json"]');
    for (const script of scripts) {
      try {
        const data = JSON.parse(script.textContent);
        const candidates = Array.isArray(data) ? data : [data, ...(data['@graph'] || [])];
        for (const candidate of candidates) {
          const types = [].concat(candidate['@type'] || []);
          if (types.includes('Recipe') && candidate.recipeIngredient) {
            const lines = [candidate.name || 'Receita', ...candidate.recipeIngredient];
            if (candidate.recipeYield) lines.push(`Rendimento: ${[].concat(candidate.recipeYield).join(', ')}`);
            return lines.join('\n');
          }
        }
      } catch { /* tenta o próximo bloco */ }
    }
    return null;
  }

  async function extractFromLink() {
    const url = $('recipe-link').value.trim();
    const status = $('link-status');
    if (!url) {
      status.textContent = 'Cole o link da receita ou use o texto da receita abaixo.';
      return;
    }
    status.textContent = 'Tentando ler a página da receita…';
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const html = await response.text();
      const recipe = extractJsonLdRecipe(html);
      if (!recipe) throw new Error('sem dados estruturados');
      $('recipe-text').value = recipe;
      status.textContent = 'Receita extraída do link. Confira os ingredientes e calcule.';
      analyzeRecipe();
    } catch {
      status.textContent = 'Não consegui ler esse link direto do navegador, o que é comum por bloqueio do site. Cole o texto da receita abaixo que eu calculo do mesmo jeito.';
    }
  }

  function numberValue(id) {
    return Number(String($(id).value).replace(',', '.')) || 0;
  }

  function equipmentOptions() {
    return [...document.querySelectorAll('[data-equipment]')].map((row) => ({
      type: row.dataset.type,
      powerKw: Number(row.dataset.powerKw || 0),
      consumptionKgPerHour: Number(row.dataset.gasKgHour || 0),
      minutes: Number(row.querySelector('input').value) || 0
    }));
  }

  function renderItems(result) {
    const body = $('items-body');
    body.innerHTML = '';
    result.items.forEach((item, index) => {
      const row = document.createElement('tr');
      row.innerHTML = `
        <td><strong></strong><small></small></td>
        <td>${formatAmount(item.amount, item.base)}</td>
        <td>${item.packages} × ${item.packageLabel}</td>
        <td><input type="number" min="0" step="0.01" value="${item.packagePrice}" aria-label="Preço da embalagem de ${item.name}"></td>
        <td>${formatMoney(item.investment)}</td>
        <td>${formatAmount(item.leftoverAmount, item.base)}<small>${formatMoney(item.leftoverValue)}</small></td>
        <td>${formatMoney(item.consumedCost)}</td>`;
      row.querySelector('strong').textContent = item.name;
      row.querySelector('small').textContent = item.known ? item.raw : `${item.raw} — preço não encontrado, informe o valor`;
      row.querySelector('input').addEventListener('change', (event) => {
        const price = Number(event.target.value) || 0;
        currentItems[index].packagePrice = price;
        savePrice(currentItems[index].priceKey, price);
        calculateAndRender();
      });
      body.appendChild(row);
    });
  }

  function calculateAndRender() {
    if (!currentItems.length) return;
    const result = calculateCost(currentItems, {
      laborMinutes: numberValue('labor-minutes'),
      laborRate: numberValue('labor-rate'),
      energyTariff: numberValue('energy-tariff'),
      gasBottlePrice: numberValue('gas-bottle-price'),
      packagingCost: numberValue('packaging-cost'),
      otherCost: numberValue('other-cost'),
      margin: numberValue('margin') / 100,
      yieldUnits: numberValue('yield-units'),
      equipment: equipmentOptions()
    });
    renderItems(result);
    $('results').hidden = false;
    $('investment').textContent = formatMoney(result.investment);
    $('total-cost').textContent = formatMoney(result.totalCost);
    $('sale-price').textContent = formatMoney(result.salePrice);
    $('price-per-unit').textContent = result.pricePerUnit === null ? 'informe o rendimento' : formatMoney(result.pricePerUnit);
    $('profit').textContent = formatMoney(result.profit);
    $('leftover-value').textContent = formatMoney(result.leftoverValue);
    $('breakdown').innerHTML = [
      ['Ingredientes consumidos', result.ingredientsCost],
      ['Mão de obra', result.laborCost],
      ['Energia elétrica', result.energyCost],
      ['Gás', result.gasCost],
      ['Embalagem', result.packagingCost],
      ['Outros custos', result.otherCost]
    ].map(([label, value]) => `<li><span>${label}</span><strong>${formatMoney(value)}</strong></li>`).join('');
    const city = $('city').value.trim();
    const uf = $('uf').value;
    $('result-note').textContent =
      `Estimativa para ${city ? `${city} - ` : ''}${uf}, com preços médios de referência de ${PRICE_BASE_DATE} ajustados pela região. ` +
      `Tempo ativo de ${numberValue('labor-minutes')} min e ${result.equipmentMinutes} min de equipamentos. ` +
      `Margem líquida de ${(result.margin * 100).toLocaleString('pt-BR')}% sobre o preço de venda. Confira e ajuste os preços na tabela antes de precificar.`;
    window.__lastResult = result;
  }

  function analyzeRecipe() {
    const text = $('recipe-text').value;
    const fromHtml = text.includes('<') ? extractJsonLdRecipe(text) : null;
    currentItems = parseRecipeText(fromHtml || text);
    if (!currentItems.length) {
      $('link-status').textContent = 'Não encontrei ingredientes com quantidades nesse texto. Cole um ingrediente por linha, por exemplo: 2 xícaras de farinha de trigo.';
      $('results').hidden = true;
      return;
    }
    $('link-status').textContent = `${currentItems.length} ingredientes identificados. Confira quantidades e preços na tabela.`;
    calculateAndRender();
    $('results').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  document.addEventListener('DOMContentLoaded', () => {
    $('recipe-text').value = SAMPLE_RECIPE;
    $('extract-link').addEventListener('click', extractFromLink);
    $('analyze').addEventListener('click', analyzeRecipe);
    $('sample').addEventListener('click', () => {
      $('recipe-text').value = SAMPLE_RECIPE;
      analyzeRecipe();
    });
    $('print').addEventListener('click', () => window.print());
    for (const id of ['labor-minutes', 'labor-rate', 'energy-tariff', 'gas-bottle-price', 'packaging-cost', 'other-cost', 'margin', 'yield-units']) {
      $(id).addEventListener('change', calculateAndRender);
    }
    document.querySelectorAll('[data-equipment] input').forEach((input) => {
      input.addEventListener('change', calculateAndRender);
    });
    analyzeRecipe();
  });
}
