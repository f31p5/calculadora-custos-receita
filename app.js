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
  const uniFrac = { '¼': '.25', '½': '.5', '¾': '.75', '⅓': '.333', '⅔': '.667', '⅛': '.125' };
  s = s.replace(/^(\d+)\s*([¼½¾⅓⅔⅛])/, (m, a, f) => a + uniFrac[f]);
  s = s.replace(/^([¼½¾⅓⅔⅛])/, (m, f) => '0' + uniFrac[f]);
  s = s.replace(/^\s*(?:[-*•·–—]|\d+[.)])\s+/, '');

  if (/\ba gosto\b/i.test(s) && !parseQuantity(s)) {
    return { raw: raw, quantity: 1, unit: 'pitada', name: s.replace(/\s*a gosto\s*$/i, '').trim() };
  }
  s = s.replace(/^(\d+(?:[.,]\d+)?)\s*(?:-|a)\s*(\d+(?:[.,]\d+)?)(?=\s)/, (m,a,b) => String((parseFloat(a.replace(',','.'))+parseFloat(b.replace(',','.')))/2).replace('.',','));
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
    { re: /^(bandejas?)\b/i, unit: 'bandeja' },
    { re: /^(potes?)\b/i, unit: 'pacote' },
    { re: /^(vidros?)\b/i, unit: 'pacote' },
    { re: /^(envelopes?|sach[eê]s?)\b/i, unit: 'pacote' },
    { re: /^(tabletes?)\b/i, unit: 'pacote' },
    { re: /^(ma[cç]os?)\b/i, unit: 'pacote' },
    { re: /^(cabe[cç]as?)\b/i, unit: 'unidade' },
    { re: /^(garrafas?)\b/i, unit: 'pacote' },
    { re: /^(barras?)\b/i, unit: 'pacote' }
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
  'cenoura': 120, 'cebola': 150, 'banana': 120, 'tomate': 150,
  'batata': 150, 'limao': 60, 'pimentao': 150, 'abobrinha': 200,
  'berinjela': 250, 'maca': 150, 'abacaxi': 1200, 'laranja': 180,
  'mamao': 800, 'manga': 300, 'pera': 150, 'alho': 50,
  'beterraba': 150, 'chuchu': 300, 'pepino': 200, 'abobora': 1500,
  'melancia': 5000, 'melao': 1500, 'goiaba': 120, 'kiwi': 80,
  'pessego': 150, 'ameixa': 60, 'caqui': 150, 'maracuja': 100,
  'tangerina': 130, 'mexerica': 130, 'limao siciliano': 100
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

