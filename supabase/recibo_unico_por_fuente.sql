-- Cambia la unicidad del N° de recibo de global a por fuente.
-- Antes: un recibo no podía repetirse en NINGUNA venta.
-- Después: un recibo puede repetirse si las ventas tienen distinta fuente
--          (p. ej. recibo 001 en 'Mina' y 001 en 'Acopio' son válidos).

-- 1. Eliminar trigger/función anterior de unicidad global
DROP TRIGGER IF EXISTS ventas_recibo_unico ON ventas;
DROP FUNCTION IF EXISTS check_recibo_unico();

-- 2. Crear función que valida unicidad dentro de la misma fuente
CREATE OR REPLACE FUNCTION check_recibo_unico_por_fuente()
RETURNS TRIGGER AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM ventas
    WHERE recibo = NEW.recibo
      AND fuente  = NEW.fuente
      AND id     <> NEW.id
  ) THEN
    RAISE EXCEPTION 'El N° de recibo % ya existe en la fuente %', NEW.recibo, NEW.fuente;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 3. Crear nuevo trigger (INSERT y UPDATE)
CREATE TRIGGER ventas_recibo_unico_por_fuente
  BEFORE INSERT OR UPDATE ON ventas
  FOR EACH ROW
  EXECUTE FUNCTION check_recibo_unico_por_fuente();
