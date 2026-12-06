-- Schema do banco de dados para o portal Lar Fiorela
-- Criar as tabelas necessárias para gerenciamento de clientes, vendas e insumos
-- VERSÃO ATUALIZADA: Suporte a múltiplos negócios, controle financeiro simplificado

-- Tabela de negócios (empresas do cliente)
CREATE TABLE negocios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome VARCHAR(255) NOT NULL,
  descricao TEXT,
  cor_tema VARCHAR(7) DEFAULT '#6366F1', -- cor hex para identificação visual
  ativo BOOLEAN DEFAULT true,
  data_criacao TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Tabela de clientes
CREATE TABLE clientes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id UUID NOT NULL REFERENCES negocios(id) ON DELETE CASCADE,
  nome VARCHAR(255) NOT NULL,
  telefone VARCHAR(20),
  email VARCHAR(255),
  endereco TEXT,
  cidade VARCHAR(100),
  estado VARCHAR(2),
  cep VARCHAR(10),
  observacoes TEXT,
  data_cadastro TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Tabela de etiquetas para insumos
CREATE TABLE etiquetas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id UUID NOT NULL REFERENCES negocios(id) ON DELETE CASCADE,
  nome VARCHAR(100) NOT NULL,
  cor VARCHAR(7) DEFAULT '#818CF8',
  descricao TEXT,
  data_criacao TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Tabela de insumos (matérias-primas para crochê) - SEM estoque_atual/minimo
CREATE TABLE insumos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id UUID NOT NULL REFERENCES negocios(id) ON DELETE CASCADE,
  nome VARCHAR(255) NOT NULL,
  descricao TEXT,
  preco_unitario DECIMAL(10,2) NOT NULL DEFAULT 0,
  unidade_medida VARCHAR(50) DEFAULT 'unidade',
  fornecedor VARCHAR(255),
  link_compra TEXT,
  atalho BOOLEAN DEFAULT false, -- atalho para compras rápidas
  observacoes TEXT,
  data_cadastro TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Tabela de relacionamento entre insumos e etiquetas (muitos para muitos)
CREATE TABLE insumo_etiquetas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  insumo_id UUID NOT NULL REFERENCES insumos(id) ON DELETE CASCADE,
  etiqueta_id UUID NOT NULL REFERENCES etiquetas(id) ON DELETE CASCADE,
  data_adicao TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(insumo_id, etiqueta_id)
);

-- Tabela de vendas
CREATE TABLE vendas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id UUID NOT NULL REFERENCES negocios(id) ON DELETE CASCADE,
  cliente_id UUID NOT NULL REFERENCES clientes(id) ON DELETE RESTRICT,
  valor_total DECIMAL(10,2) NOT NULL DEFAULT 0,
  metodo_pagamento VARCHAR(20) NOT NULL DEFAULT 'a_vista',
  data_venda TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  data_entrega_prevista DATE, -- data prevista para entrega
  status VARCHAR(20) DEFAULT 'a_fazer', -- a_fazer, produzindo, produzido, entregue
  observacoes TEXT,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Tabela de parcelas de vendas
CREATE TABLE parcelas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id UUID NOT NULL REFERENCES negocios(id) ON DELETE CASCADE,
  venda_id UUID NOT NULL REFERENCES vendas(id) ON DELETE CASCADE,
  numero_parcela INTEGER NOT NULL,
  total_parcelas INTEGER NOT NULL,
  valor DECIMAL(10,2) NOT NULL DEFAULT 0,
  data_vencimento DATE NOT NULL,
  status VARCHAR(20) DEFAULT 'pendente',
  data_pagamento TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- NOVA: Tabela de compras/gastos de insumos (para relatório financeiro)
CREATE TABLE compras_insumos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id UUID NOT NULL REFERENCES negocios(id) ON DELETE CASCADE,
  insumo_id UUID REFERENCES insumos(id) ON DELETE SET NULL,
  nome_insumo VARCHAR(255) NOT NULL, -- nome livre caso insumo não exista
  quantidade DECIMAL(10,2) NOT NULL DEFAULT 0,
  valor_total DECIMAL(10,2) NOT NULL DEFAULT 0,
  fornecedor VARCHAR(255),
  data_compra DATE NOT NULL DEFAULT CURRENT_DATE,
  observacoes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Índices para performance
CREATE INDEX idx_negocios_ativo ON negocios(ativo);
CREATE INDEX idx_clientes_negocio_id ON clientes(negocio_id);
CREATE INDEX idx_clientes_nome ON clientes(nome);
CREATE INDEX idx_clientes_telefone ON clientes(telefone);
CREATE INDEX idx_vendas_negocio_id ON vendas(negocio_id);
CREATE INDEX idx_vendas_cliente_id ON vendas(cliente_id);
CREATE INDEX idx_vendas_data_venda ON vendas(data_venda);
CREATE INDEX idx_vendas_status ON vendas(status);
CREATE INDEX idx_vendas_data_entrega_prevista ON vendas(data_entrega_prevista);
CREATE INDEX idx_insumos_atalho ON insumos(atalho);
CREATE INDEX idx_parcelas_negocio_id ON parcelas(negocio_id);
CREATE INDEX idx_parcelas_venda_id ON parcelas(venda_id);
CREATE INDEX idx_parcelas_status ON parcelas(status);
CREATE INDEX idx_parcelas_data_vencimento ON parcelas(data_vencimento);
CREATE INDEX idx_insumo_etiquetas_insumo_id ON insumo_etiquetas(insumo_id);
CREATE INDEX idx_insumo_etiquetas_etiqueta_id ON insumo_etiquetas(etiqueta_id);
CREATE INDEX idx_etiquetas_negocio_id ON etiquetas(negocio_id);
CREATE INDEX idx_compras_insumos_negocio_id ON compras_insumos(negocio_id);
CREATE INDEX idx_compras_insumos_insumo_id ON compras_insumos(insumo_id);
CREATE INDEX idx_compras_insumos_data_compra ON compras_insumos(data_compra);

-- Habilitar Row Level Security (RLS)
ALTER TABLE negocios ENABLE ROW LEVEL SECURITY;
ALTER TABLE clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE etiquetas ENABLE ROW LEVEL SECURITY;
ALTER TABLE insumos ENABLE ROW LEVEL SECURITY;
ALTER TABLE insumo_etiquetas ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendas ENABLE ROW LEVEL SECURITY;
ALTER TABLE parcelas ENABLE ROW LEVEL SECURITY;
ALTER TABLE compras_insumos ENABLE ROW LEVEL SECURITY;

-- Políticas de acesso (permitir todas as operações para anon/authenticated)
CREATE POLICY "Allow all access on negocios" ON negocios FOR ALL USING (true);
CREATE POLICY "Allow all access on clientes" ON clientes FOR ALL USING (true);
CREATE POLICY "Allow all access on etiquetas" ON etiquetas FOR ALL USING (true);
CREATE POLICY "Allow all access on insumos" ON insumos FOR ALL USING (true);
CREATE POLICY "Allow all access on insumo_etiquetas" ON insumo_etiquetas FOR ALL USING (true);
CREATE POLICY "Allow all access on vendas" ON vendas FOR ALL USING (true);
CREATE POLICY "Allow all access on parcelas" ON parcelas FOR ALL USING (true);
CREATE POLICY "Allow all access on compras_insumos" ON compras_insumos FOR ALL USING (true);

-- Conceder permissões básicas ao role anon e authenticated
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;