{ keys: ['pimentao'], label: 'Pimentão verde', packageAmount: 500, base: 'g', packageLabel: 'bandeja de 500 g', price: 5.99 },
{ keys: ['pimentao', 'vermelho'], label: 'Pimentão vermelho', packageAmount: 500, base: 'g', packageLabel: 'bandeja de 500 g', price: 8.99 },
{ keys: ['chocolate meio amargo'], label: 'Chocolate meio amargo', packageAmount: 200, base: 'g', packageLabel: 'barra de 200 g', price: 12.90 },
{ keys: ['chocolate ao leite'], label: 'Chocolate ao leite', packageAmount: 200, base: 'g', packageLabel: 'barra de 200 g', price: 11.90 },
{ keys: ['iogurte natural'], label: 'Iogurte natural', packageAmount: 1000, base: 'g', packageLabel: 'pote de 1 kg', price: 12.90 },
{ keys: ['requeijao'], label: 'Requeijão cremoso', packageAmount: 200, base: 'g', packageLabel: 'copo de 200 g', price: 8.90 },
{ keys: ['gelatina sem sabor'], label: 'Gelatina sem sabor', packageAmount: 24, base: 'g', packageLabel: 'caixa de 24 g (12 folhas)', price: 5.90 },
{ keys: ['gelatina', 'envelope'], label: 'Gelatina saborizada', packageAmount: 85, base: 'g', packageLabel: 'caixa de 85 g', price: 4.50 },
{ keys: ['mandioca'], label: 'Mandioca/aipim', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 6.99 },
{ keys: ['abobrinha'], label: 'Abobrinha verde', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 7.99 },
{ keys: ['berinjela'], label: 'Berinjela', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 8.99 },
{ keys: ['bacon'], label: 'Bacon em fatias', packageAmount: 300, base: 'g', packageLabel: 'pacote de 300 g', price: 19.90 },
{ keys: ['linguica calabresa'], label: 'Linguiça calabresa', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 18.90 },
{ keys: ['linguica toscana'], label: 'Linguiça toscana', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 17.90 },
{ keys: ['costelinha de porco'], label: 'Costelinha de porco', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 29.90 },
{ keys: ['camarao'], label: 'Camarão médio limpo', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 49.90 },
{ keys: ['couve'], label: 'Couve manteiga', packageAmount: 500, base: 'g', packageLabel: 'maço de 500 g', price: 6.99 },
{ keys: ['maca'], label: 'Maçã fuji', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 12.90 },
{ keys: ['abacaxi'], label: 'Abacaxi pérola', packageAmount: 1, base: 'un', packageLabel: 'unidade (~1,3 kg)', price: 9.99 },
{ keys: ['morango'], label: 'Morango', packageAmount: 300, base: 'g', packageLabel: 'bandeja de 300 g', price: 12.90 },
{ keys: ['chantilly'], label: 'Chantilly em pó', packageAmount: 200, base: 'g', packageLabel: 'caixa de 200 g', price: 9.90 },
{ keys: ['castanha de caju'], label: 'Castanha de caju', packageAmount: 200, base: 'g', packageLabel: 'pacote de 200 g', price: 19.90 },
{ keys: ['nozes'], label: 'Nozes sem casca', packageAmount: 200, base: 'g', packageLabel: 'pacote de 200 g', price: 24.90 },
{ keys: ['amendoim'], label: 'Amendoim torrado', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 9.90 },
{ keys: ['caldo de galinha'], label: 'Caldo de galinha em tablete', packageAmount: 60, base: 'g', packageLabel: 'caixa de 60 g (6 cubos)', price: 4.99 },
{ keys: ['caldo de carne'], label: 'Caldo de carne em tablete', packageAmount: 60, base: 'g', packageLabel: 'caixa de 60 g (6 cubos)', price: 4.99 },
{ keys: ['molho shoyu'], label: 'Molho shoyu', packageAmount: 500, base: 'ml', packageLabel: 'frasco de 500 ml', price: 12.90 },
{ keys: ['file de tilapia'], label: 'Filé de tilápia', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 34.90 },
{ keys: ['salmao'], label: 'Salmão em postas', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 79.90 },
{ keys: ['lombo suino'], label: 'Lombo suíno', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 24.90 },
{ keys: ['pernil'], label: 'Pernil suíno', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 21.90 },
{ keys: ['massa de pastel'], label: 'Massa de pastel', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 9.90 },
{ keys: ['massa folhada'], label: 'Massa folhada', packageAmount: 800, base: 'g', packageLabel: 'pacote de 800 g', price: 14.90 },
{ keys: ['cream cheese'], label: 'Cream cheese', packageAmount: 150, base: 'g', packageLabel: 'pote de 150 g', price: 9.90 },
{ keys: ['nata'], label: 'Nata', packageAmount: 300, base: 'g', packageLabel: 'pote de 300 g', price: 8.90 },
{ keys: ['acucar mascavo'], label: 'Açúcar mascavo', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 7.90 },
{ keys: ['acucar de confeiteiro'], label: 'Açúcar de confeiteiro', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 8.90 },
{ keys: ['acucar cristal'], label: 'Açúcar cristal', packageAmount: 1000, base: 'g', packageLabel: 'pacote de 1 kg', price: 5.49 },
{ keys: ['farinha de aveia'], label: 'Farinha de aveia', packageAmount: 200, base: 'g', packageLabel: 'pacote de 200 g', price: 9.90 },
{ keys: ['farinha integral'], label: 'Farinha de trigo integral', packageAmount: 1000, base: 'g', packageLabel: 'pacote de 1 kg', price: 8.90 },
{ keys: ['tapioca'], label: 'Goma de tapioca', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 9.90 },
{ keys: ['sagu'], label: 'Sagu', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 9.90 },
{ keys: ['canjica'], label: 'Canjica', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 7.90 },
{ keys: ['milho de pipoca'], label: 'Milho de pipoca', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 6.90 },
{ keys: ['lentilha'], label: 'Lentilha', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 8.90 },
{ keys: ['grao-de-bico'], label: 'Grão-de-bico', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 9.90 },
{ keys: ['ervilha seca'], label: 'Ervilha seca', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 8.90 },
{ keys: ['quinoa'], label: 'Quinoa em grãos', packageAmount: 200, base: 'g', packageLabel: 'pacote de 200 g', price: 13.90 },
{ keys: ['chia'], label: 'Chia', packageAmount: 200, base: 'g', packageLabel: 'pacote de 200 g', price: 12.90 },
{ keys: ['linhaca'], label: 'Linhaça dourada', packageAmount: 200, base: 'g', packageLabel: 'pacote de 200 g', price: 8.90 },
{ keys: ['gergelim'], label: 'Gergelim', packageAmount: 100, base: 'g', packageLabel: 'pacote de 100 g', price: 6.90 },
{ keys: ['uva-passa'], label: 'Uva-passa preta', packageAmount: 200, base: 'g', packageLabel: 'pacote de 200 g', price: 9.90 },
{ keys: ['ameixa seca'], label: 'Ameixa seca sem caroço', packageAmount: 200, base: 'g', packageLabel: 'pacote de 200 g', price: 14.90 },
{ keys: ['damasco'], label: 'Damasco seco', packageAmount: 200, base: 'g', packageLabel: 'pacote de 200 g', price: 16.90 },
{ keys: ['coco fresco'], label: 'Coco verde', packageAmount: 1, base: 'un', packageLabel: 'unidade', price: 6.99 },
{ keys: ['leite de amendoas'], label: 'Leite de amêndoas', packageAmount: 1000, base: 'ml', packageLabel: 'caixa de 1 L', price: 15.90 },
{ keys: ['vinagre'], label: 'Vinagre de álcool', packageAmount: 500, base: 'ml', packageLabel: 'frasco de 500 ml', price: 4.50 },
{ keys: ['molho ingles'], label: 'Molho inglês', packageAmount: 150, base: 'ml', packageLabel: 'frasco de 150 ml', price: 7.90 },
{ keys: ['mostarda'], label: 'Mostarda', packageAmount: 200, base: 'g', packageLabel: 'pote de 200 g', price: 6.90 },
{ keys: ['ketchup'], label: 'Ketchup', packageAmount: 340, base: 'g', packageLabel: 'frasco de 340 g', price: 7.90 },
{ keys: ['maionese'], label: 'Maionese', packageAmount: 500, base: 'g', packageLabel: 'pote de 500 g', price: 10.90 },
{ keys: ['bicarbonato'], label: 'Bicarbonato de sódio', packageAmount: 100, base: 'g', packageLabel: 'caixa de 100 g', price: 3.50 },
{ keys: ['cremor tartaro'], label: 'Cremor de tártaro', packageAmount: 100, base: 'g', packageLabel: 'pacote de 100 g', price: 12.90 },
{ keys: ['corante'], label: 'Corante alimentício', packageAmount: 30, base: 'ml', packageLabel: 'frasco de 30 ml', price: 4.50 },
{ keys: ['essencia', 'baunilha'], label: 'Essência de baunilha', packageAmount: 30, base: 'ml', packageLabel: 'frasco de 30 ml', price: 4.90 },
{ keys: ['rum'], label: 'Rum', packageAmount: 500, base: 'ml', packageLabel: 'garrafa de 500 ml', price: 39.90 },
{ keys: ['conhaque'], label: 'Conhaque', packageAmount: 500, base: 'ml', packageLabel: 'garrafa de 500 ml', price: 49.90 },
{ keys: ['vinho branco'], label: 'Vinho branco seco', packageAmount: 750, base: 'ml', packageLabel: 'garrafa de 750 ml', price: 29.90 },
{ keys: ['vinho tinto'], label: 'Vinho tinto seco', packageAmount: 750, base: 'ml', packageLabel: 'garrafa de 750 ml', price: 34.90 },
{ keys: ['cerveja'], label: 'Cerveja', packageAmount: 355, base: 'ml', packageLabel: 'lata de 355 ml', price: 4.50 },
{ keys: ['refrigerante guarana'], label: 'Refrigerante guaraná', packageAmount: 2000, base: 'ml', packageLabel: 'garrafa de 2 L', price: 9.90 },
{ keys: ['suco de laranja'], label: 'Suco de laranja', packageAmount: 1000, base: 'ml', packageLabel: 'garrafa de 1 L', price: 12.90 },
{ keys: ['polpa de fruta'], label: 'Polpa de fruta', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 9.90 },
{ keys: ['goiabada'], label: 'Goiabada cascão', packageAmount: 500, base: 'g', packageLabel: 'pote de 500 g', price: 12.90 },
{ keys: ['marmelada'], label: 'Marmelada', packageAmount: 500, base: 'g', packageLabel: 'pote de 500 g', price: 12.90 },
{ keys: ['geleia'], label: 'Geleia de frutas', packageAmount: 240, base: 'g', packageLabel: 'pote de 240 g', price: 9.90 },
{ keys: ['pasta de amendoim'], label: 'Pasta de amendoim', packageAmount: 400, base: 'g', packageLabel: 'pote de 400 g', price: 15.90 },
{ keys: ['nutella'], label: 'Creme de avelã', packageAmount: 350, base: 'g', packageLabel: 'pote de 350 g', price: 22.90 },
{ keys: ['creme de avela'], label: 'Creme de avelã', packageAmount: 350, base: 'g', packageLabel: 'pote de 350 g', price: 22.90 },
{ keys: ['pipoca', 'pronta'], label: 'Pipoca de micro-ondas', packageAmount: 100, base: 'g', packageLabel: 'caixa de 100 g', price: 5.90 },
{ keys: ['batata palha'], label: 'Batata palha', packageAmount: 160, base: 'g', packageLabel: 'pacote de 160 g', price: 8.90 },
{ keys: ['farofa pronta'], label: 'Farofa pronta', packageAmount: 250, base: 'g', packageLabel: 'pacote de 250 g', price: 6.90 },
{ keys: ['tempero pronto'], label: 'Tempero pronto', packageAmount: 100, base: 'g', packageLabel: 'pacote de 100 g', price: 5.90 },
{ keys: ['paprica'], label: 'Páprica defumada', packageAmount: 50, base: 'g', packageLabel: 'pacote de 50 g', price: 7.90 },
{ keys: ['curcuma'], label: 'Cúrcuma/açafrão-da-terra', packageAmount: 50, base: 'g', packageLabel: 'pacote de 50 g', price: 6.90 },
{ keys: ['acafrao'], label: 'Açafrão-da-terra', packageAmount: 50, base: 'g', packageLabel: 'pacote de 50 g', price: 6.90 },
{ keys: ['cominho'], label: 'Cominho em pó', packageAmount: 50, base: 'g', packageLabel: 'pacote de 50 g', price: 5.90 },
{ keys: ['noz-moscada'], label: 'Noz-moscada', packageAmount: 30, base: 'g', packageLabel: 'pacote de 30 g', price: 8.90 },
{ keys: ['oregano'], label: 'Orégano', packageAmount: 20, base: 'g', packageLabel: 'pacote de 20 g', price: 4.90 },
{ keys: ['manjericao'], label: 'Manjericão desidratado', packageAmount: 20, base: 'g', packageLabel: 'pacote de 20 g', price: 4.90 },
{ keys: ['tomilho'], label: 'Tomilho', packageAmount: 20, base: 'g', packageLabel: 'pacote de 20 g', price: 5.90 },
{ keys: ['coentro'], label: 'Coentro fresco', packageAmount: 100, base: 'g', packageLabel: 'maço de 100 g', price: 3.99 },
{ keys: ['cebolinha'], label: 'Cebolinha', packageAmount: 100, base: 'g', packageLabel: 'maço de 100 g', price: 3.99 },
{ keys: ['alho-poro'], label: 'Alho-poró', packageAmount: 500, base: 'g', packageLabel: 'maço de 500 g', price: 7.90 },
{ keys: ['salsao'], label: 'Salsão/aipo', packageAmount: 500, base: 'g', packageLabel: 'maço de 500 g', price: 6.90 },
{ keys: ['aipo'], label: 'Aipo', packageAmount: 500, base: 'g', packageLabel: 'maço de 500 g', price: 6.90 },
{ keys: ['pepino'], label: 'Pepino', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 6.90 },
{ keys: ['alface'], label: 'Alface crespa', packageAmount: 300, base: 'g', packageLabel: 'pé de 300 g', price: 4.99 },
{ keys: ['rucula'], label: 'Rúcula', packageAmount: 200, base: 'g', packageLabel: 'maço de 200 g', price: 5.90 },
{ keys: ['espinafre'], label: 'Espinafre', packageAmount: 300, base: 'g', packageLabel: 'maço de 300 g', price: 5.90 },
{ keys: ['brocolis'], label: 'Brócolis', packageAmount: 500, base: 'g', packageLabel: 'unidade (~500 g)', price: 6.99 },
{ keys: ['couve-flor'], label: 'Couve-flor', packageAmount: 1000, base: 'g', packageLabel: 'unidade (~1 kg)', price: 8.90 },
{ keys: ['vagem'], label: 'Vagem', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 9.90 },
{ keys: ['ervilha fresca'], label: 'Ervilha fresca em vagem', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 15.90 },
{ keys: ['milho verde'], label: 'Milho verde em espiga', packageAmount: 1, base: 'un', packageLabel: 'espiga', price: 3.50 },
{ keys: ['abobora'], label: 'Abóbora cabotiá', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 6.90 },
{ keys: ['chuchu'], label: 'Chuchu', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 5.90 },
{ keys: ['beterraba'], label: 'Beterraba', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 6.90 },
{ keys: ['rabanete'], label: 'Rabanete', packageAmount: 500, base: 'g', packageLabel: 'maço de 500 g', price: 5.90 },
{ keys: ['gengibre'], label: 'Gengibre', packageAmount: 200, base: 'g', packageLabel: 'bandeja de 200 g', price: 5.90 },
{ keys: ['pimenta dedo-de-moca'], label: 'Pimenta dedo-de-moça', packageAmount: 100, base: 'g', packageLabel: 'bandeja de 100 g', price: 5.90 },
{ keys: ['pimenta calabresa'], label: 'Pimenta calabresa em flocos', packageAmount: 50, base: 'g', packageLabel: 'pacote de 50 g', price: 6.90 },
{ keys: ['limao siciliano'], label: 'Limão siciliano', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 12.90 },
{ keys: ['laranja'], label: 'Laranja pera', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 6.90 },
{ keys: ['tangerina'], label: 'Tangerina/mexerica', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 7.90 },
{ keys: ['mexerica'], label: 'Mexerica', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 7.90 },
{ keys: ['mamao'], label: 'Mamão papaia', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 8.90 },
{ keys: ['manga'], label: 'Manga palmer', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 8.90 },
{ keys: ['maracuja'], label: 'Maracujá', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 12.90 },
{ keys: ['melancia'], label: 'Melancia', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 4.90 },
{ keys: ['melao'], label: 'Melão', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 6.90 },
{ keys: ['pera'], label: 'Pera williams', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 12.90 },
{ keys: ['uva'], label: 'Uva niagara', packageAmount: 500, base: 'g', packageLabel: 'bandeja de 500 g', price: 8.90 },
{ keys: ['kiwi'], label: 'Kiwi', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 19.90 },
{ keys: ['pessego'], label: 'Pêssego', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 14.90 },
{ keys: ['ameixa'], label: 'Ameixa fresca', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 14.90 },
{ keys: ['figo'], label: 'Figo', packageAmount: 500, base: 'g', packageLabel: 'bandeja de 500 g', price: 15.90 },
{ keys: ['caqui'], label: 'Caqui', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 8.90 },
{ keys: ['goiaba'], label: 'Goiaba', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 8.90 },
{ keys: ['queijo prato'], label: 'Queijo prato', packageAmount: 500, base: 'g', packageLabel: 'peça de 500 g', price: 29.90 },
{ keys: ['queijo provolone'], label: 'Queijo provolone', packageAmount: 500, base: 'g', packageLabel: 'peça de 500 g', price: 49.90 },
{ keys: ['queijo gorgonzola'], label: 'Queijo gorgonzola', packageAmount: 200, base: 'g', packageLabel: 'peça de 200 g', price: 29.90 },
{ keys: ['queijo ricota'], label: 'Queijo ricota', packageAmount: 400, base: 'g', packageLabel: 'peça de 400 g', price: 19.90 },
{ keys: ['queijo cottage'], label: 'Queijo cottage', packageAmount: 200, base: 'g', packageLabel: 'pote de 200 g', price: 9.90 },
{ keys: ['queijo coalho'], label: 'Queijo coalho', packageAmount: 500, base: 'g', packageLabel: 'peça de 500 g', price: 29.90 },
{ keys: ['catupiry'], label: 'Requeijão Catupiry', packageAmount: 200, base: 'g', packageLabel: 'pote de 200 g', price: 12.90 },
{ keys: ['peito de peru'], label: 'Peito de peru fatiado', packageAmount: 200, base: 'g', packageLabel: 'pacote de 200 g', price: 15.90 },
{ keys: ['mortadela'], label: 'Mortadela fatiada', packageAmount: 200, base: 'g', packageLabel: 'pacote de 200 g', price: 8.90 },
{ keys: ['salame'], label: 'Salame fatiado', packageAmount: 150, base: 'g', packageLabel: 'pacote de 150 g', price: 14.90 },
{ keys: ['paio'], label: 'Paio', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 17.90 },
{ keys: ['charque'], label: 'Charque/carne seca', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 29.90 },
{ keys: ['carne seca'], label: 'Carne seca', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 39.90 },
{ keys: ['figado'], label: 'Fígado bovino', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 19.90 },
{ keys: ['moela'], label: 'Moela de frango', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 14.90 },
{ keys: ['sardinha'], label: 'Sardinha fresca', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 19.90 },
{ keys: ['atum'], label: 'Atum fresco', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 59.90 },
{ keys: ['bacalhau'], label: 'Bacalhau salgado', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 89.90 },
{ keys: ['polvo'], label: 'Polvo', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 89.90 },
{ keys: ['lula'], label: 'Lula', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 49.90 },
{ keys: ['mexilhao'], label: 'Mexilhão', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 29.90 },
{ keys: ['ostra'], label: 'Ostra', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 49.90 },
{ keys: ['frango inteiro'], label: 'Frango inteiro', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 14.90 },
{ keys: ['coxa'], label: 'Coxa/sobrecoxa de frango', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 17.90 },
{ keys: ['sobrecoxa'], label: 'Sobrecoxa de frango', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 17.90 },
{ keys: ['asa de frango'], label: 'Asa de frango', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 19.90 },
{ keys: ['file mignon'], label: 'Filé mignon', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 79.90 },
{ keys: ['alcatra'], label: 'Alcatra', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 54.90 },
{ keys: ['picanha'], label: 'Picanha', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 89.90 },
{ keys: ['contrafile'], label: 'Contrafilé', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 59.90 },
{ keys: ['acem'], label: 'Acém', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 34.90 },
{ keys: ['musculo'], label: 'Músculo bovino', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 29.90 },
{ keys: ['rabada'], label: 'Rabada bovina', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 39.90 },
{ keys: ['ossobuco'], label: 'Ossobuco', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 39.90 },
{ keys: ['costela bovina'], label: 'Costela bovina', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 39.90 },
{ keys: ['carne de sol'], label: 'Carne de sol', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 49.90 },
{ keys: ['torresmo'], label: 'Torresmo pronto', packageAmount: 200, base: 'g', packageLabel: 'pacote de 200 g', price: 14.90 },
{ keys: ['banha'], label: 'Banha de porco', packageAmount: 500, base: 'g', packageLabel: 'pote de 500 g', price: 14.90 },
{ keys: ['azeite de dende'], label: 'Azeite de dendê', packageAmount: 200, base: 'ml', packageLabel: 'frasco de 200 ml', price: 14.90 },
{ keys: ['leite de coco em po'], label: 'Leite de coco em pó', packageAmount: 200, base: 'g', packageLabel: 'pacote de 200 g', price: 9.90 },
{ keys: ['acucar demerara'], label: 'Açúcar demerara', packageAmount: 1000, base: 'g', packageLabel: 'pacote de 1 kg', price: 8.90 },
{ keys: ['melado'], label: 'Melado de cana', packageAmount: 500, base: 'g', packageLabel: 'pote de 500 g', price: 9.90 },
{ keys: ['rapadura'], label: 'Rapadura', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 9.90 },
{ keys: ['quirera'], label: 'Quirera de milho', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 4.90 },
{ keys: ['canjiquinha'], label: 'Canjiquinha', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 5.90 },
{ keys: ['arroz integral'], label: 'Arroz integral', packageAmount: 1000, base: 'g', packageLabel: 'pacote de 1 kg', price: 8.90 },
{ keys: ['arroz parboilizado'], label: 'Arroz parboilizado', packageAmount: 1000, base: 'g', packageLabel: 'pacote de 1 kg', price: 6.90 },
{ keys: ['macarrao parafuso'], label: 'Macarrão parafuso', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 5.90 },
{ keys: ['macarrao penne'], label: 'Macarrão penne', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 5.90 },
{ keys: ['lasanha massa'], label: 'Massa para lasanha', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 7.90 },
{ keys: ['nhoque'], label: 'Nhoque', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 8.90 },
{ keys: ['capeletti'], label: 'Capeletti', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 15.90 },
{ keys: ['pizza massa'], label: 'Massa de pizza', packageAmount: 400, base: 'g', packageLabel: 'pacote de 400 g', price: 8.90 },
{ keys: ['pao de forma'], label: 'Pão de forma', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 7.90 },
{ keys: ['pao frances'], label: 'Pão francês', packageAmount: 1000, base: 'g', packageLabel: 'kg', price: 17.90 },
{ keys: ['farinha de pao'], label: 'Farinha de pão', packageAmount: 1000, base: 'g', packageLabel: 'pacote de 1 kg', price: 7.90 },
{ keys: ['biscoito cream cracker'], label: 'Biscoito cream cracker', packageAmount: 400, base: 'g', packageLabel: 'pacote de 400 g', price: 8.90 },
{ keys: ['bolacha recheada'], label: 'Bolacha recheada', packageAmount: 130, base: 'g', packageLabel: 'pacote de 130 g', price: 4.50 },
{ keys: ['wafer'], label: 'Wafer', packageAmount: 100, base: 'g', packageLabel: 'pacote de 100 g', price: 4.90 },
{ keys: ['marshmallow'], label: 'Marshmallow', packageAmount: 100, base: 'g', packageLabel: 'pacote de 100 g', price: 8.90 },
{ keys: ['confete'], label: 'Confeitos coloridos', packageAmount: 100, base: 'g', packageLabel: 'pacote de 100 g', price: 5.90 },
{ keys: ['granulado colorido'], label: 'Granulado colorido', packageAmount: 150, base: 'g', packageLabel: 'pacote de 150 g', price: 5.90 },
  { keys: ['leite moca', 'leite moça'], label: 'Leite condensado', packageAmount: 395, base: 'g', packageLabel: 'lata de 395 g', price: 6.99 },
  { keys: ['nescau', 'toddy'], label: 'Chocolate em pó', packageAmount: 400, base: 'g', packageLabel: 'lata de 400 g', price: 9.99 },
  { keys: ['mucarela', 'muçarela'], label: 'Queijo mussarela', packageAmount: 500, base: 'g', packageLabel: 'pacote de 500 g', price: 24.95 },
  { keys: ['tempero sazon', 'sazon', 'sazón'], label: 'Tempero Sazón', packageAmount: 60, base: 'g', packageLabel: 'caixa com 12 sachês', price: 7.99 },
  { keys: ['azeitona'], label: 'Azeitona', packageAmount: 200, base: 'g', packageLabel: 'vidro de 200 g', price: 8.99 },
  { keys: ['chocolate'], label: 'Chocolate', packageAmount: 200, base: 'g', packageLabel: 'barra de 200 g', price: 11.99 },
  { keys: ['carne'], label: 'Carne bovina', packageAmount: 1000, base: 'g', packageLabel: '1 kg', price: 42.9 },
  { keys: ['pimenta'], label: 'Pimenta', packageAmount: 50, base: 'g', packageLabel: 'pacote de 50 g', price: 6.99 },
  { keys: ['agua', 'água'], label: 'Água', packageAmount: 1000, base: 'ml', packageLabel: '1 litro da rede', price: 0.5 }
];

