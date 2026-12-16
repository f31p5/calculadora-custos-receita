# Calculadora de Custos por Receita — especificação inicial

Tema do PEX 1 definido por Felippe em 15/12/2026, substituindo a base aberta de Libras.
Destino: repositório no GitHub de Felippe, webapp no GitHub Pages, sem `.env` nem chaves publicadas.

## Problema

Quem produz comida para vender costuma precificar no chute, sem somar insumos, mão de obra, gás, energia e uso de equipamentos. O webapp recebe a cidade e a receita (link ou texto), identifica ingredientes e quantidades, estima preços médios locais e devolve custo completo, investimento, sobras, rendimento e preço de venda com 30% de margem líquida.

## Entradas

- Cidade e UF da pessoa.
- Link da receita ou texto colado da receita.
- Ajustes opcionais: rendimento (unidades ou peso), valor da hora de trabalho, tarifa de energia (R$/kWh), preço do botijão de gás, tempos de preparo e de cada equipamento, embalagem, margem desejada (padrão 30%).

## Saídas

- Ingredientes identificados, com quantidade da receita normalizada em g, ml ou unidades.
- Quanto comprar de cada item: embalagens, kg, litros ou unidades.
- Investimento para comprar as embalagens e custo proporcional do que a receita consome.
- Sobra de cada item, em quantidade e em valor.
- Rendimento em unidades ou peso e custo por unidade.
- Tempo total, tempo ativo de preparo e tempo de cada equipamento.
- Custos separados: insumos, mão de obra, energia elétrica, gás, embalagem e outros.
- Preço de venda sugerido, total e por unidade, com lucro líquido de 30% sobre o preço de venda: `preço = custo total / (1 - 0,30)`.
- Aviso claro de que preços e tempos são estimativas editáveis.

## Como funciona no GitHub Pages (MVP)

O Pages é estático, sem backend e sem chave secreta no frontend. Portanto:

- Texto colado: parser em JavaScript no navegador interpreta quantidades em português, frações, xícaras, colheres e unidades, convertendo para g, ml ou unidades com tabela de densidades.
- Link: o app tenta ler os dados estruturados da página da receita (schema.org/Recipe em JSON-LD). Navegadores bloqueiam a leitura direta de muitos sites (CORS), então quando a extração falhar o app pede para colar o texto da receita, sem travar o uso. Extração universal de qualquer link exige backend e fica para uma fase futura.
- Preço médio por cidade: base de preços médios por UF/região versionada no repositório, com fonte e data, ajustável item a item pela pessoa e salva no navegador. Não existe API gratuita e confiável de preço de supermercado por cidade no Brasil, então o app mostra a origem e a data de cada preço em vez de fingir precisão. Fase futura: backend com coleta ou base colaborativa de preços.
- Energia: potência do equipamento em kW vezes horas de uso vezes tarifa R$/kWh.
- Gás: consumo estimado do fogão/forno em kg/h vezes horas vezes preço do kg do GLP (botijão dividido por 13 kg).
- Mão de obra: tempo ativo vezes valor da hora informado.
- Compra: embalagens necessárias são o teto de quantidade da receita dividido pelo tamanho da embalagem. Sobra é o comprado menos o consumido.

## Telas do MVP

1. Entrada: cidade/UF, link ou texto da receita, botão calcular.
2. Revisão: ingredientes e quantidades editáveis, preços médios editáveis, rendimento, tempos e equipamentos.
3. Resultado: investimento, custo completo detalhado, sobras, rendimento, preço sugerido total e por unidade, lucro.
4. Exportar: imprimir ou salvar o resumo da precificação.

## Fases

- MVP: texto colado, tentativa de extração por link com fallback, base de preços por UF editável, cálculo completo, Pages no ar.
- Fase 2: backend leve para extrair qualquer link e atualizar preços por cidade, histórico de receitas e preços da pessoa.
- Fase 3: base colaborativa de preços, leitura de nota fiscal ou código de barras, relatórios de produção.

## Regras do projeto

- Repositório no GitHub de Felippe, um por projeto, nome e visibilidade confirmados antes de criar.
- `.gitignore` desde o primeiro commit, nenhum `.env`, chave ou token no repositório nem no frontend.
- DeepSeek flash como braço de execução nas tarefas complexas, com Muse coordenando, revisando e testando.
- Webapp publicado no GitHub Pages, com link no README e verificação da página no ar a cada deploy.
