-- MIGRAÇÃO SEGURA: Produtos e Itens de Venda
-- Não altera nem remove nenhuma tabela ou registro existente.
-- Executar no Supabase SQL Editor antes do deploy das novas telas.

-- 1. Tabela de produtos por negócio
CREATE TABLE IF NOT EXISTS produtos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id UUID NOT NULL REFERENCES negocios(id) ON DELETE CASCADE,
  nome VARCHAR(255) NOT NULL,
  preco_unitario DECIMAL(10,2) NOT NULL DEFAULT 0,
  descricao TEXT,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Tabela de itens vendidos em cada venda (preserva nome e preço no momento da venda)
CREATE TABLE IF NOT EXISTS venda_itens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id UUID NOT NULL REFERENCES negocios(id) ON DELETE CASCADE,
  venda_id UUID NOT NULL REFERENCES vendas(id) ON DELETE CASCADE,
  produto_id UUID REFERENCES produtos(id) ON DELETE SET NULL,
  nome_produto VARCHAR(255) NOT NULL,
  quantidade INTEGER NOT NULL DEFAULT 1,
  preco_unitario DECIMAL(10,2) NOT NULL DEFAULT 0,
  subtotal DECIMAL(10,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Índices para performance
CREATE INDEX IF NOT EXISTS idx_produtos_negocio_id ON produtos(negocio_id);
CREATE INDEX IF NOT EXISTS idx_produtos_ativo ON produtos(ativo);
CREATE INDEX IF NOT EXISTS idx_venda_itens_negocio_id ON venda_itens(negocio_id);
CREATE INDEX IF NOT EXISTS idx_venda_itens_venda_id ON venda_itens(venda_id);
CREATE INDEX IF NOT EXISTS idx_venda_itens_produto_id ON venda_itens(produto_id);

-- 4. Habilitar RLS
ALTER TABLE produtos ENABLE ROW LEVEL SECURITY;
ALTER TABLE venda_itens ENABLE ROW LEVEL SECURITY;

-- 5. Políticas de acesso (idempotente, sem usar DROP)
DO $$
BEGIN
  BEGIN
    CREATE POLICY "Allow all access on produtos" ON produtos FOR ALL USING (true) WITH CHECK (true);
  EXCEPTION WHEN duplicate_object THEN
    NULL;
  END;

  BEGIN
    CREATE POLICY "Allow all access on venda_itens" ON venda_itens FOR ALL USING (true) WITH CHECK (true);
  EXCEPTION WHEN duplicate_object THEN
    NULL;
  END;
END $$;

-- 6. Permissões para roles anon e authenticated
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE produtos TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE venda_itens TO anon, authenticated;

-- 7. Atualiza o cache da API do Supabase
NOTIFY pgrst, 'reload schema';
