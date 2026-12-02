import { useState, useMemo } from 'react';
import { format, parseISO, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
import { es } from 'date-fns/locale';
import * as XLSX from 'xlsx';
import { Check, X, Search, PackageCheck, Loader2, Pencil, CalendarIcon, FilterX, Download } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import { useAcopios, useConfirmarAcopio, useUpdateAcopio } from '@/hooks/useAcopios';
import { CAPACIDAD_M3_ACOPIO } from '@/lib/volquetas';

const AcopioConfirmacion = () => {
  const { data: acopios = [], isLoading, error } = useAcopios();
  const confirmarAcopio = useConfirmarAcopio();
  const updateAcopio = useUpdateAcopio();

  const [searchTerm, setSearchTerm] = useState('');
  const [filtroEstado, setFiltroEstado] = useState<'todos' | 'pendiente' | 'confirmado'>('pendiente');
  const [filterSilice, setFilterSilice] = useState('all');
  const [filterPlaca, setFilterPlaca] = useState('all');
  const [filterFechaInicio, setFilterFechaInicio] = useState<Date | null>(null);
  const [filterFechaFin, setFilterFechaFin] = useState<Date | null>(null);
  const [calendarInicioOpen, setCalendarInicioOpen] = useState(false);
  const [calendarFinOpen, setCalendarFinOpen] = useState(false);
  const [confirmandoId, setConfirmandoId] = useState<string | null>(null);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editandoViajes, setEditandoViajes] = useState('');

  const handleStartEditViajes = (id: string, valorActual: number) => {
    setEditandoId(id);
    setEditandoViajes(String(valorActual));
  };

  const handleSaveViajes = (acopio: (typeof acopios)[0]) => {
    const nuevo = parseInt(editandoViajes, 10);
    setEditandoId(null);
    if (isNaN(nuevo) || nuevo < 1 || nuevo === acopio.cantidad_viajes) return;
    updateAcopio.mutate({
      id: acopio.id,
      acopio: {
        fecha: acopio.fecha,
        fuente: acopio.fuente,
        silice: acopio.silice,
        placa: acopio.placa,
        cantidad_viajes: nuevo,
        confirmado: acopio.confirmado,
      },
    });
  };

  const handleToggleConfirmado = (id: string, actual: boolean | null) => {
    setConfirmandoId(id);
    confirmarAcopio.mutate(
      { id, confirmado: !actual },
      { onSettled: () => setConfirmandoId(null) }
    );
  };

  const placasDisponibles = useMemo(() => {
    const set = new Set(acopios.map(a => a.placa));
    return Array.from(set).sort();
  }, [acopios]);

  const hayFiltrosActivos = filterSilice !== 'all' || filterPlaca !== 'all' ||
    filterFechaInicio !== null || filterFechaFin !== null || searchTerm !== '';

  const limpiarFiltros = () => {
    setSearchTerm('');
    setFilterSilice('all');
    setFilterPlaca('all');
    setFilterFechaInicio(null);
    setFilterFechaFin(null);
  };

  const filtrados = acopios.filter(a => {
    const estadoOk =
      filtroEstado === 'todos' ||
      (filtroEstado === 'pendiente' && !a.confirmado) ||
      (filtroEstado === 'confirmado' && !!a.confirmado);
    const siliceOk = filterSilice === 'all' || a.silice === filterSilice;
    const placaOk = filterPlaca === 'all' || a.placa === filterPlaca;
    const textOk =
      !searchTerm ||
      a.placa.toLowerCase().includes(searchTerm.toLowerCase()) ||
      a.fuente.toLowerCase().includes(searchTerm.toLowerCase()) ||
      a.silice.toLowerCase().includes(searchTerm.toLowerCase());
    const fechaOk = (() => {
      if (!filterFechaInicio && !filterFechaFin) return true;
      if (!a.fecha) return false;
      const fecha = parseISO(a.fecha);
      if (filterFechaInicio && filterFechaFin)
        return isWithinInterval(fecha, { start: startOfDay(filterFechaInicio), end: endOfDay(filterFechaFin) });
      if (filterFechaInicio) return fecha >= startOfDay(filterFechaInicio);
      if (filterFechaFin) return fecha <= endOfDay(filterFechaFin);
      return true;
    })();
    return estadoOk && siliceOk && placaOk && textOk && fechaOk;
  });

  const pendientes = acopios.filter(a => !a.confirmado).length;
  const confirmados = acopios.filter(a => !!a.confirmado).length;

  const exportarExcel = () => {
    const datos = filtrados.map(a => ({
      'Fecha': a.fecha,
      'Fuente': a.fuente,
      'Sílice': a.silice,
      'Placa': a.placa,
      'Viajes': a.cantidad_viajes,
      'm³': CAPACIDAD_M3_ACOPIO * a.cantidad_viajes,
      'Estado': a.confirmado ? 'Confirmado' : 'Pendiente',
    }));
    const ws = XLSX.utils.json_to_sheet(datos);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Confirmación Acopio');
    XLSX.writeFile(wb, `confirmacion_acopio_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
  };

  if (error) {
    return (
      <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive">
        No se pudieron cargar los registros de acopio: {(error as Error).message}
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <PackageCheck className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold font-display">Confirmación de llegada</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Volquetas registradas como enviadas al acopio. Confirma las que ya llegaron.
        </p>
      </div>

      {/* Contadores */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Pendientes</p>
          <p className="text-2xl font-bold text-amber-600">{pendientes}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Confirmados</p>
          <p className="text-2xl font-bold text-green-600">{confirmados}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Total</p>
          <p className="text-2xl font-bold">{acopios.length}</p>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>Registros de acopio</CardTitle>
              <CardDescription>
                Cada fila es un envío registrado. Usa el botón de la última columna para confirmar
                que esa volqueta llegó con la cantidad indicada.
              </CardDescription>
            </div>
            <Button variant="outline" onClick={exportarExcel} className="gap-2 shrink-0">
              <Download className="h-4 w-4" />
              Excel
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Filtros */}
          <div className="flex flex-wrap gap-2">
            {/* Búsqueda texto */}
            <div className="relative flex-1 min-w-44">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar placa, fuente, sílice…"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="pl-9 h-9"
              />
            </div>

            {/* Estado */}
            <Select value={filtroEstado} onValueChange={v => setFiltroEstado(v as typeof filtroEstado)}>
              <SelectTrigger className="w-36 h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pendiente">Pendientes</SelectItem>
                <SelectItem value="confirmado">Confirmados</SelectItem>
                <SelectItem value="todos">Todos</SelectItem>
              </SelectContent>
            </Select>

            {/* Tipo de arena */}
            <Select value={filterSilice} onValueChange={setFilterSilice}>
              <SelectTrigger className="w-44 h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los tipos</SelectItem>
                <SelectItem value="Silice A - Peña">Sílice A - Peña</SelectItem>
                <SelectItem value="Silice B - Pozo">Sílice B - Pozo</SelectItem>
                <SelectItem value="Silice C - Arena Fina">Sílice C - Arena Fina</SelectItem>
              </SelectContent>
            </Select>

            {/* Placa */}
            <Select value={filterPlaca} onValueChange={setFilterPlaca}>
              <SelectTrigger className="w-36 h-9">
                <SelectValue placeholder="Placa" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas las placas</SelectItem>
                {placasDisponibles.map(p => (
                  <SelectItem key={p} value={p}>{p}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Fecha inicio */}
            <Popover open={calendarInicioOpen} onOpenChange={setCalendarInicioOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" className={cn('h-9 px-3 text-sm font-normal', !filterFechaInicio && 'text-muted-foreground')}>
                  <CalendarIcon className="mr-2 h-3.5 w-3.5" />
                  {filterFechaInicio ? format(filterFechaInicio, 'd MMM yyyy', { locale: es }) : 'Desde'}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0">
                <Calendar
                  mode="single"
                  selected={filterFechaInicio ?? undefined}
                  onSelect={d => { setFilterFechaInicio(d ?? null); setCalendarInicioOpen(false); }}
                  locale={es}
                  initialFocus
                />
              </PopoverContent>
            </Popover>

            {/* Fecha fin */}
            <Popover open={calendarFinOpen} onOpenChange={setCalendarFinOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" className={cn('h-9 px-3 text-sm font-normal', !filterFechaFin && 'text-muted-foreground')}>
                  <CalendarIcon className="mr-2 h-3.5 w-3.5" />
                  {filterFechaFin ? format(filterFechaFin, 'd MMM yyyy', { locale: es }) : 'Hasta'}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0">
                <Calendar
                  mode="single"
                  selected={filterFechaFin ?? undefined}
                  onSelect={d => { setFilterFechaFin(d ?? null); setCalendarFinOpen(false); }}
                  locale={es}
                  initialFocus
                />
              </PopoverContent>
            </Popover>

            {/* Limpiar filtros */}
            {hayFiltrosActivos && (
              <Button variant="ghost" size="sm" className="h-9 px-2 text-muted-foreground hover:text-foreground" onClick={limpiarFiltros}>
                <FilterX className="h-4 w-4 mr-1" />
                Limpiar
              </Button>
            )}
          </div>

          {isLoading ? (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
            </div>
          ) : filtrados.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No hay registros que coincidan con los filtros.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fecha</TableHead>
                    <TableHead>Fuente</TableHead>
                    <TableHead>Sílice</TableHead>
                    <TableHead>Placa</TableHead>
                    <TableHead className="text-right">Viajes</TableHead>
                    <TableHead className="text-right">m³</TableHead>
                    <TableHead className="text-center">Estado</TableHead>
                    <TableHead className="text-center">Acción</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtrados.map(a => {
                    const m3 = CAPACIDAD_M3_ACOPIO * a.cantidad_viajes;
                    const estaConfirmado = !!a.confirmado;
                    const cargando = confirmandoId === a.id;
                    return (
                      <TableRow
                        key={a.id}
                        className={cn(estaConfirmado && 'bg-green-50/50 dark:bg-green-950/20')}
                      >
                        <TableCell className="whitespace-nowrap">
                          {a.fecha ? format(parseISO(a.fecha), "d MMM yyyy", { locale: es }) : '—'}
                        </TableCell>
                        <TableCell className="max-w-36 truncate text-xs text-muted-foreground">
                          {a.fuente}
                        </TableCell>
                        <TableCell className="text-xs">
                          {(a.silice ?? '').replace('Silice A - ', '').replace('Silice B - ', '').replace('Silice C - ', '')}
                        </TableCell>
                        <TableCell className="font-mono text-sm">{a.placa}</TableCell>
                        <TableCell className="text-right">
                          {editandoId === a.id ? (
                            <input
                              type="number"
                              min={1}
                              value={editandoViajes}
                              onChange={e => setEditandoViajes(e.target.value)}
                              onBlur={() => handleSaveViajes(a)}
                              onKeyDown={e => {
                                if (e.key === 'Enter') handleSaveViajes(a);
                                if (e.key === 'Escape') setEditandoId(null);
                              }}
                              autoFocus
                              className="w-16 rounded border border-primary px-1 py-0.5 text-right tabular-nums text-sm focus:outline-none"
                            />
                          ) : (
                            <button
                              onClick={() => handleStartEditViajes(a.id, a.cantidad_viajes)}
                              className="inline-flex items-center gap-1 tabular-nums hover:text-primary"
                              title="Editar cantidad de viajes"
                            >
                              <span>{a.cantidad_viajes}</span>
                              <Pencil className="h-3 w-3 opacity-40" />
                            </button>
                          )}
                        </TableCell>
                        <TableCell className="text-right tabular-nums font-medium">
                          {m3.toLocaleString('es-CO')} m³
                        </TableCell>
                        <TableCell className="text-center">
                          {estaConfirmado ? (
                            <Badge className="bg-green-100 text-green-800 border-green-200 hover:bg-green-100">
                              <Check className="h-3 w-3 mr-1" />
                              Llegó
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-amber-700 border-amber-300">
                              Pendiente
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          <Button
                            size="sm"
                            variant={estaConfirmado ? 'outline' : 'default'}
                            className={cn(
                              'h-8 px-3 text-xs',
                              estaConfirmado
                                ? 'text-muted-foreground hover:text-destructive hover:border-destructive'
                                : 'bg-green-600 hover:bg-green-700 text-white'
                            )}
                            disabled={cargando}
                            onClick={() => handleToggleConfirmado(a.id, a.confirmado)}
                          >
                            {cargando ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : estaConfirmado ? (
                              <><X className="h-3 w-3 mr-1" />Deshacer</>
                            ) : (
                              <><Check className="h-3 w-3 mr-1" />Confirmar</>
                            )}
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default AcopioConfirmacion;
