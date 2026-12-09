create table if not exists public.legal_policy_versions (
 id bigint generated always as identity primary key,
 slug text not null check (slug in ('privacidade','termos','trocas','entrega','cookies','consumo','identificacao')),
 title text not null check (length(title) between 1 and 150),
 content text not null check (length(content) between 1 and 30000),
 published boolean not null default false,
 created_at timestamptz not null default now()
);
alter table public.legal_policy_versions enable row level security;
revoke all on public.legal_policy_versions from anon, authenticated;
grant select on public.legal_policy_versions to anon, authenticated;
grant insert on public.legal_policy_versions to authenticated;
grant select,insert on public.legal_policy_versions to service_role;
create policy "Public reads published legal versions" on public.legal_policy_versions for select to anon,authenticated using (published);
create policy "Admins read legal drafts" on public.legal_policy_versions for select to authenticated using (public.is_admin((select auth.uid())));
create policy "Admins append legal versions" on public.legal_policy_versions for insert to authenticated with check (public.is_admin((select auth.uid())) and (not published or position('[PREENCHER]' in content)=0));
create index if not exists legal_policy_lookup_idx on public.legal_policy_versions(slug,published,id desc);
alter table public.orders add column if not exists legal_terms_version bigint references public.legal_policy_versions(id), add column if not exists legal_terms_accepted_at timestamptz;
insert into public.legal_policy_versions(slug,title,content,published) values
('privacidade','Política de Privacidade','Esta minuta descreve como o Cervejando com Diego trata dados pessoais. A identificação do controlador e os dados comerciais devem constar na página Identificação do fornecedor.

Dados e finalidades
Tratamos nome, telefone, e-mail, endereço de entrega, informações do pedido e comunicações para atender solicitações, executar compras, entregar produtos, prevenir fraudes e cumprir obrigações legais. A solicitação de eventos pode ser encaminhada ao WhatsApp. Dados de pagamento são processados pelo provedor Stripe; o site não solicita os dados completos do cartão em seus próprios formulários.

Compartilhamento
Podemos compartilhar dados necessários com os prestadores de pagamento, hospedagem, banco de dados, e-mail e transporte, conforme o serviço necessário. Provedores utilizados incluem Stripe, Vercel e Supabase; a lista e operações internacionais devem ser confirmadas antes de publicar.

Retenção e direitos
Os dados são mantidos durante o tempo necessário às finalidades e obrigações legais. O titular pode solicitar confirmação, acesso, correção, informações sobre compartilhamento, eliminação quando cabível e revogação de consentimento pelo e-mail contato@cervejandocomdiego.com.br. A solicitação será avaliada conforme a LGPD.

Segurança e métricas
Usamos medidas de segurança proporcionais ao tratamento. Métricas opcionais dependem da escolha do visitante, conforme a política de cookies. Nenhuma medida oferece garantia absoluta de segurança.',false),
('termos','Termos e Condições de Compra','As compras são destinadas exclusivamente a pessoas com idade legal para aquisição de bebidas alcoólicas. Consulte a identificação do fornecedor e as políticas de privacidade, entrega e devolução antes de concluir o pedido.

Pedidos e pagamentos
Confira os itens, quantidades, valores, endereço e modalidade de entrega antes do pagamento. Disponibilidade, preços, descontos e despesas adicionais são apresentados na oferta e no resumo do pedido. O pagamento é processado pela Stripe nos meios apresentados no checkout. A confirmação do pedido depende da confirmação do pagamento. Se houver indisponibilidade após confirmação, o atendimento oferecerá solução conforme o Código de Defesa do Consumidor, inclusive reembolso quando aplicável.

Entrega e atendimento
As condições e prazos exibidos no checkout e na política de entrega devem ser observados. O cliente pode contatar contato@cervejandocomdiego.com.br ou WhatsApp (16) 99792-7171 para solicitar informações, cancelamento ou exercer os direitos previstos em lei. Nenhuma regra destes termos limita os direitos assegurados ao consumidor.

Consumo responsável
É proibido vender ou entregar bebida alcoólica a crianças e adolescentes. A confirmação declarada pelo usuário não substitui os mecanismos efetivos de aferição de idade legalmente exigíveis.',false),
('trocas','Trocas e Devoluções','Direito de arrependimento
Nas compras realizadas a distância, o consumidor tem sete dias, contados da contratação ou do recebimento, conforme o caso, para exercer o direito de arrependimento previsto no art. 49 do CDC. O procedimento não terá custo para o consumidor e os valores pagos serão restituídos conforme a lei.

Problemas no pedido
Caso receba produto incorreto, avariado, com vazamento ou vício, entre em contato com o atendimento, informe o número do pedido e descreva o ocorrido. Fotos podem facilitar a análise, sem impedir o exercício dos direitos legais. Não consuma produtos com sinais de violação ou dano. As soluções e prazos observarão o CDC.

Solicitação
Envie mensagem para contato@cervejandocomdiego.com.br ou WhatsApp (16) 99792-7171. O atendimento informará a forma de devolução ou coleta, quando cabível, e confirmará a solicitação. O endereço de devolução deverá ser indicado pelo fornecedor. Reembolsos serão providenciados conforme a legislação e o meio de pagamento.',false),
('entrega','Entrega e Frete','Modalidades
A retirada é gratuita. A entrega local em São Carlos tem taxa de R$ 10,00 conforme a configuração atual. Para pedidos locais, a operação prevê pedidos entre 7h e 18h nos dias úteis e entrega no próximo dia útil, observadas as informações exibidas na confirmação.

Outras localidades
Quando disponível, o frete para outras localidades será cotado pelo CEP, considerando produtos, peso, dimensões, embalagem e transportadora. O prazo e valor devem ser informados antes da conclusão. A modalidade só estará disponível para destinos efetivamente atendidos.

Recebimento
Confira endereço, integridade da embalagem e produtos. Em caso de atraso, extravio, avaria ou divergência, contate o atendimento para solução. Bebidas alcoólicas não poderão ser entregues a menores de 18 anos. Não se transfere ao consumidor a responsabilidade legal do fornecedor pela entrega.

Contato: contato@cervejandocomdiego.com.br ou WhatsApp (16) 99792-7171.',false),
('cookies','Política de Cookies','Usamos tecnologias de armazenamento no navegador. As essenciais mantêm a sessão, carrinho, preferências de idade e funcionamento do site. Não são usadas para fins publicitários por padrão.

Métricas opcionais
Quando você autoriza, podemos utilizar identificadores aleatórios de visitante e sessão, dados de navegação, origem de acesso e interações com produtos para medir o desempenho da loja, incluindo Google Analytics quando configurado. Essas tecnologias são opcionais; rejeitá-las não impede a compra.

Preferências
O visitante pode aceitar ou rejeitar métricas no aviso de privacidade e alterar sua escolha em Preferências de cookies no rodapé. A revogação interrompe novas coletas opcionais; dados anteriores são tratados conforme a política de privacidade. O navegador também oferece opções para excluir dados armazenados.

Dúvidas: contato@cervejandocomdiego.com.br.',false),
('consumo','Consumo Responsável','Beba menos, beba melhor.

O Cervejando com Diego promove o conhecimento das cervejas e o consumo responsável. A compra e o recebimento de bebidas alcoólicas são restritos a maiores de 18 anos, conforme a legislação. A loja deve utilizar mecanismos efetivos de verificação de idade quando exigíveis. Não fornecemos bebidas alcoólicas a crianças ou adolescentes.

Se beber, não dirija. Não ofereça bebida alcoólica a menores de idade. Respeite suas condições individuais e orientações de profissionais de saúde. A decisão de não beber deve ser respeitada.',false),
('identificacao','Identificação do fornecedor','Razão social: [PREENCHER]
CNPJ: [PREENCHER]
Endereço comercial: [PREENCHER]
E-mail: contato@cervejandocomdiego.com.br
WhatsApp: (16) 99792-7171
Endereço para devolução: [PREENCHER]',false);