import { useState, useCallback, useMemo } from 'react';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import * as XLSX from 'xlsx';
import {
  Plus, Search, Trash2, Save, CalendarIcon, Loader2, Edit, X, Tag, AlertCircle, Download,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { MoneyInput } from '@/components/MoneyInput';
import { formatearPlaca, validarPlaca } from '@/hooks/usePlacaCliente';
import { useClientesInfo } from '@/hooks/usePlacaCliente';
import { useVerificarReciboEnFuente } from '@/hooks/useRecibo';
import {
  useVentasEnAcopio,
  useCreateVentaAcopio,
  useUpdateVentaAcopio,
  useDeleteVentaAcopio,
} from '@/hooks/useVentasAcopio';

type TipoTransaccion = 'Venta' | 'Transferencia';

interface VentaAcopioForm {
  fecha: Date;
  silice: string;
  recibo: string;
  placa: string;
  nombreCliente: string;
  nitCliente: string;
  cantidadM3: string;
  valorTotal: string;
  tipoTransaccion: TipoTransaccion;
  banco: string;
}

const getEmptyForm = (): VentaAcopioForm => ({
  fecha: new Date(),
  silice: '',
  recibo: '',
  placa: '',
  nombreCliente: '',
  nitCliente: '',
  cantidadM3: '',
  valorTotal: '',
  tipoTransaccion: 'Venta',
  banco: '',
});

const FUENTE_ACOPIO = 'Acopio';

// ── Fila del formulario multi-venta ──────────────────────────────────────────
interface FilaVentaProps {
  index: number;
  venta: VentaAcopioForm;
  onChange: (index: number, campo: keyof VentaAcopioForm, valor: string | Date) => void;
  onRemove: (index: number) => void;
  canRemove: boolean;
  clientesInfo: { nombre: string; nit: string }[];
  onEstadoRecibo: (index: number, duplicado: boolean) => void;
  reciboDuplicadoEnLote: boolean;
  calendarOpen: boolean;
  setCalendarOpen: (open: boolean) => void;
  clientePopoverOpen: boolean;
  setClientePopoverOpen: (open: boolean) => void;
  ignorarId?: string | null;
}

const FilaVenta = ({
  index, venta, onChange, onRemove, canRemove,
  clientesInfo, onEstadoRecibo, reciboDuplicadoEnLote,
  calendarOpen, setCalendarOpen, clientePopoverOpen, setClientePopoverOpen,
  ignorarId,
}: FilaVentaProps) => {
  const { existente: reciboExistente, verificando } = useVerificarReciboEnFuente(
    venta.recibo, FUENTE_ACOPIO, ignorarId
  );
  const reciboDuplicado = !!reciboExistente || reciboDuplicadoEnLote;

  const clientesFiltrados = useMemo(() => {
    if (!venta.nombreCliente) return clientesInfo.slice(0, 8);
    const q = venta.nombreCliente.toLowerCase();
    return clientesInfo.filter(c => c.nombre.toLowerCase().includes(q)).slice(0, 8);
  }, [clientesInfo, venta.nombreCliente]);

  // Informar al padre el estado del recibo
  const prevDuplicado = reciboDuplicado;
  useCallback(() => {
    onEstadoRecibo(index, prevDuplicado);
  }, [index, prevDuplicado, onEstadoRecibo])();

  return (
    <div className="rounded-lg border border-border bg-card/50 p-4 space-y-3">
      {canRemove && (
        <div className="flex justify-end">
          <Button type="button" variant="ghost" size="sm" className="h-6 w-6 p-0 text-muted-foreground hover:text-destructive" onClick={() => onRemove(index)}>
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {/* Fecha */}
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold">Fecha *</Label>
          <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" className="w-full justify-start text-left font-normal text-sm h-9">
                <CalendarIcon className="mr-2 h-3.5 w-3.5" />
                {format(venta.fecha, 'PPP', { locale: es })}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0">
              <Calendar
                mode="single"
                selected={venta.fecha}
                onSelect={d => { if (d) { onChange(index, 'fecha', d); setCalendarOpen(false); } }}
                locale={es}
                initialFocus
              />
            </PopoverContent>
          </Popover>
        </div>

        {/* Tipo de arena */}
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold">Tipo de arena *</Label>
          <Select value={venta.silice} onValueChange={v => onChange(index, 'silice', v)}>
            <SelectTrigger className="h-9 text-sm">
              <SelectValue placeholder="Seleccionar tipo" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Silice A - Peña">Sílice A - Peña</SelectItem>
              <SelectItem value="Silice B - Pozo">Sílice B - Pozo</SelectItem>
              <SelectItem value="Silice C - Arena Fina">Sílice C - Arena Fina</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* N° Recibo */}
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold">N° Recibo *</Label>
          <div className="relative">
            <Input
              placeholder="001"
              value={venta.recibo}
              onChange={e => onChange(index, 'recibo', e.target.value)}
              autoComplete="off"
              className={cn('h-9 text-sm', reciboDuplicado && 'border-red-500 focus-visible:ring-red-500 pr-8')}
            />
            {verificando && <Loader2 className="absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 animate-spin text-muted-foreground" />}
            {!verificando && reciboDuplicado && <AlertCircle className="absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-red-500" />}
          </div>
          {reciboDuplicadoEnLote && <p className="text-[11px] text-red-600">Repetido en este formulario.</p>}
          {reciboExistente && !reciboDuplicadoEnLote && (
            <div className="rounded border border-red-200 bg-red-50 px-2 py-1 text-[11px] text-red-700">
              <span className="font-semibold">Recibo ya registrado.</span>{' '}
              {new Date(reciboExistente.fecha + 'T00:00:00').toLocaleDateString('es-CO')} · {reciboExistente.placa}
            </div>
          )}
        </div>

        {/* Placa */}
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold">Placa *</Label>
          <Input
            placeholder="SWR157"
            value={venta.placa}
            onChange={e => onChange(index, 'placa', formatearPlaca(e.target.value))}
            className={cn('h-9 text-sm font-mono', venta.placa && !validarPlaca(venta.placa) && 'border-destructive')}
          />
        </div>

        {/* Nombre cliente con autocompletado */}
        <div className="space-y-1.5 relative">
          <Label className="text-xs font-semibold">Nombre cliente</Label>
          <Input
            placeholder="Nombre del cliente"
            value={venta.nombreCliente}
            autoComplete="off"
            onChange={e => { onChange(index, 'nombreCliente', e.target.value); setClientePopoverOpen(true); }}
            onFocus={() => setClientePopoverOpen(true)}
            onBlur={() => setTimeout(() => setClientePopoverOpen(false), 150)}
            className="h-9 text-sm"
          />
          {clientePopoverOpen && clientesFiltrados.length > 0 && (
            <div className="absolute z-50 mt-1 w-full rounded-md border border-border bg-popover shadow-md">
              {clientesFiltrados.map(c => (
                <button
                  key={c.nombre}
                  type="button"
                  className="w-full text-left px-3 py-2 text-sm hover:bg-accent flex justify-between gap-2"
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => {
                    onChange(index, 'nombreCliente', c.nombre);
                    if (c.nit) onChange(index, 'nitCliente', c.nit);
                    setClientePopoverOpen(false);
                  }}
                >
                  <span>{c.nombre}</span>
                  {c.nit && <span className="text-xs text-muted-foreground font-mono">{c.nit}</span>}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* NIT */}
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold">NIT cliente</Label>
          <Input
            placeholder="900123456-1"
            value={venta.nitCliente}
            onChange={e => onChange(index, 'nitCliente', e.target.value)}
            className="h-9 text-sm font-mono"
          />
        </div>

        {/* Tipo transacción */}
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold">Tipo de transacción</Label>
          <Select value={venta.tipoTransaccion} onValueChange={v => onChange(index, 'tipoTransaccion', v)}>
            <SelectTrigger className="h-9 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Venta">Venta</SelectItem>
              <SelectItem value="Transferencia">Transferencia</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Banco (solo Transferencia) */}
        {venta.tipoTransaccion === 'Transferencia' && (
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Banco</Label>
            <Select value={venta.banco} onValueChange={v => onChange(index, 'banco', v)}>
              <SelectTrigger className="h-9 text-sm">
                <SelectValue placeholder="Seleccionar banco" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Bancolombia">Bancolombia</SelectItem>
                <SelectItem value="Colpatria">Colpatria</SelectItem>
                <SelectItem value="Davivienda">Davivienda</SelectItem>
                <SelectItem value="Otro">Otro</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}

        {/* Cantidad m³ */}
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold">Cantidad m³ *</Label>
          <Input
            type="number"
            min="0"
            step="0.01"
            placeholder="0.00"
            value={venta.cantidadM3}
            onChange={e => onChange(index, 'cantidadM3', e.target.value)}
            className="h-9 text-sm"
          />
        </div>

        {/* Valor total */}
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold">Valor total *</Label>
          <MoneyInput
            value={venta.valorTotal}
            onChange={v => onChange(index, 'valorTotal', v)}
            placeholder="$0"
          />
        </div>
      </div>
    </div>
  );
};

// ── Componente principal ──────────────────────────────────────────────────────
const VentasAcopio = () => {
  const { data: ventas = [], isLoading, error } = useVentasEnAcopio();
  const createVenta = useCreateVentaAcopio();
  const updateVenta = useUpdateVentaAcopio();
  const deleteVenta = useDeleteVentaAcopio();
  const { data: clientesInfo = [] } = useClientesInfo();

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [ventasEnCurso, setVentasEnCurso] = useState<VentaAcopioForm[]>([getEmptyForm()]);
  const [recibosDuplicados, setRecibosDuplicados] = useState<Record<number, boolean>>({});
  const [openCalendars, setOpenCalendars] = useState<boolean[]>([false]);
  const [openClientePopovers, setOpenClientePopovers] = useState<boolean[]>([false]);
  const [searchTerm, setSearchTerm] = useState('');

  const agregarFila = () => {
    setVentasEnCurso(v => [...v, getEmptyForm()]);
    setOpenCalendars(c => [...c, false]);
    setOpenClientePopovers(p => [...p, false]);
  };

  const eliminarFila = (index: number) => {
    if (ventasEnCurso.length <= 1) return;
    setVentasEnCurso(v => v.filter((_, i) => i !== index));
    setOpenCalendars(c => c.filter((_, i) => i !== index));
    setOpenClientePopovers(p => p.filter((_, i) => i !== index));
  };

  const actualizarCampo = (index: number, campo: keyof VentaAcopioForm, valor: string | Date) => {
    setVentasEnCurso(prev => {
      const next = [...prev];
      next[index] = { ...next[index], [campo]: valor };
      // Limpiar banco si cambia a Venta
      if (campo === 'tipoTransaccion' && valor === 'Venta') {
        next[index].banco = '';
      }
      return next;
    });
  };

  const registrarEstadoRecibo = useCallback((index: number, duplicado: boolean) => {
    setRecibosDuplicados(prev => {
      if (!!prev[index] === duplicado) return prev;
      return { ...prev, [index]: duplicado };
    });
  }, []);

  const recibosRepetidosEnLote = useMemo(() => {
    const vistos = new Map<string, number>();
    const repetidos = new Set<number>();
    ventasEnCurso.forEach((v, i) => {
      const r = v.recibo.trim();
      if (!r) return;
      if (vistos.has(r)) { repetidos.add(i); repetidos.add(vistos.get(r)!); }
      else vistos.set(r, i);
    });
    return repetidos;
  }, [ventasEnCurso]);

  const hayRecibosDuplicados =
    recibosRepetidosEnLote.size > 0 ||
    ventasEnCurso.some((_, i) => recibosDuplicados[i]);

  const validarFila = (v: VentaAcopioForm) =>
    !!(v.silice && v.recibo && v.placa && validarPlaca(v.placa) && v.cantidadM3 && v.valorTotal);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (hayRecibosDuplicados) {
      toast.error('Hay un N° de recibo ya registrado. Corríjalo antes de guardar.');
      return;
    }

    const placasInvalidas = ventasEnCurso.filter(v => v.placa && !validarPlaca(v.placa));
    if (placasInvalidas.length > 0) {
      toast.error(`Placa incompleta (${placasInvalidas.map(v => v.placa).join(', ')}). Debe ser 3 letras y 3 números.`);
      return;
    }

    if (editingId) {
      const v = ventasEnCurso[0];
      if (!validarFila(v)) { toast.error('Complete todos los campos requeridos.'); return; }
      updateVenta.mutate(
        {
          id: editingId,
          venta: {
            fecha: format(v.fecha, 'yyyy-MM-dd'),
            silice: v.silice,
            recibo: v.recibo,
            placa: v.placa.toUpperCase(),
            nombre_cliente: v.nombreCliente || null,
            nit_cliente: v.nitCliente || null,
            cantidad_m3: parseFloat(v.cantidadM3),
            valor_total: parseFloat(v.valorTotal),
            tipo_transaccion: v.tipoTransaccion,
            banco: v.tipoTransaccion === 'Transferencia' ? (v.banco || null) : null,
            concepto: null,
          },
        },
        {
          onSuccess: () => {
            resetForm();
            setShowForm(false);
            setEditingId(null);
          },
        }
      );
      return;
    }

    const validas = ventasEnCurso.filter(validarFila);
    if (validas.length === 0) { toast.error('Complete los campos requeridos en al menos una venta.'); return; }

    const invalidas = ventasEnCurso.length - validas.length;
    if (invalidas > 0) toast.warning(`${invalidas} venta(s) no serán registradas por datos incompletos.`);

    const payload = validas.map(v => ({
      fecha: format(v.fecha, 'yyyy-MM-dd'),
      silice: v.silice,
      recibo: v.recibo,
      placa: v.placa.toUpperCase(),
      nombre_cliente: v.nombreCliente || null,
      nit_cliente: v.nitCliente || null,
      cantidad_m3: parseFloat(v.cantidadM3),
      valor_total: parseFloat(v.valorTotal),
      tipo_transaccion: v.tipoTransaccion,
      banco: v.tipoTransaccion === 'Transferencia' ? (v.banco || null) : null,
      concepto: null,
    }));

    // Insertar en lote
    const primeraMutacion = createVenta.mutateAsync(payload[0]);
    const restantes = payload.slice(1);

    try {
      await primeraMutacion;
      for (const item of restantes) {
        await createVenta.mutateAsync(item);
      }
      resetForm();
      setShowForm(false);
    } catch {
      // El hook ya muestra el toast de error
    }
  };

  const resetForm = () => {
    setVentasEnCurso([getEmptyForm()]);
    setRecibosDuplicados({});
    setOpenCalendars([false]);
    setOpenClientePopovers([false]);
  };

  const handleEdit = (v: typeof ventas[0]) => {
    setEditingId(v.id);
    setVentasEnCurso([{
      fecha: new Date(v.fecha + 'T00:00:00'),
      silice: v.silice,
      recibo: v.recibo,
      placa: v.placa,
      nombreCliente: (v as any).nombre_cliente || '',
      nitCliente: (v as any).nit_cliente || '',
      cantidadM3: v.cantidad_m3.toString(),
      valorTotal: v.valor_total.toString(),
      tipoTransaccion: ((v as any).tipo_transaccion || 'Venta') as TipoTransaccion,
      banco: (v as any).banco || '',
    }]);
    setOpenCalendars([false]);
    setOpenClientePopovers([false]);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = (id: string) => {
    if (!window.confirm('¿Eliminar esta venta?')) return;
    deleteVenta.mutate(id);
  };

  const handleCancel = () => {
    resetForm();
    setShowForm(false);
    setEditingId(null);
  };

  const exportarExcel = () => {
    const datos = filteredSinCruce.map(v => ({
      'Fecha': v.fecha,
      'Sílice': v.silice,
      'N° Recibo': v.recibo,
      'Placa': v.placa,
      'Cliente': (v as any).nombre_cliente || '',
      'NIT': (v as any).nit_cliente || '',
      'Cantidad m³': v.cantidad_m3,
      'Valor Total': v.valor_total,
      'Tipo': (v as any).tipo_transaccion || 'Venta',
      'Banco': (v as any).banco || '',
    }));
    const ws = XLSX.utils.json_to_sheet(datos);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Ventas Acopio');
    XLSX.writeFile(wb, `ventas_acopio_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
  };

  const filtered = ventas.filter(v =>
    !searchTerm ||
    v.recibo.toLowerCase().includes(searchTerm.toLowerCase()) ||
    v.placa.toLowerCase().includes(searchTerm.toLowerCase()) ||
    ((v as any).nombre_cliente || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredSinCruce = filtered.filter(v => (v as any).tipo_transaccion !== 'Cruce de Arena');

  const totalM3 = filteredSinCruce.reduce((s, v) => s + Number(v.cantidad_m3), 0);
  const totalValor = filteredSinCruce.reduce((s, v) => s + Number(v.valor_total), 0);

  if (error) {
    return (
      <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive">
        Error al cargar ventas de acopio: {(error as Error).message}
      </div>
    );
  }

  const isSaving = createVenta.isPending || updateVenta.isPending;

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <Tag className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold font-display">Ventas en acopio</h1>
        </div>
        <p className="text-sm text-muted-foreground">Registro de ventas realizadas desde el punto de acopio.</p>
      </div>

      {/* Totales rápidos */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Registros</p>
          <p className="text-2xl font-bold">{filtered.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">m³ totales</p>
          <p className="text-2xl font-bold">{totalM3.toLocaleString('es-CO')}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Valor total</p>
          <p className="text-xl font-bold">
            {totalValor.toLocaleString('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })}
          </p>
        </Card>
      </div>

      {/* Formulario multi-venta */}
      {showForm && (
        <Card>
          <CardHeader className="pb-4">
            <CardTitle>{editingId ? 'Editar venta' : 'Nuevas ventas en acopio'}</CardTitle>
            <CardDescription>Fuente: {FUENTE_ACOPIO} (automático)</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-3">
              {ventasEnCurso.map((venta, i) => (
                <FilaVenta
                  key={i}
                  index={i}
                  venta={venta}
                  onChange={actualizarCampo}
                  onRemove={eliminarFila}
                  canRemove={ventasEnCurso.length > 1}
                  clientesInfo={clientesInfo}
                  onEstadoRecibo={registrarEstadoRecibo}
                  reciboDuplicadoEnLote={recibosRepetidosEnLote.has(i)}
                  calendarOpen={openCalendars[i] ?? false}
                  setCalendarOpen={open => setOpenCalendars(c => { const n = [...c]; n[i] = open; return n; })}
                  clientePopoverOpen={openClientePopovers[i] ?? false}
                  setClientePopoverOpen={open => setOpenClientePopovers(p => { const n = [...p]; n[i] = open; return n; })}
                  ignorarId={editingId}
                />
              ))}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                {!editingId && (
                  <Button type="button" variant="outline" size="sm" onClick={agregarFila}>
                    <Plus className="h-4 w-4 mr-1" />
                    Agregar otra venta
                  </Button>
                )}
                <div className="flex gap-2 ml-auto">
                  <Button type="button" variant="outline" onClick={handleCancel}>
                    <X className="h-4 w-4 mr-1" />
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={isSaving}>
                    {isSaving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Save className="h-4 w-4 mr-1" />}
                    {editingId ? 'Actualizar' : `Guardar${ventasEnCurso.length > 1 ? ` (${ventasEnCurso.length})` : ''}`}
                  </Button>
                </div>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Tabla de ventas */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Historial de ventas</CardTitle>
              <CardDescription>Todas las ventas registradas desde el acopio</CardDescription>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={exportarExcel} className="gap-2">
                <Download className="h-4 w-4" />
                Excel
              </Button>
              {!showForm && (
                <Button onClick={() => setShowForm(true)}>
                  <Plus className="h-4 w-4 mr-1" />
                  Nueva venta
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar recibo, placa, cliente…"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="pl-9"
            />
          </div>

          {isLoading ? (
            <div className="space-y-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              {searchTerm ? 'No hay ventas que coincidan con la búsqueda.' : 'No hay ventas registradas en el acopio todavía.'}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fecha</TableHead>
                    <TableHead>Sílice</TableHead>
                    <TableHead>N° Recibo</TableHead>
                    <TableHead>Placa</TableHead>
                    <TableHead>Cliente</TableHead>
                    <TableHead>NIT</TableHead>
                    <TableHead className="text-right">m³</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead className="text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map(v => (
                    <TableRow key={v.id}>
                      <TableCell className="whitespace-nowrap text-sm">
                        {format(parseISO(v.fecha), 'd MMM yyyy', { locale: es })}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={
                          v.silice.includes('A') ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : v.silice.includes('B') ? 'bg-purple-50 text-purple-700 border-purple-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }>
                          {v.silice.replace('Silice A - ', '').replace('Silice B - ', '').replace('Silice C - ', '')}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-sm">{v.recibo}</TableCell>
                      <TableCell className="font-mono text-sm">{v.placa}</TableCell>
                      <TableCell className="text-sm text-muted-foreground max-w-28 truncate">
                        {(v as any).nombre_cliente || '—'}
                      </TableCell>
                      <TableCell className="text-sm font-mono text-muted-foreground">
                        {(v as any).nit_cliente || '—'}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{Number(v.cantidad_m3).toLocaleString('es-CO')}</TableCell>
                      <TableCell className="text-right tabular-nums text-sm">
                        {Number(v.valor_total).toLocaleString('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={
                          (v as any).tipo_transaccion === 'Transferencia' ? 'bg-green-50 text-green-700 border-green-200' : ''
                        }>
                          {(v as any).tipo_transaccion || 'Venta'}
                          {(v as any).banco ? ` · ${(v as any).banco}` : ''}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => handleEdit(v)}>
                            <Edit className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm" variant="ghost"
                            className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                            disabled={deleteVenta.isPending}
                            onClick={() => handleDelete(v.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default VentasAcopio;
