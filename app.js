'use strict';
/* Parser de ingredientes em português: primeira versão gerada pelo DeepSeek flash,
   revisada e corrigida por Muse (colher de chá no singular e unidade).
   Correções de execução: XSS, bases diferentes, agrupamento, scroll,
   correspondência por palavra inteira, parser (frações, dúzia, bandeja,
   colher de café, milhar BR), UF, validação, timeout de fetch, localStorage,
   input debounce e remoção de window.__lastResult. */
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

  // fração ascii: "1/2" (validada contra mais dígitos: só aceita se não for decimal colado)
  m = s.match(/^(\d+)\s*\/\s*(\d+)/);
  if (m) {
    const den = parseInt(m[2], 10);
    if (den !== 0) {
      return { value: parseInt(m[1], 10) / den, rest: s.slice(m[0].length).replace(/^\s+/, '') };
    }
  }

  // separador de milhar brasileiro antes do decimal: "1.000" / "2.500"
  m = s.match(/^(\d{1,3}(?:\.\d{3})+)(?![\d.,])/);
  if (m) {
    const value = parseInt(m[1].replace(/\./g, ''), 10);
    return { value: value, rest: s.slice(m[0].length).replace(/^\s+/, '') };
  }

  // decimal com vírgula: "1,5"
  m = s.match(/^(\d+)[,](\d+)/);
  if (m) {
    const value = parseFloat(m[1] + '.' + m[2]);
    return { value: value, rest: s.slice(m[0].length).replace(/^\s+/, '') };
  }

  // decimal com ponto: "1.5" (mas só se não for milhar — já tratado acima)
  m = s.match(/^(\d+)[.](\d+)/);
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
    { re: /^(colher(?:es)?\s*(?:de\s+|\(\s*)caf[eé]\s*\)?\s*(?:rasas?|cheias?|bem\s+cheias?)?)/i, unit: 'colher_cafe' },
    { re: /^(colher(?:es)?\s*(?:de\s+|\(\s*)sopa\s*\)?\s*(?:rasas?|cheias?|bem\s+cheias?)?)/i, unit: 'colher_sopa' },
    { re: /^(colher(?:es)?\s*(?:de\s+|\(\s*)ch[aá]\s*\)?\s*(?:rasas?|cheias?|bem\s+cheias?)?)/i, unit: 'colher_cha' },
    { re: /^(colher(?:es)?\s*(?:de\s+|\(\s*)sobremesa\s*\)?\s*(?:rasas?|cheias?|bem\s+cheias?)?)/i, unit: 'colher_sobremesa' },
    { re: /^(colher(?:es)?)(?=\s+de\s)/i, unit: 'colher_sopa' },
    { re: /^(copos?)\b/i, unit: 'copo' },
    { re: /^(unidades?|un)\b\.?/i, unit: 'unidade' },
    { re: /^(pitadas?)\b/i, unit: 'pitada' },
    { re: /^(dentes?)\b/i, unit: 'dente' },
    { re: /^(latas?)\b/i, unit: 'lata' },
    { re: /^(pacotes?|pacotinhos?)\b/i, unit: 'pacote' },
    { re: /^(caixas?|caixinhas?)\b/i, unit: 'caixa' },
    { re: /^(fatias?)\b/i, unit: 'fatia' },
    { re: /^(folhas?)\b/i, unit: 'folha' },
    { re: /^(d[uú]zias?)\b/i, unit: 'duzia' },
    { re: /^(bandejas?)\b/i, unit: 'bandeja' }
  ];

  let unit = null;
  if (quantity !== null) {
    rest = rest.replace(/^de\s+/i, '');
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

  const name = rest.replace(/\s+/g, ' ').trim();

  return { raw: raw, quantity: quantity, unit: unit, name: name };
}

/* Peso médio por unidade para hortifruti vendido em kg, mas pedido em unidade. */
const UNIT_WEIGHTS_G = {
  'cenoura': 120,
  'cebola': 150,
  'banana': 120,
  'tomate': 150,
  'batata': 150,
  'limao': 60
};

