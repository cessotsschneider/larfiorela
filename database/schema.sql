-- Schema do banco de dados para o portal Lar Fiorela
-- Criar as tabelas necessárias para gerenciamento de clientes, vendas e insumos

-- Tabela de clientes
CREATE TABLE clientes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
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
  nome VARCHAR(100) NOT NULL,
  cor VARCHAR(7) DEFAULT '#818CF8', -- cor hexadecimal para exibição
  descricao TEXT,
  data_criacao TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Tabela de insumos (matérias-primas para crochê)
CREATE TABLE insumos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome VARCHAR(255) NOT NULL,
  descricao TEXT,
  preco_unitario DECIMAL(10,2) NOT NULL DEFAULT 0,
  unidade_medida VARCHAR(50) DEFAULT 'unidade', -- unidade, gramas, metros, etc.
  estoque_atual DECIMAL(10,2) DEFAULT 0,
  estoque_minimo DECIMAL(10,2) DEFAULT 0,
  fornecedor VARCHAR(255),
  link_compra TEXT,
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
  cliente_id UUID NOT NULL REFERENCES clientes(id) ON DELETE RESTRICT,
  valor_total DECIMAL(10,2) NOT NULL DEFAULT 0,
  valor_custo DECIMAL(10,2) DEFAULT 0, -- custo dos insumos utilizados
  metodo_pagamento VARCHAR(20) NOT NULL DEFAULT 'a_vista', -- a_vista, parcela
  data_venda TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  observacoes TEXT,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Tabela de parcelas de vendas (para vendas parceladas)
CREATE TABLE parcelas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  venda_id UUID NOT NULL REFERENCES vendas(id) ON DELETE CASCADE,
  numero_parcela INTEGER NOT NULL, -- 1, 2, 3...
  total_parcelas INTEGER NOT NULL, -- total de parcelas da venda
  valor DECIMAL(10,2) NOT NULL DEFAULT 0,
  data_vencimento DATE NOT NULL,
  status VARCHAR(20) DEFAULT 'pendente', -- pendente, pago, atrasado
  data_pagamento TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Índices para performance
CREATE INDEX idx_clientes_nome ON clientes(nome);
CREATE INDEX idx_clientes_telefone ON clientes(telefone);
CREATE INDEX idx_vendas_cliente_id ON vendas(cliente_id);
CREATE INDEX idx_vendas_data_venda ON vendas(data_venda);
CREATE INDEX idx_vendas_metodo_pagamento ON vendas(metodo_pagamento);
CREATE INDEX idx_parcelas_venda_id ON parcelas(venda_id);
CREATE INDEX idx_parcelas_status ON parcelas(status);
CREATE INDEX idx_parcelas_data_vencimento ON parcelas(data_vencimento);
CREATE INDEX idx_insumo_etiquetas_insumo_id ON insumo_etiquetas(insumo_id);
CREATE INDEX idx_insumo_etiquetas_etiqueta_id ON insumo_etiquetas(etiqueta_id);

-- Habilitar Row Level Security (RLS)
ALTER TABLE clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE etiquetas ENABLE ROW LEVEL SECURITY;
ALTER TABLE insumos ENABLE ROW LEVEL SECURITY;
ALTER TABLE insumo_etiquetas ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendas ENABLE ROW LEVEL SECURITY;
ALTER TABLE parcelas ENABLE ROW LEVEL SECURITY;

-- Políticas de acesso (permitir todas as operações para simplificar o desenvolvimento inicial)
-- Em produção, ajuste conforme necessário
CREATE POLICY "Allow all access on clientes" ON clientes FOR ALL USING (true);
CREATE POLICY "Allow all access on etiquetas" ON etiquetas FOR ALL USING (true);
CREATE POLICY "Allow all access on insumos" ON insumos FOR ALL USING (true);
CREATE POLICY "Allow all access on insumo_etiquetas" ON insumo_etiquetas FOR ALL USING (true);
CREATE POLICY "Allow all access on vendas" ON vendas FOR ALL USING (true);
CREATE POLICY "Allow all access on parcelas" ON parcelas FOR ALL USING (true);