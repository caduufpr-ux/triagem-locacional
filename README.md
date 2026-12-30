# Triagem locacional

Ferramenta web de triagem locacional para licenciamento ambiental: informa-se a localização de um empreendimento (coordenada, KMZ, KML, shapefile ou GeoJSON) e a página calcula a distância até terras indígenas, aldeias, comunidades quilombolas, faxinais, pescadores artesanais, ilhéus e cipozeiros do Paraná, unidades de conservação federais e estaduais e bens culturais imateriais, comparando as distâncias do Anexo I da Portaria Interministerial nº 60/2015 e do Anexo da Lei nº 15.190/2025.

Tudo roda no navegador; nenhum dado informado sai do computador do usuário.

## Bases (baixadas em 16/12/2026)
- FUNAI — terras indígenas (polígonos e pontos), geoserver
- IBGE — Censo 2022: localidades indígenas e quilombolas; Amazônia Legal 2024; biomas; malhas de UF e municípios 2024
- Fundação Cultural Palmares — comunidades certificadas (posição 14/04/2025)
- INCRA — títulos expedidos às comunidades quilombolas (cruzamento por nome e município)
- INCRA — limites de territórios quilombolas (camada CMR-PUBLICO:lim_quilombolas_a, geoserver do CMR/FUNAI, carga de 28/10/2026): 446 polígonos com a fase do processo; CCDRU em categoria própria
- INCRA — projetos de assentamento (camada CMR-PUBLICO:lim_assentamento_rural_a, geoserver do CMR/FUNAI): 7.450 projetos, todas as modalidades
- CONAQ; Instituto Socioambiental. 2025. Painel Amazônia Quilombola. São Paulo — territórios quilombolas da Amazônia Legal, só polígonos de fontes oficiais (INCRA, IBGE, SICAR, ITERPA, INTERTINS, Prefeitura de Santarém); mapeamentos autônomos não incluídos
- IAT (Paraná) — territórios faxinalenses no CAR de Povos e Comunidades Tradicionais (GeoPR) e ARESUR do ICMS Ecológico 2025/26
- Mapeamento situacional dos faxinais no Paraná (APF/PNCSA, 2008), em Almeida e Souza (org.), Terras de Faxinais, Manaus: Edições da UEA, 2009, p. 113-130 — 227 faxinais com ponto de GPS
- IAT (Paraná) — CAR de Povos e Comunidades Tradicionais (GeoPR): pescadores, ilhéus, cipozeiros, polígonos quilombolas e terras indígenas declaradas
- MMA — Cadastro Nacional de Unidades de Conservação (CNUC), base de 31/07/2026: UCs federais e estaduais
- IPHAN — bens imateriais (SICG)

Triagem preliminar: não substitui a manifestação dos órgãos intervenientes.

## Publicação
Arquivos estáticos; para o GitHub Pages, publicar a raiz do branch `main`.