function normalizeText(text) {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[®™]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/* Casamento por palavra inteira; mais específico (maior chave) vence. */

/* Base expandida gerada por taxonomia: categorias x itens x apresentacoes.
   Precos estimados por categoria com variacao deterministica por item. */
const TAXONOMY = [
 { cat:'tempero', pricePerKg:95, packageAmount:50, base:'g', packageLabel:'pacote de 50 g', forms:['','em po','moido','em graos','desidratado','em flocos'], items:['curcuma','paprica doce','paprica picante','cominho','coentro em grao','coentro em po','canela em pau','canela em po','cravo da india','louro','oregano','manjerona','tomilho','alecrim seco','salsa desidratada','cebolinha desidratada','alho em po','alho granulado','cebola em po','pimenta do reino preta','pimenta do reino branca','pimenta rosa','pimenta calabresa','pimenta biquinho','pimenta malagueta','pimenta dedo de moça','pimenta cambuci','pimenta cumari','pimenta chilli','pimenta cayena','pimenta jalapeno','pimenta habanero','pimenta tabasco','pimenta seca','sal refinado','sal grosso','sal marinho','sal rosa do himalaia','sal negro','sal defumado','sal de ervas','sal de parrilla','lemon pepper','chimichurri','tempero baiano','tempero mineiro','tempero gaucho','tempero nordestino','tempero para churrasco','tempero para peixe','tempero para frango','tempero para carne','tempero para arroz','tempero para feijao','tempero para batata','tempero para salada','tempero para massas','tempero para pizza','curry em po','garam masala','zaatar','ras el hanout','harissa','sumac','curry massala','curry indiano','caril','acafrao','açafrao da terra','colorau','urucum','mostarda em grao','mostarda em po','gengibre em po','gengibre desidratado','noz moscada','cardamomo','anis estrelado','anis em grao','erva doce','funcho','endro','hortela seca','capim limao desidratado','capim santo','manjericao desidratado','salsa em flocos','alho frito','cebola frita','pimenta síria','pimenta libanesa','pimenta baiana','pimenta doce','pimenta bode','pimenta de cheiro','pimenta murupi','pimenta escabeche','flor de sal','sal de aipo','sal de cebola','sal de alho','sal de limao','sal de pimenta','sal de ervas finas','sal de chimichurri','sal de parrilla argentina','tempero italiano','tempero frances','tempero americano','tempero mexicano','tempero tailandes','tempero arabe','tempero indiano','tempero japones','tempero chinês','tempero grego','tempero portugues','tempero espanhol','tempero peruano','tempero marroquino','tempero cajun','tempero jerk','tempero five spice','tempero taco','tempero fajita','tempero ranch','tempero barbecue','tempero strogonoff','tempero feijoada','tempero moqueca','tempero baiano completo','tempero para costela','tempero para costela bovina','tempero para picanha','tempero para linguiça','tempero para hamburguer','tempero para carne de porco','tempero para frango assado','tempero para galinha','tempero para peixe assado','tempero para legumes','tempero para sopa','tempero para caldo','tempero para molho','tempero para farofa','tempero para vinagrete','tempero para churrasco gaucho','sal de parrilla com alho','sal de parrilla com cebola','sal de parrilla com pimenta','pimenta preta moida','pimenta branca moida','pimenta rosa moida','pimenta calabresa moida','pimenta do reino em graos','pimenta biquinho em conserva','pimenta malagueta em conserva','pimenta dedo de moça em conserva','pimenta cumari em conserva','cebolinha em flocos','salsa em po','coentro em flocos','alecrim em po','tomilho em po','oregano em folhas','louro em po','cravo moido','canela em flocos','noz moscada moida','gengibre cristalizado','nori em flocos','gomasio','shichimi togarashi','wasabi em po','matcha tempero'] },
 { cat:'erva fresca', pricePerKg:42, packageAmount:100, base:'g', packageLabel:'maço de 100 g', forms:['','fresca','desidratada','picada','em maço'], items:['salsa','cebolinha','coentro','manjericao','hortela','alecrim','tomilho','oregano fresco','louro fresco','erva doce','erva cidreira','capim limao','capim santo','hortela pimenta','hortela comum','hortela menta','manjerona','estragão','estragão fresco','endro','funcho fresco','rabanete folha','agriao','agriao da terra','couve folha','rúcula','alface crespa','alface lisa','acelga','chicoria','escarola','radiche','serralha','beldoega','mostarda folha','folha de beterraba','folha de cenoura','folha de nabo','folha de rabanete','folha de mostarda','folha de louro','folha de cidreira','folha de lima','folha de laranjeira','folha de goiabeira','folha de pimenteira','folha de cajueiro','folha de aroma','folha de manjericao roxo','folha de salsa crespa','folha de salsa lisa','folha de coentro comum','folha de coentro paulista','folha de cebolinha','folha de cebolinha japonesa'] },
 { cat:'legume', pricePerKg:12, packageAmount:1000, base:'g', packageLabel:'kg', forms:['','fresco','congelado','em conserva','picado'], items:['batata','batata inglesa','batata asterix','batata doce','batata doce rosada','batata baroa','mandioca','mandioca mansa','aipim','inhame','cará','cenoura','beterraba','abobora','abobora cabotia','abobora moranga','abobora japonesa','abobora buttercup','abobora menina','abobrinha','abobrinha italiana','chuchu','pepino','pepino japones','pepino caipira','tomate','tomate italiano','tomate saladete','tomate cereja','tomate grape','tomate debora','tomate santamaria','cebola','cebola branca','cebola roxa','cebola amarela','alho','alho porro','alho poro','cebolinha','pimentao','pimentao vermelho','pimentao verde','pimentao amarelo','pimentao laranja','berinjela','berinjela roxa','berinjela japonesa','jilo','maxixe','quiabo','couve','couve flor','brocolis','brocolis ninja','brocolis comum','repolho','repolho verde','repolho roxo','repolho chines','acelga','almeirao','chicoria','escarola','rúcula','agriao','maca','maca roxa','maca branca','maca andina','batata yacon','batata doce alaranjada','batata baroa amarela','mandioquinha','mandioquinha salsa','rabanete','rabanete vermelho','rabanete branco','nabo','nabo da terra','salsao','salsão','aipo','aspargo','aspargo verde','taioba','taioba mansa','taro','inhame da costa','cará roxo','cará amarelo','batata doce roxa','batata doce branca','batata doce amarela','batata doce japonesa','tomate seco','tomate pelado','pepino em conserva','picles','cebolinha em conserva','milho verde','ervilha torta','vagem','vagem manteiga','vagem macarrao','vagem francesa','abobrinha em conserva','berinjela em conserva','palmito','palmito pupunha','jiló','quimbombo','vinagreira','folha de mostarda'] },
 { cat:'fruta', pricePerKg:14, packageAmount:1000, base:'g', packageLabel:'kg', forms:['','fresca','congelada','desidratada','polpa'], items:['banana','banana prata','banana nanica','banana da terra','banana maca','banana ouro','banana pacovan','maca','maca fuji','maca gala','maca verde','maca vermelha','pera','pera williams','pera portuguesa','manga','manga tommy','manga palmer','manga espada','manga rosa','manga ubá','mamao','mamao formosa','mamao papaia','mamao havaiano','melancia','melao','melao amarelo','melao orange','melao pele de sapo','laranja','laranja pera','laranja lima','laranja baia','laranja serra','laranja kinkan','limao','limao taiti','limao siciliano','limao galego','limao cravo','limao rosa','tangerina','tangerina ponkan','tangerina cravo','tangerina murcot','tangerina mexerica','abacaxi','abacaxi perola','abacaxi havaiano','abacaxi doce','abacate','abacate hass','abacate breda','abacate margarida','goiaba','goiaba vermelha','goiaba branca','goiaba serrana','uva','uva red globe','uva crimson','uva thompson','uva rubi','uva niagara','uva jabuticaba','uva bordo','uva isabel','morango','mirtilo','amora','framboesa','caju','caju vermelho','caju anao','acerola','pitanga','pitanga vermelha','pitanga preta','jabuticaba','jabuticaba sabara','carambola','maracuja','maracuja doce','maracuja azedo','maracuja roxo','maracuja amarelo','kiwi','kiwi gold','caqui','caqui chocolate','caqui fuyu','caqui rama forte','fruta do conde','ata','pinha','graviola','fruta pinha','roma','roma doce','caja','cajá','seriguela','cajazeira','umbu','umbu caja','buriti','acai','acai polpa','cupuacu','cupuacu polpa','pupunha','pupunha fruto','bacuri','bacuri fruto','murici','aracu','pequi','baru','guarana fruto','feijoa','nespera','nespera japonesa','ameixa','ameixa roxa','ameixa vermelha','ameixa seca','damasco','damasco seco','pessego','pessego amarelo','pessego branco','nectarina','cereja','cereja doce','figo','figo roxo','figo maduro','melancia baby','melao nobre','melao gaucho','broto de bambu','coco','coco verde','coco seco','coco fresco','coco ralado','coco quebrado','polpa de coco','polpa de acerola','polpa de caju','polpa de goiaba','polpa de manga','polpa de maracuja','polpa de cupuacu','polpa de acai','polpa de graviola','polpa de pitanga','polpa de coco','polpa de tamarindo','tamarindo','tamarindo fruto','siriguela','siriguela fruto','carambola fruto','groselha','groselha vermelha','groselha preta','physalis','roma fruto','araçá','araçá roxo','araçá branco'] },
 { cat:'carne bovina', pricePerKg:62, packageAmount:1000, base:'g', packageLabel:'kg', forms:['','fresco','congelado','temperado'], items:['picanha','picanha com capa','picanha sem capa','alcatra','alcatra completa','alcatra certa','alcatra direita','patinho','coxao mole','coxao duro','maminha','maminha da alcatra','fraldinha','contrafile','contrafile granito','contrafile chorizo','ancho','bife ancho','bife de chorizo','file mignon','file mignon completo','file mignon bife','file de costela','costela bovina','costela de ripa','costela minga','costela ponto de agulha','costela janela','costela do dianteiro','costela do traseiro','cupim','cupim mal assado','acem','acém','paleta','paleta bovina','peito bovino','peito de boi','agulha','agulha bovina','pescoco','pescoço bovino','mole','mole bovina','musculo','musculo bovino','lagarto','lagarto bovino','redondo','redondo bovino','chuck','chuck eye','short rib','rib eye','bife de tira','tira de alcatra','entraña','entranha','flank steak','shoulder','blade','brisket','oxtail','rabo bovino','rabo cortado','lingua bovina','lingua de boi','coracao bovino','coracao de boi','figado bovino','figado de boi','miudos bovinos','dobradinha','dobradinha bovina','sangue bovino','tutu de feijao com carne','carne moida','carne moida patinho','carne moida coxao mole','carne moida acém','carne moida bovina','carne moida premium','carne de panela','carne de costela','carne de cozinhar','carne para moqueca','carne para churrasco','carne para assar','carne para estrogonofe','bife','bife role','bife acebolado','bife a cavalo','bife de file','bife de alcatra','bife de patinho','bife de contrafilé','bife de coxão','bife de maminha','bife de fraldinha','bife de picanha','bife de costela','bife de cupim','carne seca','carne seca desfiada','carne de sol','carne de sol desfiada','charque','charque desfiado','charque bovino','carne curada','carne salgada'] },
 { cat:'carne suina', pricePerKg:42, packageAmount:1000, base:'g', packageLabel:'kg', forms:['','fresco','congelado','temperado'], items:['lombo','lombo suino','lombo sem osso','lombo com osso','lombo recheado','pernil','pernil suino','pernil com osso','pernil sem osso','pernil desossado','paleta','paleta suina','costela','costela suina','costela de porco','costela rib','barriga','barriga suina','barriga de porco','panceta','pancetta','bacon','bacon em fatias','bacon em cubos','bacon defumado','bacon manta','file mignon suino','file suino','file de lombo','file de pernil','alcatra suina','copafrango','copa','copa fatia','copa suina','joelho','joelho suino','mao de porco','mao suina','pe de porco','pe suino','rabo de porco','rabo suino','orelha de porco','orelha suina','lingua suina','coracao suino','figado suino','rins suinos','sangue suino','torresmo','torresmo suino','torresmo de barriga','torresmo de rolo','carne suina moida','carne moida suina','suino para cozinhar','suino para churrasco','suino para assar','pernil temperado','lombo temperado','costela temperada','barriga temperada','panceta temperada','bacon temperado','copa temperada','panceta em fatias','panceta em cubos','costela suina em fatias','lombo em fatias','pernil em fatias','file suino em fatias','barriga em fatias'] },
 { cat:'frango ave', pricePerKg:22, packageAmount:1000, base:'g', packageLabel:'kg', forms:['','fresco','congelado','temperado'], items:['frango inteiro','frango resfriado','frango congelado','frango caipira','frango de granja','frango orgânico','peito de frango','peito de frango com osso','peito de frango sem osso','peito de frango sem pele','file de peito','filezinho','filezinho de frango','sassami','meio peito','coxa','coxa de frango','coxa com sobrecoxa','sobrecoxa','sobrecoxa de frango','asa','asa de frango','asinha de frango','drumete','drumette','dorso de frango','carcaca de frango','coracao de frango','figado de frango','moela de frango','moela suina','pescoco de frango','pe de frango','frango em pedacos','frango passarinho','frango para assar','frango temperado','frango marinado','frango inteiro temperado','coxa temperada','sobrecoxa temperada','asa temperada','peito temperado','file de frango temperado','frango em cubos','frango desfiado','frango desfiado temperado','frango grelhado pronto','frango assado pronto','frango a passarinho','frango empanado','frango empanado prato pronto'] },
 { cat:'peixe fruto do mar', pricePerKg:38, packageAmount:1000, base:'g', packageLabel:'kg', forms:['','fresco','congelado','limpo','em posta'], items:['tilapia','tilapia inteira','tilapia file','file de tilapia','tambaqui','tambaqui file','pacu','pacu file','pirarucu','pirarucu file','pirarucu de casaca','pintado','pintado file','cachara','jundia','jundia file','tucunare','traira','traira file','dourado','dourado file','curimba','piavuçu','piapara','matrinxa','surubim','surubim file','merluza','merluza file','merluza em posta','bacalhau','bacalhau em posta','bacalhau dessalgado','bacalhau desfiado','bacalhau gadus','camarao','camarao rosa','camarao setebarbas','camarao cinza','camarao descascado','camarao inteiro','camarao medio','camarao grande','camarao pequeno','camarao empanado','camarao seco','camarao salgado','sardinha','sardinha fresca','sardinha em lata','sardinha defumada','cavala','cavala em posta','cavala file','atum','atum fresco','atum em posta','atum em lata','atum ralado','atum solid pack','bonito','bonito listrado','bonito em posta','bonito file','pescada','pescada amarela','pescada branca','pescada file','corvina','corvina file','robalo','robalo file','robalo fresco','saint peter','saint peter file','linguado','linguado file','linguado fresco','truta','truta fresca','truta file','salmao','salmao fresco','salmao file','salmao em posta','salmao defumado','salmao gravlax','bacalhau do porto','polvo','polvo inteiro','polvo em posta','lula','lula inteira','lula em aneis','lula limpa','camarao sete barbas','lagosta','lagosta congelada','lagostim','caranguejo','caranguejo inteiro','siri','siri catado','marisco','marisco fresco','mexilhao','mexilhao fresco','ostra','ostra fresca','ostra em concha','vieira','vieira fresca','ourico','ourico fresco','cracas','bivalves','frutos do mar mistos','pitu','pitu inteiro','camarao tucunaré','camarao seco salgado','peixe espada','peixe espada file','anchova','anchova fresca','anchova em posta','cioba','cioba file','dentao','dentao file','garoupa','garoupa file','badejo','badejo file','namorado','namorado file','olho de boi','olho de boi file','carapeba','carapeba fresca','carapicu','carapicu file','bagre','bagre file','mandi','mandi file','piraputanga','piraputanga file','saira','saira file','lambari','lambari fresco','manjuba','manjuba fresca','peixe agulha','peixe agulha file','peixe serra','peixe serra file','tubarao','cação','cação em posta','cação file','arraia','arraia fresca'] },
 { cat:'embutido frios', pricePerKg:38, packageAmount:500, base:'g', packageLabel:'pacote de 500 g', forms:['','fatiado','em peca','em cubos'], items:['linguica','linguica toscana','linguica frescal','linguica de pernil','linguica de frango','linguica de porco','linguica de boi','linguica calabresa','linguica portuguesa','linguica paio','linguica cuiabana','linguica goiana','linguica mineira','linguica seca','linguica defumada','linguica de churrasco','linguica de costela','linguica de carne seca','linguica de alho','linguica de pimenta','linguica de queijo','linguica de vinho','linguica de ervas','linguica de frango com requeijao','linguica de porco com ervas','salsicha','salsicha hot dog','salsicha de frango','salsicha de peru','salsicha de porco','salsicha de bovino','salsicha vienense','salsicha frankfurt','salsicha cocktail','salsicha em conserva','mortadela','mortadela tradicional','mortadela de frango','mortadela de peru','mortadela de bolonha','mortadela defumada','mortadela com azeitona','mortadela com pistache','presunto','presunto cozido','presunto defumado','presunto cru','presunto parma','presunto serrano','presunto iberico','presunto de peru','presunto de frango','apresuntado','apresuntado fatiado','peito de peru','peito de peru defumado','peito de frango defumado','blanquet de peru','blanquet de frango','chester','chester fatiado','salame','salame italiano','salame milano','salame napolitano','salame tipo hamburguer','salame de porco','salame de boi','salame de frango','salame picante','salame com pimenta','salame seco','salaminho','salaminho de peru','salaminho de frango','salaminho de porco','copa defumada','copa fatiada','copa lombo','copa italiana','bresaola','bresaola fatiada','pastrami','pastrami de boi','pastrami de peru','rosbife','rosbife fatiado','rosbife de alcatra','carne defumada','carne seca fatiada','jerky','jerky de boi','jerky de frango','mortadela de bologna','pate de figado','pate de presunto','pate de frango','pate de atum','pate de salmao','pate de queijo','pate de azeitona','pate de linguica','pate de carne','pate de bacon','mortadela de pistache fatiada','salame de pistache','peito de peru com ervas','peito de peru com pimenta','peito de frango com ervas','presunto de peru defumado'] },
 { cat:'queijo laticinio', pricePerKg:48, packageAmount:500, base:'g', packageLabel:'peça de 500 g', forms:['','fatiado','ralado','em peca'], items:['mussarela','mussarela de búfala','mussarela ralada','prato','queijo prato','prato fatiado','prato ralado','minas','minas frescal','minas meia cura','minas padrão','minas artesanal','canastra','canastra real','queijo canastra','serro','serro artesanal','parmesao','parmesao ralado','parmesao em peca','parmesao fatiado','pecorino','pecorino romano','grana padano','regano','gorgonzola','gorgonzola em peca','gorgonzola fatiado','azul','queijo azul','camembert','brie','brie fatiado','provolone','provolone defumado','provolone em peca','provolone fatiado','gouda','gouda fatiado','edam','emmental','gruyere','cheddar','cheddar fatiado','cheddar em peca','cheddar ralado','colby','monterey jack','muenster','limburguer','raclette','fondue de queijo','queijo coalho','coalho em espeto','coalho fatiado','queijo do reino','reino em peca','reino fatiado','queijo manteiga','manteiga de garrafa','queijo de coalho','queijo manteiga do sertao','queijo de cabra','cabra fresco','cabra curado','queijo de ovelha','queijo de búfala','queijo de vaca','queijo artesanal','queijo meia cura','queijo curado','queijo defumado','queijo temperado','queijo com ervas','queijo com pimenta','queijo com alho','queijo com azeitona','queijo com orégano','queijo com bacon','queijo ralado','queijo ralado parmesao','queijo ralado mussarela','queijo ralado prato','queijo ralado minas','queijo cottage','cottage cremoso','ricota','ricota fresca','ricota salgada','ricota defumada','requeijao','requeijao cremoso','requeijao light','requeijao em copo','requeijao em bisnaga','catupiry','catupiry original','catupiry light','cream cheese','cream cheese light','cream cheese com ervas','cream cheese com salmao','mascarpone','mascarpone italiano','cream cheese de búfala','burrata','burrata italiana','mozzarella di bufala','scamorza','scamorza defumada','queijo frescal','queijo fresco','queijo minas frescal fatiado','leite integral','leite desnatado','leite semidesnatado','leite em po','leite condensado','leite de coco','leite de cabra','leite de búfala','creme de leite','creme de leite fresco','creme de leite light','manteiga','manteiga sem sal','manteiga com sal','manteiga ghee','margarina','margarina light','iogurte natural','iogurte grego','iogurte integral','iogurte desnatado','iogurte de frutas','iogurte de morango','iogurte de coco','bebida lactea','bebida lactea fermentada','coalhada','coalhada seca','coalhada fresca','kefir','kefir de leite','nata','nata fresca','creme chantilly','chantilly spray','doce de leite','doce de leite cremoso','doce de leite pastoso','doce de leite em barra'] },
 { cat:'grao cereal farinha', pricePerKg:8, packageAmount:1000, base:'g', packageLabel:'pacote de 1 kg', forms:['','integral','moido','em flocos','pre cozido'], items:['arroz branco','arroz agulhinha','arroz parboilizado','arroz integral','arroz negro','arroz vermelho','arroz arboreo','arroz jasmine','arroz basmati','arroz carolina','arroz selvagem','arroz sete graos','arroz multigraos','feijao carioca','feijao preto','feijao branco','feijao fradinho','feijao mulatinho','feijao rosinha','feijao manteiga','feijao macassar','feijao guandu','feijao de corda','feijao verde','feijao branco seco','feijao vermelho','feijao rajado','feijao preto organico','lentilha','lentilha verde','lentilha vermelha','lentilha marrom','grao de bico','grao de bico seco','ervilha seca','ervilha partida','ervilha amarela','ervilha verde seca','milho de pipoca','milho para cuscuz','milho verde seco','milho branco','milho amarelo','milho de canjica','canjica','canjica branca','canjica amarela','fuba','fuba mimoso','fuba grossa','fuba preta','polenta','polenta pre cozida','polvilho doce','polvilho azedo','polvilho de mandioca','goma de tapioca','tapioca granulada','tapioca pronta','mandioca em flocos','farinha de mandioca','farinha de mandioca torrada','farinha de biju','farinha de rosca','farinha de trigo','farinha de trigo integral','farinha de trigo para pao','farinha de centeio','farinha de aveia','farinha de arroz','farinha de amendoa','farinha de castanha','farinha de linhaça','farinha de grao de bico','farinha de milho','farinha de sorgo','farinha de quinoa','farinha de trigo sarraceno','farinha de espelta','farinha de coco','farinha lactea','aveia em flocos','aveia em flocos finos','aveia em farelo','aveia em grao','aveia integral','granola','granola tradicional','granola com frutas','granola sem acucar','musli','trigo para quibe','quinoa','quinoa branca','quinoa vermelha','quinoa negra','amaranto','amaranto em grao','trigo em grao','centeio em grao','cevada em grao','cevada em flocos','cevada perlada','biscoito de polvilho','cuscuz marroquino','cuscuz paulista','cuscuz nordestino','macarrao de trigo','macarrao integral','macarrao de arroz','macarrao de grao de bico','macarrao de lentilha','macarrao de sêmola','macarrao espaguete','macarrao parafuso','macarrao penne','macarrao fusilli','macarrao talharim','macarrao rigatoni','macarrao la men','macarrao udon','macarrao soba','macarrao instantaneo','macarrao pronto','macarrao com ovo','macarrao sem gluten','arroz de soja','proteina texturizada de soja','proteina de soja granulada','proteina de ervilha','proteina de arroz','levedura nutricional','psyllium','chia','linhaca dourada','linhaca marrom','gergelim branco','gergelim preto','gergelim integral','semente de girassol','semente de abobora','semente de hemp','semente de chia preta','trigo sarraceno','espelta','kamut','painco','sorgo','milheto','trigo mourisco','arroz de coco'] },
 { cat:'massa pao biscoito', pricePerKg:18, packageAmount:500, base:'g', packageLabel:'pacote de 500 g', forms:['','integral','fresco','congelado','seco'], items:['pao frances','pao de forma','pao de forma integral','pao de forma light','pao de centeio','pao de aveia','pao de milho','pao de leite','pao de mel','pao de queijo','pao de queijo congelado','pao de queijo mineiro','pao de queijo tradicional','pao de queijo integral','pao de queijo recheado','pao de batata','pao de mandioca','pao de tapioca','pao de alho','pao de italiano','pao de ciabatta','pao de pain au chocolat','pao de croissant','pao de croissant congelado','pao de brioche','pao de hamburguer','pao de hot dog','pao de sanduiche','pao de sanduiche integral','pao de forma sem gluten','pao de forma brioche','pao de forma com graos','pao de forma com sementes','pao sovado','pao caseiro','pao doce','pao pullman','pao australiano','pao arabe','pao sirio','pao pita','pao folhado','pao folhado congelado','massa de pastel','massa de pastel congelada','massa de empada','massa de empada congelada','massa de pizza','massa de pizza congelada','massa de lasanha','massa de lasanha congelada','massa de ravioli','massa de capeletti','massa de nhoque','massa de nhoque congelado','massa de pao','massa de torta','massa de torta doce','massa de torta salgada','massa de crepe','massa de crepe pronta','massa de bolo','massa de bolo pronta','massa de pao de queijo','massa de coxinha','massa de risole','massa de quibe','massa de esfiha','massa de enrolado','massa de sonho','biscoito','biscoito de agua e sal','biscoito cream cracker','biscoito integral','biscoito de avia','biscoito de maisena','biscoito de polvilho','biscoito amanteigado','biscoito de cha','biscoito de coco','biscoito de chocolate','biscoito recheado','biscoito de goiaba','biscoito de queijo','biscoito de gergelim','biscoito de linhaça','biscoito de aveia','biscoito de castanha','biscoito de amendoim','biscoito de nata','biscoito de mel','biscoito de especiarias','biscoito wafer','biscoito wafer de chocolate','biscoito wafer de morango','biscoito wafer de limao','biscoito cereal','biscoito de arroz','biscoito de arroz integral','biscoito de quinoa','biscoito de milho','biscoito de centeio','biscoito de ovos','biscoito de leite','biscoito de canela','biscoito de coco queimado','biscoito de nozes','biscoito de castanha de caju','biscoito amanteigado de coco','biscoito amanteigado de nata','biscoito de rosca','biscoito de rosca doce','biscoito de polvilho doce','biscoito de polvilho azedo','biscoito de queijo bola','biscoito de queijo palito','biscoito de glúten','biscoito sem glúten','biscoito sem lactose','biscoito vegano','biscoito light','biscoito diet','biscoito funcional','biscoito salgado','biscoito doce','biscoito fino','biscoito champanhe','biscoito champanhe de coco','biscoito champagne','biscoito de nata com coco','biscoito palito salgado','biscoito de pizza','biscoito de bacon','biscoito de queijo e orégano','biscoito de ervas','biscoito de pimenta','biscoito de alho','biscoito de cebola','biscoito de tomate','biscoito de cenoura','biscoito de beterraba','biscoito de espinafre','bolacha','bolacha de agua','bolacha de manteiga','bolacha de nata','bolacha maria','bolacha champagne','bolacha de glicose','bolacha recheada','bolacha de chocolate','bolacha de morango','bolacha de baunilha','bolacha de limao','bolacha de coco','bolacha integral','bolacha de aveia','bolacha de gergelim','bolacha de chia','bolacha de linhaça','bolacha de arroz','bolacha de milho','bolacha de centeio','bolacha salgada','bolacha de queijo','bolacha de pimenta','bolacha de ervas','bolacha de cebola','bolacha de alho','bolacha de pizza','bolacha de bacon'] },
 { cat:'doce confeitaria', pricePerKg:38, packageAmount:200, base:'g', packageLabel:'pacote de 200 g', forms:['','em barra','em po','em gotas','recheio','cobertura'], items:['chocolate ao leite','chocolate amargo','chocolate meio amargo','chocolate branco','chocolate ruby','chocolate belga','chocolate nobre','chocolate nobre ao leite','chocolate nobre amargo','chocolate fracionado','chocolate fracionado ao leite','chocolate fracionado amargo','chocolate fracionado branco','chocolate hidrogenado','chocolate diet','chocolate light','chocolate com castanhas','chocolate com amendoim','chocolate com avelã','chocolate com crocante','chocolate com flocos de arroz','chocolate com passas','chocolate com coco','chocolate com cafe','chocolate com pimenta','chocolate com menta','chocolate com caramelo','chocolate com recheio de morango','chocolate com recheio de coco','chocolate com recheio de doce de leite','chocolate com recheio de amendoim','chocolate com recheio de crocante','chocolate em barra','chocolate em po','chocolate em po solúvel','achocolatado em po','achocolatado em po light','achocolatado em po diet','bombom','bombom de chocolate','bombom de morango','bombom de coco','bombom de cereja','bombom de licor','bombom de castanha','bombom de nozes','bombom de amendoim','bombom de crocante','bombom de caramelo','bombom recheado','trufa','trufa de chocolate','trufa de morango','trufa de maracuja','trufa de limao','trufa de cafe','trufa de champagne','trufa de licor','trufa de castanha','trufa de pistache','trufa de avelã','trufa branca','trufa amarga','trufa ao leite','ovo de pascoa','ovo de pascoa ao leite','ovo de pascoa amargo','ovo de pascoa branco','cobertura de chocolate','cobertura de chocolate ao leite','cobertura de chocolate amargo','cobertura de chocolate branco','cobertura de morango','cobertura de caramelo','cobertura de doce de leite','cobertura de chocolate com crocante','cobertura de chocolate com amendoim','cobertura de chocolate com castanha','cobertura de chocolate para bolo','cobertura de chocolate para sorvete','cobertura de morango para sorvete','cobertura de caramelo para sorvete','recheio de chocolate','recheio de chocolate branco','recheio de morango','recheio de doce de leite','recheio de coco','recheio de limao','recheio de baunilha','recheio de cafe','recheio de castanha','recheio de amendoim','recheio de caramelo','recheio de crocante','recheio de ninho','recheio de leite ninho','recheio de brigadeiro','recheio de beijinho','recheio de bicho de pe','recheio de ameixa','recheio de damasco','recheio de framboesa','recheio de mirtilo','recheio de maracuja','recheio de abacaxi','recheio de coco queimado','doce de leite em pasta','doce de leite em barra','doce de leite pastoso','doce de leite cremoso','doce de leite argentino','doce de leite com coco','doce de leite com amendoim','doce de leite com chocolate','doce de leite com castanha','goiabada','goiabada cascao','goiabada cremosa','goiabada em barra','goiabada em pasta','bananada','bananada em barra','bananada em pasta','marmelada','marmelada de maça','marmelada de laranja','marmelada de abacaxi','marmelada de morango','marmelada de ameixa','marmelada de figo','marmelada de pêssego','geléia de mocotó','gelatina em po','gelatina de morango','gelatina de uva','gelatina de limao','gelatina de abacaxi','gelatina de cereja','gelatina de framboesa','gelatina de pêssego','gelatina de maracuja','gelatina de coco','gelatina sem sabor','gelatina diet','gelatina light','pudim em po','pudim de leite em po','pudim de chocolate em po','pudim de baunilha em po','pudim de coco em po','pudim de morango em po','pudim pronto','flã em po','manjar em po','mousse em po','mousse de chocolate em po','mousse de maracuja em po','mousse de limao em po','mousse de morango em po','sorvete em po','sorvete de creme em po','sorvete de chocolate em po','sorvete de morango em po','sorvete de limao em po','sorvete de coco em po','sorvete de baunilha em po','calda de caramelo','calda de chocolate','calda de morango','calda de doce de leite','calda de frutas vermelhas','calda de abacaxi','calda de maracuja','calda de limao','caramelo em pasta','caramelo liquido','caramelo em barra','toffee','toffee de amendoim','toffee de castanha','toffee de chocolate','praline','praline de amendoim','praline de castanha','praline de avelã','praline de chocolate','praline de coco','confeito','confeito de chocolate','confeito colorido','confeito de açúcar','confeito de amendoim','confeito de castanha','confeito de coco','confeito de licor','granulado de chocolate','granulado colorido','granulado de confeito','castanha caramelizada','amendoim caramelizado','amendoim colorido','amendoim doce','amendoim salgado','amendoim japonês','amendoim com chocolate','amendoim com castanha','pé de moleque','pé de moleque caseiro','paçoca','paçoca de amendoim','paçoca doce','paçoca salgada','cocada','cocada branca','cocada preta','cocada cremosa','cocada queimada','cocada de forno','queijadinha','queijadinha de coco','bem casado','bem casado de doce de leite','bem casado de goiabada','alfajor','alfajor de doce de leite','alfajor de chocolate','alfajor de amendoim','alfajor argentino','suspiro','suspiro de coco','suspiro de baunilha','suspiro de chocolate','merengue','merengue em po','merengue seco','nata em po','creme de confeiteiro em po','creme de confeiteiro pronto','chantilly em po','chantilly pronto','glacê real','glacê de chocolate','glacê de limao','glacê de morango','glacê transparente','essencia de baunilha','essencia de chocolate','essencia de morango','essencia de limao','essencia de laranja','essencia de coco','essencia de amendoa','essencia de menta','essencia de cafe','essencia de panetone','essencia de rum','essencia de vinho','essencia de manteiga','corante alimenticio','corante em gel','corante em po','corante liquido','corante natural','açúcar refinado','açúcar cristal','açúcar mascavo','açúcar demerara','açúcar de coco','açúcar light','açúcar confeiteiro','açúcar impalpável','mel','mel de abelha','mel de laranjeira','mel de eucalipto','mel de flores','mel silvestre','mel organico','melado','melado de cana','caldo de cana','rapadura','rapadura em barra','rapadura em po','melaço','melado de cana em pasta'] }
];

(function buildGeneratedIngredients() {
  const existing = new Set();
  for (const item of INGREDIENT_DB) for (const k of item.keys) existing.add(normalizeText(k));
  const seen = new Set();
  function hashCode(str) { let h = 0; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return Math.abs(h); }
  for (const tax of TAXONOMY) {
    for (const name of tax.items) {
      for (const form of tax.forms) {
        const full = form ? `${name} ${form}` : name;
        const key = normalizeText(full);
        if (!key || seen.has(key) || existing.has(key)) continue;
        seen.add(key);
        const variation = 0.85 + (hashCode(key) % 31) / 100;
        let pricePerKg = tax.pricePerKg;
        const caps = [[/^leite(?! condensado| em po)/,7],[/creme de leite/,22],[/^sal\b/,4],[/^acucar/,6],[/^farinha/,10],[/^arroz/,8],[/^feijao/,10],[/^oleo/,12],[/mussarela|queijo prato/,55],[/^manteiga/,60]];
        for (const [re,cap] of caps) if (re.test(key)) pricePerKg = Math.min(pricePerKg, cap);
        const price = Math.max(0.99, Math.round(pricePerKg * variation * tax.packageAmount / 1000 * 100) / 100);
        INGREDIENT_DB.push({
          keys: [key],
          label: full.charAt(0).toUpperCase() + full.slice(1),
          packageAmount: tax.packageAmount,
          base: tax.base,
          packageLabel: tax.packageLabel,
          price: price,
          generated: true
        });
      }
    }
  }
})();

function findIngredient(name) {
  const normalized = normalizeText(name);
  if (!normalized) return null;
  const padded = ' ' + normalized + ' ';
  let best = null;
  let bestLength = 0;
  for (const item of INGREDIENT_DB) {
    if (!item._nk) item._nk = item.keys.map(normalizeText);
    for (const nk of item._nk) {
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

function fallbackPriceEstimate(name, baseQuantity) {
  const raw = String(name || '').toLowerCase();
  const norm = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const qty = baseQuantity && Number(baseQuantity.amount) > 0 ? Number(baseQuantity.amount) : (Number(baseQuantity) > 0 ? Number(baseQuantity) : 100);

  const categories = [
    { key: 'proteina', re: /(file mignon|picanha|alcatra|contrafile|bacalhau|camarao|salmao|polvo|lula|ostra|mexilhao|atum|lagosta|siri|camar|fil[eé]|picanha)/i, pricePerKg: 79.9, unit: 'g' },
    { key: 'peixe', re: /(tilapia|sardinha|peixe|merluza|corvina|tambaqui|pirarucu|pintado|sarda|anchova|truta)/i, pricePerKg: 34.9, unit: 'g' },
    { key: 'carne', re: /(carne|boi|bovin|frango|coxa|sobrecoxa|asa|peito de frango|suino|porco|pernil|lombo|costela|linguica|lingui[cç]a|bacon|paio|salame|mortadela|presunto|peru|charque|carne seca|carne de sol|acem|musculo|coxao|patinho|alcatra|maminha|cupim|costelinha|torresmo|figado|moela|rabada|ossobuco)/i, pricePerKg: 32.9, unit: 'g' },
    { key: 'laticinio', re: /(queijo|requeijao|requeijão|catupiry|cream cheese|ricota|cottage|coalho|gorgonzola|provolone|prato|mussarela|parmesao|iogurte|leite|creme de leite|nata|chantilly|manteiga|margarina|ovo)/i, pricePerKg: 34.9, unit: 'g' },
    { key: 'fruta', re: /(maca|banana|laranja|limao|tangerina|mexerica|mamao|manga|maracuja|melancia|melao|pera|uva|kiwi|pessego|ameixa|figo|caqui|goiaba|abacaxi|morango|mirtilo|framboesa|amora|cereja|abacate|coco|fruta)/i, pricePerKg: 11.9, unit: 'g' },
    { key: 'legume', re: /(batata|cebola|alho|tomate|cenoura|abobrinha|berinjela|pimentao|pimentão|pepino|alface|rucula|espinafre|brocolis|couve|repolho|vagem|ervilha|milho|abobora|chuchu|beterraba|rabanete|gengibre|salsao|aipo|alho-poro|cebolinha|coentro|salsa|legume|verdura|salada)/i, pricePerKg: 7.9, unit: 'g' },
    { key: 'grao_farinha', re: /(arroz|feijao|feijão|lentilha|grao-de-bico|grao de bico|quinoa|chia|linhaca|aveia|farinha|polvilho|fuba|fubá|tapioca|goma|amido|maisena|macarrao|macarrão|massa|lasanha|nhoque|capeletti|pao|pão|biscoito|bolacha|wafer|sagu|canjica|milho de pipoca|amendoim|castanha|nozes|amendoa|amêndoa|gergelim|semente|granola|cereal|trigo|centeio|cevada|farelo|farinha de rosca)/i, pricePerKg: 12.9, unit: 'g' },
    { key: 'tempero', re: /(sal|acucar|açúcar|tempero|oregano|orégano|manjericao|tomilho|alecrim|louro|cominho|paprica|páprica|curcuma|acafrao|açafrão|noz-moscada|canela|cravo|pimenta-do-reino|pimenta calabresa|pimenta|colorau|erva|especiaria|bicarbonato|cremor tartaro|fermento|baunilha|essencia|corante)/i, pricePerKg: 29.9, unit: 'g' },
    { key: 'molho', re: /(molho|catchup|ketchup|mostarda|maionese|shoyu|vinagre|azeite|oleo|óleo|gordura|banha|dende|dendê|extrato de tomate|polpa de tomate)/i, pricePerKg: 19.9, unit: 'ml' },
    { key: 'doce', re: /(chocolate|acucar de confeiteiro|confeito|granulado|marshmallow|geleia|goiabada|marmelada|mel|melado|rapadura|nutella|avela|pasta de amendoim|doce|sobremesa|calda|caramelo|sorvete|gelatina)/i, pricePerKg: 24.9, unit: 'g' },
    { key: 'bebida', re: /(agua|água|suco|refrigerante|cerveja|vinho|rum|conhaque|vodka|cachaca|cachaça|licor|whisky|espumante|cha|chá|cafe|café|leite de coco|leite de amendoas|bebida)/i, pricePerKg: 14.9, unit: 'ml' },
    { key: 'generico', re: /.*/i, pricePerKg: 15.9, unit: 'g' }
  ];

  let cat = categories[categories.length - 1];
  for (const c of categories) {
    if (c.re.test(norm) || c.re.test(raw)) { cat = c; break; }
  }

  const unit = cat.unit;
  let packageAmount, packageLabel, price;

  if (unit === 'ml') {
    if (qty >= 1000) { packageAmount = 1000; packageLabel = 'garrafa de 1 L'; }
    else if (qty >= 500) { packageAmount = 500; packageLabel = 'frasco de 500 ml'; }
    else { packageAmount = 200; packageLabel = 'frasco de 200 ml'; }
    price = Math.max(3.5, (cat.pricePerKg / 1000) * packageAmount);
  } else if (unit === 'un') {
    packageAmount = 1;
    packageLabel = 'unidade';
    price = Math.max(2.5, cat.pricePerKg / 20);
  } else {
    if (qty >= 1000) { packageAmount = 1000; packageLabel = 'pacote de 1 kg'; }
    else if (qty >= 500) { packageAmount = 500; packageLabel = 'pacote de 500 g'; }
    else if (qty >= 200) { packageAmount = 200; packageLabel = 'pacote de 200 g'; }
    else { packageAmount = 100; packageLabel = 'pacote de 100 g'; }
    price = Math.max(2.5, (cat.pricePerKg / 1000) * packageAmount);
  }

  price = Math.round(price * 100) / 100;

  return {
    packageAmount,
    packageLabel,
    price,
    estimated: true,
    editable: true,
    category: cat.key
  };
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
  if (baseQuantity.base === 'un' && parsed && parsed.unit === 'fatia' && known.base === 'g') {
    return { base: 'g', packageAmount: known.packageAmount, packageLabel: known.packageLabel, convertUnToG: 20 };
  }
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
    normalizeText,
    fallbackPriceEstimate,
    INGREDIENT_DB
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
      if (!parsed.name) continue;
      if (parsed.quantity === null) {
        if (!findIngredient(parsed.name)) continue;
        parsed.quantity = 50; parsed.unit = 'g';
      }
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
        const fb = fallbackPriceEstimate(parsed.name, baseQuantity);
        const fbBase = baseQuantity.base === 'un' ? 'un' : fb.unit;
        entry = {
          name: parsed.name,
          raw: line,
          amount: baseQuantity.amount,
          base: fbBase,
          packageAmount: fbBase === 'un' ? Math.max(1, baseQuantity.amount) : fb.packageAmount,
          packageLabel: fb.packageLabel + ' (estimativa genérica)',
          packagePrice: prices[priceKey] ?? Math.round(fb.price * (UF_FACTOR[uf] || 1) * 100) / 100,
          priceKey: priceKey,
          known: false,
          estimated: true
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
    function collect(node, out) {
      if (!node || typeof node !== 'object') return out;
      if (Array.isArray(node)) { node.forEach((n) => collect(n, out)); return out; }
      out.push(node);
      for (const k of ['@graph','mainEntity','itemListElement','hasPart']) {
        if (node[k]) collect(node[k], out);
      }
      return out;
    }
    for (const script of scripts) {
      try {
        const candidates = collect(JSON.parse(script.textContent), []);
        for (const candidate of candidates) {
          const types = [].concat(candidate['@type'] || []).map((t) => String(t).split('/').pop());
          if (types.includes('Recipe') && candidate.recipeIngredient) {
            const ing = candidate.recipeIngredient;
            const list = Array.isArray(ing) ? ing : [ing];
            const lines = [candidate.name || 'Receita'].concat(list.map((x) =>
              typeof x === 'string' ? x : (x && (x.text || x.name)) || '').filter(Boolean));
            if (lines.length < 2) continue;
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
    const nodes = doc.querySelectorAll('[itemprop="recipeIngredient"], .recipe-ingredients li, .ingredients li, [class*="ingredient"] li, [class*="ingrediente"] li, [id*="ingrediente"] li, [class*="Ingrediente"] li');
    const lines = [...nodes].map((n) => n.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
    let unique = [...new Set(lines)].filter((line) => /\d|uma?\b|meia?\b/i.test(line));
    if (unique.length < 2) {
      const allLis = [...doc.querySelectorAll('li')].map((n) => n.textContent.replace(/\s+/g, ' ').trim());
      unique = [...new Set(allLis)].filter((line) =>
        line.length < 120 && /^(\d|uma?\b|meia?\b|tr[eê]s\b|duas?\b)/i.test(line) &&
        /(x[ií]cara|colher|grama|\bg\b|kg|ml|litro|lata|pacote|caixa|unidade|pitada|dente|fatia|folha)/i.test(line));
    }
    if (unique.length >= 2) {
      const title = (doc.querySelector('h1') || {}).textContent || 'Receita';
      return [title.trim()].concat(unique).join('\n');
    }
    return null;
  }

  function extractRecipeFromMarkdown(text) {
    const lines = text.split('\n').map((l) => l.replace(/!\[[^\]]*\]\([^)]*\)/g, '').trim());
    const start = lines.findIndex((l) => /^#{0,3}\s*ingredientes\b/i.test(l));
    if (start === -1) return null;
    const collected = [];
    for (let i = start + 1; i < lines.length; i++) {
      const line = lines[i];
      if (/^#{1,2}\s/.test(line) && !/ingredientes/i.test(line) && collected.length) break;
      if (/modo de preparo|utens[ií]lios/i.test(line)) break;
      const clean = line.replace(/^[-*•]\s*/, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim();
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
      const text = await response.text();
      return text.slice(0, 2000000);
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

  let extracting = false;
  async function extractFromLink() {
    if (extracting) return;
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
    extracting = true;
    $('extract-link').disabled = true;
    status.textContent = 'Tentando ler a página da receita…';
    showCookLoader();
    // Sites como TudoGostoso bloqueiam a leitura direta de outro domínio (CORS).
    // Tentamos direto e depois por leitores públicos que devolvem a página com permissão de leitura.
    for (const p of [...parsed.searchParams.keys()]) if (/^utm_|^fbclid|^gclid/.test(p)) parsed.searchParams.delete(p);
    parsed.hash = '';
    const encoded = encodeURIComponent(parsed.href);
    const attempts = [
      { url: parsed.href, parse: extractRecipeFromHtml },
      { url: `https://api.allorigins.win/raw?url=${encoded}`, parse: extractRecipeFromHtml },
      { url: `https://api.codetabs.com/v1/proxy?quest=${encoded}`, parse: extractRecipeFromHtml },
      { url: `https://corsproxy.io/?url=${encoded}`, parse: extractRecipeFromHtml },
      { url: `https://proxy.cors.sh/${parsed.href}`, parse: extractRecipeFromHtml },
      { url: `https://api.cors.lol/?url=${encoded}`, parse: extractRecipeFromHtml },
      { url: `https://cors.eu.org/${parsed.href}`, parse: extractRecipeFromHtml },
      { url: `https://proxy.corsfix.com/?${parsed.href}`, parse: extractRecipeFromHtml },
      { url: `https://api.allorigins.win/get?url=${encoded}`, parse: (t) => { try { return extractRecipeFromHtml(JSON.parse(t).contents || ''); } catch { return null; } } },
      { url: `https://r.jina.ai/${encodeURI(parsed.href)}`, parse: extractRecipeFromMarkdown },
      { url: `https://web.archive.org/web/2026/${parsed.href}`, parse: extractRecipeFromHtml },
      { url: `https://api.allorigins.win/raw?url=${encodeURIComponent('https://web.archive.org/web/2026/' + parsed.href)}`, parse: extractRecipeFromHtml },
      { url: `https://r.jina.ai/${encodeURI('https://web.archive.org/web/2026/' + parsed.href)}`, parse: extractRecipeFromMarkdown },
      { url: `https://api.allorigins.win/raw?url=${encodeURIComponent(parsed.href.replace(/\/?$/, '/amp/'))}`, parse: extractRecipeFromHtml },
      { url: `https://r.jina.ai/${encodeURI(parsed.href.replace(/\/?$/, '/amp/'))}`, parse: extractRecipeFromMarkdown }
    ];
    let bestRecipe = null;
    let bestCount = 0;
    const unionLines = new Set();
    for (const attempt of attempts) {
      try {
        const text = await fetchText(attempt.url, 12000);
        const recipe = attempt.parse(text);
        if (recipe) {
          $('recipe-text').value = recipe;
          analyzeRecipe({ scroll: false });
          recipe.split(/\r?\n/).forEach((l) => { if (l.trim()) unionLines.add(l.trim()); });
          if (currentItems.length > bestCount) { bestCount = currentItems.length; bestRecipe = recipe; }
          if (unionLines.size > bestCount && currentItems.length > 0) {
            const merged = [...unionLines].join('\n');
            $('recipe-text').value = merged;
            analyzeRecipe({ scroll: false });
            if (currentItems.length > bestCount) { bestCount = currentItems.length; bestRecipe = merged; }
          }
          if (currentItems.length >= 4) {
            hideCookLoader();
            extracting = false;
            $('extract-link').disabled = false;
            status.textContent = 'Receita extraída do link. Capítulo dois desbloqueado: ajuste tempo, equipamentos e margem.';
            unlockChapters('chapter-two');
            return;
          }
        }
      } catch { /* tenta a próxima rota */ }
    }
    if (bestRecipe && bestCount > 0) {
      $('recipe-text').value = bestRecipe;
      analyzeRecipe({ scroll: false });
      hideCookLoader();
      extracting = false;
      $('extract-link').disabled = false;
      status.textContent = 'Receita extraída do link. Capítulo dois desbloqueado: ajuste tempo, equipamentos e margem.';
      unlockChapters('chapter-two');
      return;
    }
    hideCookLoader();
    extracting = false;
    $('extract-link').disabled = false;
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
      small.textContent = item.known ? item.raw : `${item.raw} — preço estimado genérico, ajuste se quiser`;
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
    if (sebraeClose) sebraeClose.addEventListener('click', () => { $('sebrae-balloon').hidden = true; try { sessionStorage.setItem('sebrae-fechado','1'); } catch {} });
    try { if (sessionStorage.getItem('sebrae-fechado')) $('sebrae-balloon').hidden = true; } catch {}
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