# Piloto Correios — Cervejando com Diego

- Ambiente Preview da branch integracao-melhor-envio. A cotação é simulada no Sandbox e a API rejeita pedidos/pagamentos reais sempre que o piloto está habilitado.
- Serviços: PAC (ID 1) e SEDEX (ID 2), exclusivamente para simulação. Jadlog não é exibida.
- São Carlos: entrega local de R$ 10,00, após identificação pelo CEP. Retirada segue disponível na interface, mas não inicia pagamento no piloto.
- Fora de São Carlos: simulação para 1 a 12 cervejas avulsas de 473 ml em uma única caixa de 26,5 × 20 × 15,7 cm. Peso, dimensões e capacidade vêm da regra salva no admin (site_settings), inicialmente 490 g/lata + 620 g de caixa/proteção, arredondado para cima em 100 g. Validação de volume não comprova material do recipiente; confirmar que são latas.
- Kits e pedidos acima da capacidade cadastrada ficam fora do piloto. Os campos de cadastro logístico do admin foram preservados.
- Cotação lê preços e volumes do catálogo público por chave publicável. Não usa segredo Stripe nem service role Supabase, não cria pedido e não compra etiqueta.
- Variáveis necessárias: MELHOR_ENVIO_ENABLED=true, MELHOR_ENVIO_SANDBOX=true, MELHOR_ENVIO_TOKEN, MELHOR_ENVIO_ORIGIN_CEP, MELHOR_ENVIO_CONTACT_EMAIL, somente Preview.
- Diagnóstico somente leitura e em sandbox: GET /api/create-checkout-session?pilotQuote=1&slug=SLUG&quantity=3&cep=CEP (usa a mesma função de cotação e não realiza pedido).
- Testes locais: node --test tests/correios-pilot.test.js.
- Antes de produção: confirmar CEP de expedição e peso/dimensões reais, transportadora/rota terrestre para bebidas alcoólicas, documentação fiscal, embalagem e proteção, identificação do conteúdo e elegibilidade comercial. Nunca inferir transporte terrestre a partir do nome PAC ou SEDEX. Validar preços e prazos reais, seguro e fluxo de pedido, etiqueta e rastreamento. O piloto permanece bloqueado em produção.
