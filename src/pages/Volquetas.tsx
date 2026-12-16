import { useState } from 'react';
import { Plus, Truck, CheckCircle2, XCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  useTodasVolquetas,
  useAgregarVolqueta,
  useToggleVolqueta,
} from '@/hooks/useVolquetas';
import { formatearPlaca, validarPlaca } from '@/lib/placas';
import { getCapacidadVolqueta, getPlacasDisponibles } from '@/lib/volquetas';

const Volquetas = () => {
  const [nuevaPlaca, setNuevaPlaca] = useState('');
  const [error, setError] = useState('');

  const { data: dbVolquetas = [], isLoading } = useTodasVolquetas();
  const agregar = useAgregarVolqueta();
  const toggle = useToggleVolqueta();

  // Merge DB rows + static-only plates into one unified list
  const dbPlacas = new Set(dbVolquetas.map(v => v.placa));
  const soloEnCodigo = getPlacasDisponibles()
    .filter(p => !dbPlacas.has(p))
    .map(p => ({ id: null as null, placa: p, activa: true, solo_codigo: true }));

  const filas = [
    ...dbVolquetas.map(v => ({ ...v, solo_codigo: false })),
    ...soloEnCodigo,
  ].sort((a, b) => a.placa.localeCompare(b.placa));

  const handleAgregar = async () => {
    setError('');
    if (!validarPlaca(nuevaPlaca)) {
      setError('Formato inválido. Debe ser 3 letras + 3 dígitos (ej. ABC123).');
      return;
    }
    if (dbPlacas.has(nuevaPlaca)) {
      setError('Esta placa ya está registrada en la base de datos.');
      return;
    }
    try {
      await agregar.mutateAsync(nuevaPlaca);
      setNuevaPlaca('');
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleToggle = async (id: string, activa: boolean) => {
    await toggle.mutateAsync({ id, activa: !activa });
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center gap-3">
        <Truck className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-display font-bold">Gestión de Volquetas</h1>
      </div>

      {/* Agregar placa */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Agregar nueva placa</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-3 items-start">
            <div className="flex flex-col gap-1">
              <Input
                placeholder="ABC123"
                value={nuevaPlaca}
                onChange={e => {
                  setError('');
                  setNuevaPlaca(formatearPlaca(e.target.value));
                }}
                onKeyDown={e => e.key === 'Enter' && handleAgregar()}
                className="w-36 font-mono uppercase"
                maxLength={6}
              />
              {error && <p className="text-xs text-destructive">{error}</p>}
            </div>
            <Button onClick={handleAgregar} disabled={agregar.isPending || !nuevaPlaca}>
              <Plus className="h-4 w-4 mr-1" />
              Agregar
            </Button>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            Las placas nuevas quedan con capacidad predeterminada de 7 m³.
          </p>
        </CardContent>
      </Card>

      {/* Lista de placas */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Flota registrada ({filas.filter(f => f.activa).length} activas)
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Cargando…</p>
          ) : (
            <div className="divide-y">
              {filas.map(fila => (
                <div
                  key={fila.placa}
                  className="flex items-center justify-between py-2.5"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-semibold text-sm w-20">
                      {fila.placa}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {getCapacidadVolqueta(fila.placa)} m³
                    </span>
                    {fila.solo_codigo && (
                      <Badge variant="outline" className="text-xs">
                        solo código
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={fila.activa ? 'default' : 'secondary'}
                      className="text-xs"
                    >
                      {fila.activa ? 'Activa' : 'Inactiva'}
                    </Badge>
                    {!fila.solo_codigo && fila.id && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        title={fila.activa ? 'Desactivar' : 'Activar'}
                        disabled={toggle.isPending}
                        onClick={() => handleToggle(fila.id!, fila.activa)}
                      >
                        {fila.activa ? (
                          <XCircle className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4 text-muted-foreground hover:text-green-600" />
                        )}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default Volquetas;
