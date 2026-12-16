# Calculadora de Custos por Receita

Webapp que ajuda quem produz comida para vender a precificar uma receita sem chute.

A pessoa informa a cidade e cola o link ou o texto da receita. O app identifica ingredientes e quantidades, estima preços médios da região, mostra quanto comprar em embalagens, kg, litros ou unidades, o investimento necessário, a sobra de cada item, o rendimento, o tempo de preparo e o custo completo com insumos, mão de obra, gás, energia e equipamentos como forno, batedeira e micro-ondas. No fim, sugere o preço de venda total e por unidade com **30% de margem líquida** sobre o preço de venda.

**Webapp:** https://f31p5.github.io/calculadora-custos-receita/

## Como funciona

- Site estático, sem backend, publicado no GitHub Pages.
- O texto da receita é interpretado no navegador, com quantidades em português, frações, xícaras e colheres convertidas para g, ml ou unidades.
- O link da receita é lido quando a página oferece dados estruturados (schema.org/Recipe) e o navegador permite o acesso. Quando o site bloqueia a leitura, o app pede o texto colado.
- Os preços são estimativas médias por UF, com data de referência visível no app, e cada preço pode ser corrigido na tabela. A correção fica salva no navegador da pessoa.
- Nenhuma chave, token ou arquivo `.env` faz parte deste repositório ou do frontend.

## Desenvolvimento

Não há etapa de build. Abra `index.html` no navegador ou sirva a pasta com qualquer servidor estático.

Testes da lógica de parser e cálculo:

```bash
node --test
```

## Limitações conhecidas

- Preços não são ao vivo de supermercado. Não existe API gratuita e confiável de preço por cidade no Brasil, então a base inicial é estimada e editável.
- A extração por link depende do site da receita. Uma fase futura com backend pode extrair qualquer link e atualizar preços por cidade.

## Especificação

A especificação inicial do projeto está em [ESPECIFICACAO.md](ESPECIFICACAO.md).
