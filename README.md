# Lar Fiorela - Portal de Gerenciamento

Portal de gerenciamento para o Lar Fiorela, especializado em trabalho manual com crochê.

## Funcionalidades

- Gerenciamento de clientes
- Controle de vendas (a vista e parceladas)
- Gerenciamento de insumos com etiquetas
- Análise de lucratividade e relatórios
- Dashboard com métricas em tempo real

## Tecnologias

- Next.js 14
- TypeScript
- Tailwind CSS
- Supabase (banco de dados)
- React Hook Form
- Zod (validação)

## Como rodar

1. Instale as dependências:
   ```bash
   npm install
   ```

2. Configure as variáveis de ambiente no arquivo .env.local:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=seu_url_supabase
   NEXT_PUBLIC_SUPABASE_ANON_KEY=sua_chave_anon
   ```

3. Inicie o projeto:
   ```bash
   npm run dev
   ```

## Estrutura de Pastas

- `app/` - Páginas e componentes React
- `lib/` - Utilitários e configurações
- `components/` - Componentes reutilizáveis
- `database/` - Scripts SQL para o Supabase
- `public/` - Arquivos estáticos (logo, imagens)

## Próximos Passos

- Implementar autenticação com Supabase Auth
- Criar rotas protegidas
- Desenvolver os módulos de clientes, vendas, insumos
- Configurar deploy no Vercel