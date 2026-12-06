-- MIGRAÇÃO SEGURA: Executar no Supabase SQL Editor
-- Este script verifica se tabelas/colunas existem antes de criar/alterar

-- 1. Tabela negocios (cria só se não existir)
CREATE TABLE IF NOT EXISTS negocios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome VARCHAR(255) NOT NULL,
  descricao TEXT,
  cor_tema VARCHAR(7) DEFAULT '#6366F1',
  ativo BOOLEAN DEFAULT true,
  data_criacao TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Adicionar negocio_id nas tabelas existentes (se não existir)
DO $$
BEGIN
  -- clientes
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='clientes' AND column_name='negocio_id') THEN
    ALTER TABLE clientes ADD COLUMN negocio_id UUID REFERENCES negocios(id) ON DELETE CASCADE;
  END IF;

  -- vendas
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='vendas' AND column_name='negocio_id') THEN
    ALTER TABLE vendas ADD COLUMN negocio_id UUID REFERENCES negocios(id) ON DELETE CASCADE;
  END IF;

  -- parcelas
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='parcelas' AND column_name='negocio_id') THEN
    ALTER TABLE parcelas ADD COLUMN negocio_id UUID REFERENCES negocios(id) ON DELETE CASCADE;
  END IF;

  -- insumos
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='insumos' AND column_name='negocio_id') THEN
    ALTER TABLE insumos ADD COLUMN negocio_id UUID REFERENCES negocios(id) ON DELETE CASCADE;
  END IF;

  -- etiquetas
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='etiquetas' AND column_name='negocio_id') THEN
    ALTER TABLE etiquetas ADD COLUMN negocio_id UUID REFERENCES negocios(id) ON DELETE CASCADE;
  END IF;
END $$;

-- 3. Remover estoque_atual e estoque_minimo de insumos (se existirem)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='insumos' AND column_name='estoque_atual') THEN
    ALTER TABLE insumos DROP COLUMN estoque_atual;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='insumos' AND column_name='estoque_minimo') THEN
    ALTER TABLE insumos DROP COLUMN estoque_minimo;
  END IF;
END $$;

-- 3b. Remover valor_custo de vendas (se existir)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='vendas' AND column_name='valor_custo') THEN
    ALTER TABLE vendas DROP COLUMN valor_custo;
  END IF;
END $$;

-- 3c. Adicionar atalho em insumos (se não existir)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='insumos' AND column_name='atalho') THEN
    ALTER TABLE insumos ADD COLUMN atalho BOOLEAN DEFAULT false;
  END IF;
END $$;

-- 3d. Adicionar status e data_entrega_prevista em vendas (se não existirem)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='vendas' AND column_name='status') THEN
    ALTER TABLE vendas ADD COLUMN status VARCHAR(20) DEFAULT 'a_fazer';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='vendas' AND column_name='data_entrega_prevista') THEN
    ALTER TABLE vendas ADD COLUMN data_entrega_prevista DATE;
  END IF;
END $$;

-- 4. Tabela compras_insumos (cria só se não existir)
CREATE TABLE IF NOT EXISTS compras_insumos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id UUID NOT NULL REFERENCES negocios(id) ON DELETE CASCADE,
  insumo_id UUID REFERENCES insumos(id) ON DELETE SET NULL,
  nome_insumo VARCHAR(255) NOT NULL,
  quantidade DECIMAL(10,2) NOT NULL DEFAULT 0,
  valor_total DECIMAL(10,2) NOT NULL DEFAULT 0,
  fornecedor VARCHAR(255),
  data_compra DATE NOT NULL DEFAULT CURRENT_DATE,
  observacoes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 5. Índices (cria só se não existirem)