function toBaseQuantity(quantity, unit, ingredientName) {
  if (quantity === null || quantity === undefined || isNaN(quantity)) {
    return { amount: null, base: null };
  }
  const q = Math.max(0, Number(quantity));
  const name = (ingredientName || '').toLowerCase();
  const normName = normalizeText(name);

  const volumeToMl = {
    xicara: 240,
    colher_sopa: 15,
    colher_cha: 5,
    colher_cafe: 2.5,
    colher_sobremesa: 10,
    copo: 200
  };

  const dryGramsPerCup = [
    { keys: ['farinha de trigo', 'farinha'], g: 120 },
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
    { keys: ['chocolate granulado', 'granulado'], g: 160 },
    { keys: ['amido de milho', 'maisena'], g: 120 },
    { keys: ['fuba', 'fubá'], g: 150 }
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

  if (unit === 'duzia') return { amount: q * 12, base: 'un' };
  if (unit === 'bandeja') return { amount: q * 12, base: 'un' };

  if (unit === 'lata' || unit === 'pacote' || unit === 'caixa' ||
      unit === 'fatia' || unit === 'folha' || unit === 'unidade') {
    return { amount: q, base: 'un' };
  }

  if (unit === null || unit === undefined) {
    // unidade avulsa: converte hortifruti vendido em kg pelo peso médio
    for (const key of Object.keys(UNIT_WEIGHTS_G)) {
      if (normName.indexOf(key) !== -1) {
        const grams = q * UNIT_WEIGHTS_G[key];
        return { amount: grams, base: 'g' };
      }
    }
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
/* packageAmount está na mesma base do consumo: g, ml ou un.
   convertedFromKg/convertedFromUnit: quando o item é vendido em kg mas pedido
   em unidade, guardamos o peso médio (g) para o packageAmount ser em g. */
const INGREDIENT_DB = [
  /* --- específicos antes dos genéricos --- */
  { keys: ['leite de coco'], label: 'Leite de coco', packageAmount: 200, base: 'ml', packageLabel: 'garrafa de 200 ml', price: 6.49 },
  { keys: ['leite condensado'], label: 'Leite condensado', packageAmount: 395, base: 'g', packageLabel: 'lata de 395 g', price: 6.99 },
  { keys: ['creme de leite'], label: 'Creme de leite', packageAmount: 200, base: 'g', packageLabel: 'caixa de 200 g', price: 3.99 },
  { keys: ['leite em po', 'leite em pó'], label: 'Leite em pó', packageAmount: 400, base: 'g', packageLabel: 'pacote de 400 g', price: 16.99 },
  { keys: ['doce de leite'], label: 'Doce de leite', packageAmount: 400, base: 'g', packageLabel: 'pote de 400 g', price: 12.99 },
  { keys: ['leite'], label: 'Leite', packageAmount: 1000, base: 'ml', packageLabel: 'caixa de 1 litro', price: 5.49 },
  { keys: ['fermento biologico seco', 'fermento biológico seco'], label: 'Fermento biológico seco', packageAmount: 10, base: 'g', packageLabel: 'pacote de 10 g', price: 1.99 },
  { keys: ['fermento quimico', 'fermento químico', 'fermento em po', 'fermento em pó', 'fermento'], label: 'Fermento químico', packageAmount: 100, base: 'g', packageLabel: 'pote de 100 g', price: 6.49 },
  { keys: ['queijo minas'], label: 'Queijo minas', packageAmount: 500, base: 'g', packageLabel: 'peça de 500 g', price: 24.95 },
  { keys: ['queijo parmesao', 'queijo parmesão'], label: 'Queijo parmesão', packageAmount: 100, base: 'g', packageLabel: 'pacote de 100 g', price: 12.99 },
  { keys: ['queijo mussarela', 'mussarela'], label: 'Queijo mussarela', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 24.95 },
  { keys: ['queijo'], label: 'Queijo mussarela', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 24.95 },
  { keys: ['polvilho azedo', 'polvilho doce', 'polvilho'], label: 'Polvilho', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 6.99 },
  { keys: ['chocolate granulado', 'granulado'], label: 'Chocolate granulado', packageAmount: 150, base: 'g', packageLabel: 'pacote de 150 g', price: 7.99 },
  { keys: ['chocolate em po', 'chocolate em pó'], label: 'Chocolate em pó', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 16.99 },
  { keys: ['cacau'], label: 'Cacau em pó', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 24.99 },
  { keys: ['pimenta-do-reino', 'pimenta do reino'], label: 'Pimenta-do-reino', packageAmount: 50, base: 'g', packageLabel: 'pacote de 50 g', price: 6.99 },
  { keys: ['farinha de rosca'], label: 'Farinha de rosca', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 8.99 },
  { keys: ['farinha de mandioca'], label: 'Farinha de mandioca', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 7.99 },
  { keys: ['farinha de amendoas', 'farinha de amêndoas'], label: 'Farinha de amêndoas', packageAmount: 200, base: 'g', packageLabel: 'pacote de 200 g', price: 24.99 },
  { keys: ['farinha de trigo', 'farinha'], label: 'Farinha de trigo', packageAmount: 1000, base: 'g', packageLabel: 'pacote de 1 kg', price: 5.49 },
  { keys: ['amido de milho', 'maisena'], label: 'Amido de milho', packageAmount: 200, base: 'g', packageLabel: 'pacote de 200 g', price: 5.99 },
  { keys: ['fuba', 'fubá'], label: 'Fubá', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 6.49 },
  { keys: ['mel'], label: 'Mel', packageAmount: 500, base: 'g', packageLabel: 'pote de 500 g', price: 24.99 },
  { keys: ['atum em lata', 'atum'], label: 'Atum em lata', packageAmount: 170, base: 'g', packageLabel: 'lata de 170 g', price: 8.99 },
  { keys: ['sardinha em lata', 'sardinha'], label: 'Sardinha em lata', packageAmount: 125, base: 'g', packageLabel: 'lata de 125 g', price: 5.99 },
  { keys: ['oleo de coco', 'óleo de coco'], label: 'Óleo de coco', packageAmount: 200, base: 'ml', packageLabel: 'frasco de 200 ml', price: 19.99 },
  { keys: ['extrato de tomate'], label: 'Extrato de tomate', packageAmount: 340, base: 'g', packageLabel: 'sachê de 340 g', price: 5.49 },
  { keys: ['molho de tomate'], label: 'Molho de tomate', packageAmount: 340, base: 'g', packageLabel: 'sachê de 340 g', price: 4.49 },
  { keys: ['tomate'], label: 'Tomate', packageAmount: 1000, base: 'g', packageLabel: '1 kg', price: 8.99 },
  { keys: ['batata-doce', 'batata doce'], label: 'Batata-doce', packageAmount: 1000, base: 'g', packageLabel: '1 kg', price: 6.99 },
  { keys: ['batata'], label: 'Batata', packageAmount: 1000, base: 'g', packageLabel: '1 kg', price: 6.49 },
  { keys: ['salsinha'], label: 'Salsinha', packageAmount: 80, base: 'g', packageLabel: 'maço de 80 g', price: 3.99 },
  { keys: ['bolacha maisena', 'biscoito maisena', 'bolacha maizena', 'biscoito maizena'], label: 'Bolacha maisena', packageAmount: 400, base: 'g', packageLabel: 'pacote de 400 g', price: 6.49 },
  { keys: ['gema'], label: 'Gema de ovo', packageAmount: 12, base: 'un', packageLabel: 'dúzia de ovos', price: 11.75 },
  { keys: ['clara'], label: 'Clara de ovo', packageAmount: 12, base: 'un', packageLabel: 'dúzia de ovos', price: 11.75 },
  { keys: ['cheiro-verde', 'cheiro verde'], label: 'Cheiro-verde', packageAmount: 80, base: 'g', packageLabel: 'maço de 80 g', price: 3.99 },
  { keys: ['louro'], label: 'Louro', packageAmount: 10, base: 'g', packageLabel: 'pacote de 10 g', price: 4.49 },
  { keys: ['alecrim'], label: 'Alecrim', packageAmount: 30, base: 'g', packageLabel: 'pacote de 30 g', price: 4.99 },
  { keys: ['sal'], label: 'Sal', packageAmount: 1000, base: 'g', packageLabel: 'pacote de 1 kg', price: 2.99 },
  { keys: ['acucar', 'açúcar'], label: 'Açúcar', packageAmount: 1000, base: 'g', packageLabel: 'pacote de 1 kg', price: 4.79 },
  { keys: ['arroz'], label: 'Arroz', packageAmount: 5000, base: 'g', packageLabel: 'pacote de 5 kg', price: 24.9 },
  { keys: ['feijao', 'feijão'], label: 'Feijão', packageAmount: 1000, base: 'g', packageLabel: 'pacote de 1 kg', price: 8.49 },
  { keys: ['oleo', 'óleo'], label: 'Óleo', packageAmount: 900, base: 'ml', packageLabel: 'garrafa de 900 ml', price: 7.99 },
  { keys: ['azeite'], label: 'Azeite', packageAmount: 500, base: 'ml', packageLabel: 'garrafa de 500 ml', price: 29.99 },
  { keys: ['ovo', 'ovos'], label: 'Ovos', packageAmount: 12, base: 'un', packageLabel: 'dúzia', price: 11.99 },
  { keys: ['manteiga'], label: 'Manteiga', packageAmount: 200, base: 'g', packageLabel: 'tablete de 200 g', price: 11.99 },
  { keys: ['margarina'], label: 'Margarina', packageAmount: 500, base: 'g', packageLabel: 'pote de 500 g', price: 8.99 },
  { keys: ['aveia'], label: 'Aveia', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 7.99 },
  { keys: ['cafe', 'café'], label: 'Café', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 19.99 },
  { keys: ['coco ralado'], label: 'Coco ralado', packageAmount: 100, base: 'g', packageLabel: 'pacote de 100 g', price: 5.99 },
  { keys: ['canela'], label: 'Canela', packageAmount: 50, base: 'g', packageLabel: 'pacote de 50 g', price: 6.99 },
  { keys: ['baunilha'], label: 'Essência de baunilha', packageAmount: 30, base: 'ml', packageLabel: 'frasco de 30 ml', price: 7.99 },
  { keys: ['presunto'], label: 'Presunto', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 19.95 },
  { keys: ['frango'], label: 'Frango', packageAmount: 1000, base: 'g', packageLabel: '1 kg', price: 18.99 },
  { keys: ['carne moida', 'carne moída', 'patinho'], label: 'Carne moída', packageAmount: 1000, base: 'g', packageLabel: '1 kg', price: 39.9 },
  { keys: ['cebola'], label: 'Cebola', packageAmount: 1000, base: 'g', packageLabel: '1 kg', price: 6.99 },
  { keys: ['alho'], label: 'Alho', packageAmount: 200, base: 'g', packageLabel: 'pacote de 200 g', price: 7.99 },
  { keys: ['cenoura'], label: 'Cenoura', packageAmount: 1000, base: 'g', packageLabel: '1 kg', price: 7.99 },
  { keys: ['banana'], label: 'Banana', packageAmount: 1000, base: 'g', packageLabel: '1 kg', price: 6.99 },
  { keys: ['limao', 'limão'], label: 'Limão', packageAmount: 1000, base: 'g', packageLabel: '1 kg', price: 7.99 },
  { keys: ['macarrao', 'macarrão', 'espaguete'], label: 'Macarrão', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 5.99 },
  { keys: ['milho'], label: 'Milho em conserva', packageAmount: 170, base: 'g', packageLabel: 'lata de 170 g', price: 4.99 },
  { keys: ['ervilha'], label: 'Ervilha em conserva', packageAmount: 170, base: 'g', packageLabel: 'lata de 170 g', price: 4.99 },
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

/* Casamento por palavra inteira; mais específico (maior chave) vence. */
function findIngredient(name) {
  const normalized = normalizeText(name);
  if (!normalized) return null;
  const padded = ' ' + normalized + ' ';
  let best = null;
  let bestLength = 0;
  for (const item of INGREDIENT_DB) {
    for (const key of item.keys) {
      const nk = normalizeText(key);
      if (!nk) continue;
      const variants = [nk, nk + 's', nk + 'es'];
      if (nk.endsWith('ao')) variants.push(nk.slice(0, -2) + 'oes');
      const matched = variants.some(v =>
        padded.indexOf(' ' + v + ' ') !== -1 ||
        padded.indexOf(' ' + v + ',') !== -1 ||
        padded.indexOf(' ' + v + '.') !== -1 ||
        padded.endsWith(' ' + v));
      if (matched && nk.length > bestLength) {
        best = item;
        bestLength = nk.length;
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
  const amount = Math.max(0, Number(item.amount) || 0);
  const packageAmount = Math.max(0, Number(item.packageAmount) || 0);
  const packagePrice = Math.max(0, Number(item.packagePrice) || 0);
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
  const laborCost = Math.max(0, Number(options.laborMinutes) || 0) / 60 * Math.max(0, Number(options.laborRate) || 0);
  let energyCost = 0;
  let gasCost = 0;
  let equipmentMinutes = 0;
  for (const equipment of options.equipment || []) {
    const minutes = Math.max(0, Number(equipment.minutes) || 0);
    equipmentMinutes += minutes;
    if (equipment.type === 'gas') {
      const gasKg = Math.max(0, Number(equipment.consumptionKgPerHour) || 0) * minutes / 60;
      gasCost += gasKg * (Math.max(0, Number(options.gasBottlePrice) || 0) / 13);
    } else {
      const kwh = Math.max(0, Number(equipment.powerKw) || 0) * minutes / 60;
      energyCost += kwh * Math.max(0, Number(options.energyTariff) || 0);
    }
  }
  const packagingCost = Math.max(0, Number(options.packagingCost) || 0);
  const otherCost = Math.max(0, Number(options.otherCost) || 0);
  const totalCost = ingredientsCost + laborCost + energyCost + gasCost + packagingCost + otherCost;
  const margin = Math.min(0.95, Math.max(0, Number(options.margin) || 0));
  const salePrice = margin < 1 ? totalCost / (1 - margin) : totalCost;
  const profit = salePrice - totalCost;
  const yieldUnits = Math.max(0, Number(options.yieldUnits) || 0);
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

function escapeHtml(text) {
  return String(text == null ? '' : text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* Resolve packageAmount/base de um ingrediente conhecido contra a base pedida.
   Se o conhecido está em 'g' e o pedido em 'un' (ou vice-versa), tenta converter
   usando o peso da embalagem ou o peso médio por unidade. */
function resolveKnownPackage(known, baseQuantity, parsed) {
  if (known.base === baseQuantity.base) {
    return {
      base: known.base,
      packageAmount: known.packageAmount,
      packageLabel: known.packageLabel
    };
  }
  // Embalagem pedida por lata/pacote/caixa de item vendido em g/ml:
  // 1 lata de leite condensado = 395 g, 1 pacote de bolacha = 400 g etc.
  const packageUnits = ['lata', 'pacote', 'caixa'];
  if (baseQuantity.base === 'un' && parsed && packageUnits.includes(parsed.unit) &&
      (known.base === 'g' || known.base === 'ml')) {
    let factor = known.packageAmount;
    // "1 lata de leite de vaca (medida da lata de leite condensado)" = 395 ml, nao 1 litro.
    if (known.label === 'Leite' && parsed.unit === 'lata') factor = 395;
    return {
      base: known.base,
      packageAmount: known.packageAmount,
      packageLabel: known.packageLabel,
      convertUnToG: factor
    };
  }
  // Volume de item vendido em gramas e vice-versa, densidade aproximada 1 g/ml
  // apenas para itens cremosos/liquidos conhecidos.
  if ((known.base === 'g' && baseQuantity.base === 'ml') ||
      (known.base === 'ml' && baseQuantity.base === 'g')) {
    return {
      base: known.base,
      packageAmount: known.packageAmount,
      packageLabel: known.packageLabel,
      convertUnToG: 1
    };
  }
  // Hortifruti vendido em kg mas pedido em unidade: converte unidade pelo peso médio.
  if (known.base === 'g' && baseQuantity.base === 'un') {
    const nk = normalizeText(known.label);
    for (const key of Object.keys(UNIT_WEIGHTS_G)) {
      if (nk.indexOf(key) !== -1) {
        return {
          base: 'g',
          packageAmount: known.packageAmount,
          packageLabel: known.packageLabel,
          convertUnToG: UNIT_WEIGHTS_G[key]
        };
      }
    }
  }
  return null;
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
    formatAmount,
    escapeHtml,
    normalizeText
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
  let editedPrices = {};

  function safeGetItem(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function safeSetItem(key, value) {
    try { localStorage.setItem(key, value); } catch { /* falha não impede recalcular */ }
  }

  function savedPrices() {
    try {
      const raw = safeGetItem('precos-receita');
      return raw ? JSON.parse(raw) : {};
    } catch { return {}; }
  }

  function savePrice(key, price) {
    editedPrices[key] = price;
    const prices = savedPrices();
    prices[key] = price;
    safeSetItem('precos-receita', JSON.stringify(prices));
  }

  function isModeLine(line) {
    if (/^(ingredientes|modo de preparo|preparo|rendimento|tempo)\b/i.test(line)) return true;
    if (/^\d+\s*(minutos?|min|horas?|graus)/i.test(line)) return true;
    if (/^forno\s+a\s+\d+/i.test(line)) return true;
    return false;
  }

  function recipeLines(text) {
    const lines = [];
    const ignored = [];
    const rawLines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    for (const line of rawLines) {
      if (isModeLine(line)) { ignored.push(line); continue; }
      // linha só com vírgulas separando vários ingredientes que começam com quantidade
      if (line.indexOf(',') !== -1 && !/^\s*\d+\s*,\s*\d+/.test(line)) {
        const parts = line.split(/\s*,\s*/).filter(Boolean);
        const allQuantStart = parts.length > 1 && parts.every((p) => /^[\d½¼¾⅓⅔⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚]/.test(p));
        if (allQuantStart) {
          for (const p of parts) lines.push(p);
          continue;
        }
      }
      lines.push(line);
    }
    return { lines, ignored };
  }

  function parseRecipeText(text) {
    const uf = $('uf').value;
    const prices = savedPrices();
    const grouped = new Map();
    const { lines, ignored } = recipeLines(text);
    for (const line of lines) {
      const parsed = parseIngredientLine(line);
      if (parsed.quantity === null || !parsed.name) continue;
      const baseQuantity = toBaseQuantity(parsed.quantity, parsed.unit, parsed.name);
      if (!baseQuantity || baseQuantity.amount === null) continue;

      const known = findIngredient(parsed.name);
      let entry;
      if (known) {
        const resolved = resolveKnownPackage(known, baseQuantity, parsed);
        if (resolved && (known.base === baseQuantity.base || resolved.convertUnToG)) {
          let amount = baseQuantity.amount;
          if (resolved.convertUnToG) {
            amount = baseQuantity.amount * resolved.convertUnToG;
          }
          const priceKey = normalizeText(known.label);
          entry = {
            name: known.label,
            raw: line,
            amount: amount,
            base: resolved.base,
            packageAmount: resolved.packageAmount,
            packageLabel: resolved.packageLabel,
            packagePrice: prices[priceKey] ?? estimatePrice(known, uf),
            priceKey: priceKey,
            known: true
          };
        }
      }
      if (!entry) {
        const priceKey = normalizeText(parsed.name);
        entry = {
          name: parsed.name,
          raw: line,
          amount: baseQuantity.amount,
          base: baseQuantity.base,
          packageAmount: baseQuantity.amount,
          packageLabel: 'embalagem informada por você',
          packagePrice: prices[priceKey] ?? 0,
          priceKey: priceKey,
          known: false
        };
      }
      // agrupa por chave canônica + base
      const groupKey = entry.priceKey + '|' + entry.base;
      if (grouped.has(groupKey)) {
        const existing = grouped.get(groupKey);
        existing.amount += entry.amount;
        existing.raw = existing.raw + '; ' + entry.raw;
      } else {
        grouped.set(groupKey, entry);
      }
    }
    return { items: [...grouped.values()], ignoredCount: ignored.length };
  }

  function extractJsonLdRecipe(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const scripts = doc.querySelectorAll('script[type="application/ld+json"]');
    for (const script of scripts) {
      try {
        const data = JSON.parse(script.textContent);
        if (data == null) continue;
        const candidates = Array.isArray(data)
          ? data
          : [data].concat(Array.isArray(data['@graph']) ? data['@graph'] : []);
        for (const candidate of candidates) {
          if (!candidate || typeof candidate !== 'object') continue;
          const types = [].concat(candidate['@type'] || []);
          if (types.includes('Recipe') && candidate.recipeIngredient) {
            const ing = candidate.recipeIngredient;
            const list = Array.isArray(ing) ? ing : [ing];
            const lines = [candidate.name || 'Receita'].concat(list.filter((x) => typeof x === 'string'));
            if (candidate.recipeYield) lines.push(`Rendimento: ${[].concat(candidate.recipeYield).join(', ')}`);
            return lines.join('\n');
          }
        }
      } catch { /* tenta o próximo bloco */ }
    }
    return null;
  }

  function extractRecipeFromHtml(html) {
    const fromJsonLd = extractJsonLdRecipe(html);
    if (fromJsonLd) return fromJsonLd;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const nodes = doc.querySelectorAll('[itemprop="recipeIngredient"], .recipe-ingredients li, .ingredients li, [class*="ingredient"] li');
    const lines = [...nodes].map((n) => n.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const unique = [...new Set(lines)].filter((line) => /\d|uma?\b|meia?\b/i.test(line));
    if (unique.length >= 2) {
      const title = (doc.querySelector('h1') || {}).textContent || 'Receita';
      return [title.trim()].concat(unique).join('\n');
    }
    return null;
  }

  function extractRecipeFromMarkdown(text) {
    const lines = text.split('\n').map((l) => l.replace(/!\[[^\]]*\]\([^)]*\)/g, '').trim());
    const start = lines.findIndex((l) => /^#{1,3}\s*ingredientes/i.test(l));
    if (start === -1) return null;
    const collected = [];
    for (let i = start + 1; i < lines.length; i++) {
      const line = lines[i];
      if (/^#{1,3}\s/.test(line) && !/^#{3}\s/.test(line)) break;
      if (/modo de preparo|utens[ií]lios/i.test(line)) break;
      const clean = line.replace(/^[-*•]\s*/, '').trim();
      if (clean && !/^#{3}/.test(clean)) collected.push(clean);
    }
    const ingredients = collected.filter((line) => /^(\d|uma?\b|meia?\b|tr[eê]s\b|duas?\b)/i.test(line));
    return ingredients.length >= 2 ? ingredients.join('\n') : null;
  }

  async function fetchText(url, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.text();
    } finally {
      clearTimeout(timer);
    }
  }


  let chaptersUnlocked = false;
  function showCookLoader() { const el = $('cook-loader'); if (el) { el.hidden = false; setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60); } }
  function hideCookLoader() { const el = $('cook-loader'); if (el) el.hidden = true; }
  function unlockChapters(scrollToId) {
    const ch2 = $('chapter-two');
    const results = $('results');
    if (!chaptersUnlocked) {
      chaptersUnlocked = true;
      if (ch2) {
        ch2.classList.remove('is-locked');
        ch2.classList.add('just-unlocked');
        ch2.removeAttribute('inert');
        ch2.removeAttribute('aria-disabled');
      }
      if (results && !results.hidden) results.classList.add('just-unlocked');
    }
    if (scrollToId) {
      const target = $(scrollToId);
      if (target) setTimeout(() => target.scrollIntoView({ behavior: 'smooth', block: 'start' }), 180);
    }
  }
  async function calculateWithLoader() {
    showCookLoader();
    await new Promise((resolve) => setTimeout(resolve, 800));
    hideCookLoader();
    analyzeRecipe({ scroll: false });
    if (!$('results').hidden) unlockChapters('results');
  }

  async function extractFromLink() {
    const url = $('recipe-link').value.trim();
    const status = $('link-status');
    if (!url) {
      status.textContent = 'Cole o link da receita ou use o texto da receita abaixo.';
      return;
    }
    let parsed;
    try {
      parsed = new URL(url);
      if (!/^https?:$/.test(parsed.protocol)) throw new Error('protocolo');
    } catch {
      status.textContent = 'Esse link não parece válido. Confira o endereço ou cole o texto da receita abaixo.';
      return;
    }
    status.textContent = 'Tentando ler a página da receita…';
    showCookLoader();
    // Sites como TudoGostoso bloqueiam a leitura direta de outro domínio (CORS).
    // Tentamos direto e depois por leitores públicos que devolvem a página com permissão de leitura.
    const encoded = encodeURIComponent(parsed.href);
    const attempts = [
      { url: parsed.href, parse: extractRecipeFromHtml },
      { url: `https://api.allorigins.win/raw?url=${encoded}`, parse: extractRecipeFromHtml },
      { url: `https://api.codetabs.com/v1/proxy?quest=${encoded}`, parse: extractRecipeFromHtml },
      { url: `https://corsproxy.io/?url=${encoded}`, parse: extractRecipeFromHtml },
      { url: `https://r.jina.ai/${parsed.href}`, parse: extractRecipeFromMarkdown }
    ];
    for (const attempt of attempts) {
      try {
        const text = await fetchText(attempt.url, 12000);
        const recipe = attempt.parse(text);
        if (recipe) {
          $('recipe-text').value = recipe;
          hideCookLoader();
          analyzeRecipe({ scroll: false });
          status.textContent = 'Receita extraída do link. Capítulo dois desbloqueado: ajuste tempo, equipamentos e margem.';
          unlockChapters('chapter-two');
          return;
        }
      } catch { /* tenta a próxima rota */ }
    }
    hideCookLoader();
    status.textContent = 'Não consegui ler esse link, o site bloqueou a leitura automática. Cole o texto da receita abaixo que eu calculo do mesmo jeito.';
  }

  function numberValue(id) {
    return Math.max(0, Number(String($(id).value).replace(',', '.')) || 0);
  }

  function equipmentOptions() {
    return [...document.querySelectorAll('[data-equipment]')].map((row) => ({
      type: row.dataset.type,
      powerKw: Math.max(0, Number(row.dataset.powerKw || 0)),
      consumptionKgPerHour: Math.max(0, Number(row.dataset.gasKgHour || 0)),
      minutes: Math.max(0, Number(row.querySelector('input').value) || 0)
    }));
  }

  function renderItems(result) {
    const body = $('items-body');
    body.innerHTML = '';
    result.items.forEach((item, index) => {
      const row = document.createElement('tr');
      const tdName = document.createElement('td');
      const strong = document.createElement('strong');
      strong.textContent = item.name;
      const small = document.createElement('small');
      small.textContent = item.known ? item.raw : `${item.raw} — preço não encontrado, informe o valor`;
      tdName.appendChild(strong);
      tdName.appendChild(small);

      const tdAmount = document.createElement('td');
      tdAmount.textContent = formatAmount(item.amount, item.base);

      const tdPkg = document.createElement('td');
      tdPkg.textContent = `${item.packages} × ${item.packageLabel}`;

      const tdPrice = document.createElement('td');
      const input = document.createElement('input');
      input.type = 'number';
      input.min = '0';
      input.step = '0.01';
      input.value = String(item.packagePrice);
      input.setAttribute('aria-label', `Preço da embalagem de ${item.name}`);
      input.addEventListener('change', (event) => {
        const price = Math.max(0, Number(event.target.value) || 0);
        currentItems[index].packagePrice = price;
        savePrice(currentItems[index].priceKey, price);
        calculateAndRender();
      });
      tdPrice.appendChild(input);

      const tdInvest = document.createElement('td');
      tdInvest.textContent = formatMoney(item.investment);

      const tdLeft = document.createElement('td');
      const leftSmall = document.createElement('small');
      leftSmall.textContent = formatMoney(item.leftoverValue);
      tdLeft.appendChild(document.createTextNode(formatAmount(item.leftoverAmount, item.base)));
      tdLeft.appendChild(leftSmall);

      const tdCost = document.createElement('td');
      tdCost.textContent = formatMoney(item.consumedCost);

      row.appendChild(tdName);
      row.appendChild(tdAmount);
      row.appendChild(tdPkg);
      row.appendChild(tdPrice);
      row.appendChild(tdInvest);
      row.appendChild(tdLeft);
      row.appendChild(tdCost);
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
    ].map(([label, value]) => `<li><span>${escapeHtml(label)}</span><strong>${escapeHtml(formatMoney(value))}</strong></li>`).join('');
    const city = $('city').value.trim();
    const uf = $('uf').value;
    $('result-note').textContent =
      `Estimativa para ${city ? `${city} - ` : ''}${uf}, com preços médios de referência de ${PRICE_BASE_DATE} ajustados pela região. ` +
      `Tempo ativo de ${numberValue('labor-minutes')} min e ${result.equipmentMinutes} min de equipamentos. ` +
      `Margem líquida de ${(result.margin * 100).toLocaleString('pt-BR')}% sobre o preço de venda. Confira e ajuste os preços na tabela antes de precificar.`;
  }

  function analyzeRecipe(opts) {
    const shouldScroll = !!(opts && opts.scroll);
    const text = $('recipe-text').value;
    const fromHtml = text.includes('<') ? extractJsonLdRecipe(text) : null;
    const parsed = parseRecipeText(fromHtml || text);
    currentItems = parsed.items;
    if (!currentItems.length) {
      $('link-status').textContent = 'Não encontrei ingredientes com quantidades nesse texto. Cole um ingrediente por linha, por exemplo: 2 xícaras de farinha de trigo.';
      $('results').hidden = true;
      return;
    }
    let status = `${currentItems.length} ingredientes identificados. Confira quantidades e preços na tabela.`;
    if (parsed.ignoredCount > 0) {
      status += ` ${parsed.ignoredCount} linha(s) de modo de preparo ignorada(s).`;
    }
    $('link-status').textContent = status;
    calculateAndRender();
    if (shouldScroll) {
      $('results').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function debounce(fn, ms) {
    let t = null;
    return function () {
      const args = arguments;
      clearTimeout(t);
      t = setTimeout(() => fn.apply(null, args), ms);
    };
  }

  document.addEventListener('DOMContentLoaded', () => {
    $('extract-link').addEventListener('click', extractFromLink);
    $('analyze').addEventListener('click', calculateWithLoader);
    $('sample').addEventListener('click', () => {
        analyzeRecipe({ scroll: true });
    });
    $('print').addEventListener('click', () => window.print());
    const sebraeClose = $('sebrae-close');
    if (sebraeClose) sebraeClose.addEventListener('click', () => { $('sebrae-balloon').hidden = true; });
    const recalc = debounce(calculateAndRender, 150);
    for (const id of ['labor-minutes', 'labor-rate', 'energy-tariff', 'gas-bottle-price', 'packaging-cost', 'other-cost', 'margin', 'yield-units']) {
      const el = $(id);
      if (!el) continue;
      el.addEventListener('change', calculateAndRender);
      el.addEventListener('input', recalc);
    }
    document.querySelectorAll('[data-equipment] input').forEach((input) => {
      input.addEventListener('change', calculateAndRender);
      input.addEventListener('input', recalc);
    });
    // UF muda: recalcula preços estimados preservando editados pela usuária.
    const ufEl = $('uf');
    if (ufEl) {
      const onUfChange = () => {
        for (const item of currentItems) {
          if (!item.known) continue;
          if (Object.prototype.hasOwnProperty.call(editedPrices, item.priceKey)) {
            // preço editado pela usuária: mantém
            item.packagePrice = editedPrices[item.priceKey];
            continue;
          }
          const known = findIngredient(item.name);
          if (known) {
            item.packagePrice = estimatePrice(known, ufEl.value);
          }
        }
        // também atualiza priceKeys salvos se UF mudar sem edição
        calculateAndRender();
      };
      ufEl.addEventListener('change', onUfChange);
      if ($('city')) $('city').addEventListener('input', () => calculateAndRender());
    }
  });
}