CREATE INDEX IF NOT EXISTS idx_negocios_ativo ON negocios(ativo);
CREATE INDEX IF NOT EXISTS idx_clientes_negocio_id ON clientes(negocio_id);
CREATE INDEX IF NOT EXISTS idx_vendas_negocio_id ON vendas(negocio_id);
CREATE INDEX IF NOT EXISTS idx_parcelas_negocio_id ON parcelas(negocio_id);
CREATE INDEX IF NOT EXISTS idx_insumos_negocio_id ON insumos(negocio_id);
CREATE INDEX IF NOT EXISTS idx_etiquetas_negocio_id ON etiquetas(negocio_id);
CREATE INDEX IF NOT EXISTS idx_compras_insumos_negocio_id ON compras_insumos(negocio_id);
CREATE INDEX IF NOT EXISTS idx_compras_insumos_insumo_id ON compras_insumos(insumo_id);
CREATE INDEX IF NOT EXISTS idx_compras_insumos_data_compra ON compras_insumos(data_compra);

-- 6. RLS (habilita se não estiver habilitado)
ALTER TABLE negocios ENABLE ROW LEVEL SECURITY;
ALTER TABLE clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE etiquetas ENABLE ROW LEVEL SECURITY;
ALTER TABLE insumos ENABLE ROW LEVEL SECURITY;
ALTER TABLE insumo_etiquetas ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendas ENABLE ROW LEVEL SECURITY;
ALTER TABLE parcelas ENABLE ROW LEVEL SECURITY;
ALTER TABLE compras_insumos ENABLE ROW LEVEL SECURITY;

-- 7. Políticas (remove antigas e cria novas)
DROP POLICY IF EXISTS "Allow all access on negocios" ON negocios;
DROP POLICY IF EXISTS "Allow all access on clientes" ON clientes;
DROP POLICY IF EXISTS "Allow all access on etiquetas" ON etiquetas;
DROP POLICY IF EXISTS "Allow all access on insumos" ON insumos;
DROP POLICY IF EXISTS "Allow all access on insumo_etiquetas" ON insumo_etiquetas;
DROP POLICY IF EXISTS "Allow all access on vendas" ON vendas;
DROP POLICY IF EXISTS "Allow all access on parcelas" ON parcelas;
DROP POLICY IF EXISTS "Allow all access on compras_insumos" ON compras_insumos;

CREATE POLICY "Allow all access on negocios" ON negocios FOR ALL USING (true);
CREATE POLICY "Allow all access on clientes" ON clientes FOR ALL USING (true);
CREATE POLICY "Allow all access on etiquetas" ON etiquetas FOR ALL USING (true);
CREATE POLICY "Allow all access on insumos" ON insumos FOR ALL USING (true);
CREATE POLICY "Allow all access on insumo_etiquetas" ON insumo_etiquetas FOR ALL USING (true);
CREATE POLICY "Allow all access on vendas" ON vendas FOR ALL USING (true);
CREATE POLICY "Allow all access on parcelas" ON parcelas FOR ALL USING (true);
CREATE POLICY "Allow all access on compras_insumos" ON compras_insumos FOR ALL USING (true);

-- 8. Grants (sempre seguro executar)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- 9. Atualizar registros existentes sem negocio_id (opcional - vincula a um negócio padrão)
-- Se já existem dados, cria um negócio padrão e vincula
DO $$
DECLARE
  v_negocio_id UUID;
BEGIN
  -- Verifica se já existe algum negócio
  SELECT id INTO v_negocio_id FROM negocios LIMIT 1;
  
  -- Se não existe, cria um padrão
  IF v_negocio_id IS NULL THEN
    INSERT INTO negocios (nome, descricao, cor_tema) 
    VALUES ('Negócio Principal', 'Negócio criado automaticamente na migração', '#6366F1')
    RETURNING id INTO v_negocio_id;
  END IF;

  -- Vincula registros órfãos
  UPDATE clientes SET negocio_id = v_negocio_id WHERE negocio_id IS NULL;
  UPDATE vendas SET negocio_id = v_negocio_id WHERE negocio_id IS NULL;
  UPDATE parcelas SET negocio_id = v_negocio_id WHERE negocio_id IS NULL;
  UPDATE insumos SET negocio_id = v_negocio_id WHERE negocio_id IS NULL;
  UPDATE etiquetas SET negocio_id = v_negocio_id WHERE negocio_id IS NULL;
END $$;