import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { traerTodo } from '@/lib/fetchTodo';
import { clasificarPorCapacidad } from '@/lib/simulador';
import {
  calcularM3PorMovimiento,
  getCapacidadVolqueta,
  esDestinoAlmacenamiento,
  CAPACIDAD_M3_ACOPIO,
} from '@/lib/volquetas';

export interface DashboardFiltros {
  fechaInicio: string;
  fechaFin: string;
  tipoSilice: string;
  tipoTransaccion: string;
  fuente: string;
}

export interface ResumenPorFuente {
  fuente: string;
  registros: number;
  m3Facturados: number;
  m3Entregados: number;
  valorTotal: number;
}

export interface ResumenVentas {
  totalRegistros: number;
  totalM3Vendidos: number;   // suma de cantidad_m3 del recibo
  totalM3Entregados: number; // totalM3Vendidos + 1 por cada venta (m³ de yapa). Solo la pata de clientes.
  totalValor: number;
  porTipo: { tipo: string; registros: number; valor: number }[];
  porSilice: { silice: string; registros: number; m3Vendidos: number; m3Entregados: number }[];
}

export const PRECIO_M3: Record<string, number> = {
  'Silice B - Pozo': 85000,
  'Silice A - Peña': 75000,
  'Silice C - Arena Fina': 180000,
};

export interface ResumenAcopio {
  totalRegistros: number;
  totalViajes: number;
  totalM3: number;
  totalValor: number;
  porSilice: { silice: string; viajes: number; m3: number; valor: number }[];
  porFuente: { fuente: string; viajes: number }[];
}

/**
 * Nombre comercial del tamaño de la volqueta. Se usa la clase del simulador y
 * no la capacidad registrada porque las dos no coinciden: la grande está
 * registrada con 13 m³ (lo que carga por viaje) pero en la operación, en el
 * simulador y en las gráficas se le dice "la de 14".
 */
const etiquetaTamano = (capacidad: number): string => {
  const clase = clasificarPorCapacidad(capacidad);
  return clase === 'large' ? '14 m³' : clase === 'medium' ? '8 m³' : '7 m³';
};

export interface MovimientosPorTamano {
  /** Etiqueta legible del tamaño: "7 m³", "8 m³", "14 m³". */
  tamano: string;
  capacidad: number;
  /** Volquetas distintas de ese tamaño que se movieron en el período. */
  volquetas: number;
  movimientos: number;
  m3Producidos: number;
}

export interface MovimientosPorVolqueta {
  placa: string;
  capacidad: number;
  /** Nombre comercial del tamaño: "7 m³", "8 m³", "14 m³". */
  tamano: string;
  movimientos: number;
  m3Producidos: number;
}

export interface ResumenMovimientos {
  totalRegistros: number;
  totalMovimientos: number;
  totalM3Producidos: number;
  /** m³ producidos llevando material del punto de excavación a la zaranda. */
  m3Fase1: number;
  /** m³ producidos reprocesando lo que sale de la zaranda. */
  m3Fase2: number;
  /**
   * m³ producidos que no son ni Fase 1 ni Fase 2: retornos de trituradora y
   * clasificadora a la zaranda, y el material llevado a patios de residuos.
   */
  m3Otros: number;
  viajesFase1: number;
  viajesFase2: number;
  porTamano: MovimientosPorTamano[];
  porVolqueta: MovimientosPorVolqueta[];
}

export interface ResumenCliente {
  nombre: string;         // nombre_cliente o placa si no tiene nombre
  placa: string;
  tieneNombre: boolean;
  totalCompras: number;
  m3Facturados: number;
  m3Entregados: number;
  valorTotal: number;
  ultimaCompra: string;
  silices: string[];
  tiposTransaccion: string[];
}

export interface AnticipoPorNIT {
  nit: string;
  nombre: string;
  totalAnticipo: number;
  consumo: number;
  saldo: number;
}

/**
 * Los tipos generados de Supabase están desactualizados y colapsan a `never`
 * para varias columnas reales, así que la consulta se normaliza a la forma que
 * espera `traerTodo`.
 */
type ConsultaPaginada<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

interface VentaResumen {
  cantidad_m3: number;
  valor_total: number;
  silice: string;
  tipo_transaccion: string | null;
  fuente: string | null;
  nit_cliente: string | null;
  descuenta_anticipo: boolean | null;
}

interface AcopioResumen {
  cantidad_viajes: number;
  silice: string;
  fuente: string;
  placa: string;
}

interface MovimientoResumen {
  placa: string;
  silice: string;
  origen: string;
  destino: string;
  cantidad_movimientos: number;
}

interface ClienteVenta {
  placa: string;
  nombre_cliente: string | null;
  nit_cliente: string | null;
  cantidad_m3: number;
  valor_total: number;
  silice: string;
  tipo_transaccion: string | null;
  fecha: string;
  descuenta_anticipo: boolean | null;
}

export interface ResumenVentasAcopio {
  totalRegistros: number;
  totalM3: number;
  totalValor: number;
  porSilice: { silice: string; registros: number; m3: number; valor: number }[];
}

export interface DashboardResumen {
  ventas: ResumenVentas;
  ventasAcopio: ResumenVentasAcopio;
  acopio: ResumenAcopio;
  movimientos: ResumenMovimientos;
  porFuente: ResumenPorFuente[];
  clientes: ResumenCliente[];
  totalCombinado: number;
  /** Solo ventas: mina + acopio. */
  totalVentas: number;
  /** Producto final entregado = ventas (con yapa) + acopio. */
  productoFinalEntregado: number;
  anticiposPorNIT: AnticipoPorNIT[];
}

export const useDashboardResumen = (filtros: DashboardFiltros) => {
  return useQuery({
    queryKey: ['dashboard-resumen', filtros],
    queryFn: async (): Promise<DashboardResumen> => {
      // ── Ventas ──────────────────────────────────────────────────
      // Se pagina porque un mes de operación supera las 1.000 filas que
      // devuelve Supabase por petición (p. ej. sep-2025 tiene 1.059 ventas).
      const ventasData = await traerTodo<VentaResumen>((desde, hasta) => {
        let q = supabase
          .from('ventas')
          .select('cantidad_m3, valor_total, silice, tipo_transaccion, fuente, nit_cliente, descuenta_anticipo')
          .gte('fecha', filtros.fechaInicio)
          .lte('fecha', filtros.fechaFin);
        if (filtros.tipoSilice !== 'todos') q = q.eq('silice', filtros.tipoSilice);
        if (filtros.tipoTransaccion !== 'todos') q = q.eq('tipo_transaccion', filtros.tipoTransaccion);
        if (filtros.fuente !== 'todos') q = q.eq('fuente', filtros.fuente);
        return q.order('id', { ascending: true }).range(desde, hasta) as unknown as ConsultaPaginada<VentaResumen>;
      });

      const esConsumoAnticipo = (v: { descuenta_anticipo?: boolean | null }): boolean =>
        !!v.descuenta_anticipo;

      const ventasPorTipoMap = new Map<string, { registros: number; valor: number }>();
      const ventasPorSiliceMap = new Map<string, { registros: number; m3Vendidos: number; m3Entregados: number }>();
      const ventasPorFuenteMap = new Map<string, ResumenPorFuente>();
      let totalM3Vendidos = 0;
      let totalValorVentas = 0;
      const totalRegistrosVentas = ventasData?.length || 0;

      // Ventas registradas en el acopio (fuente = 'Acopio')
      let totalRegistrosVA = 0;
      let totalM3VA = 0;
      let totalValorVA = 0;
      const ventasAcopioPorSiliceMap = new Map<string, { registros: number; m3: number; valor: number }>();

      ventasData?.forEach(v => {
        const tipo = (v as any).tipo_transaccion || 'Venta';
        // Los cruces de arena son movimientos internos, no ventas reales
        if (tipo === 'Cruce de Arena') return;
        const sil = v.silice;
        const fuente = (v as any).fuente || 'Sin fuente';
        const m3 = Number(v.cantidad_m3);
        const val = Number(v.valor_total);
        // Los consumos de anticipo no generan nuevo ingreso (ya fueron cobrados como anticipo)
        const consumo = esConsumoAnticipo(v as any);

        if (fuente === 'Acopio') {
          totalRegistrosVA++;
          totalM3VA += m3;
          if (!consumo) totalValorVA += val;
          const pa = ventasAcopioPorSiliceMap.get(sil) || { registros: 0, m3: 0, valor: 0 };
          ventasAcopioPorSiliceMap.set(sil, {
            registros: pa.registros + 1,
            m3: pa.m3 + m3,
            valor: pa.valor + (consumo ? 0 : val),
          });
        }

        totalM3Vendidos += m3;
        if (!consumo) totalValorVentas += val;

        const pt = ventasPorTipoMap.get(tipo) || { registros: 0, valor: 0 };
        ventasPorTipoMap.set(tipo, { registros: pt.registros + 1, valor: pt.valor + (consumo ? 0 : val) });

        const ps = ventasPorSiliceMap.get(sil) || { registros: 0, m3Vendidos: 0, m3Entregados: 0 };
        ventasPorSiliceMap.set(sil, {
          registros: ps.registros + 1,
          m3Vendidos: ps.m3Vendidos + m3,
          m3Entregados: ps.m3Entregados + m3 + 1,
        });

        const pf = ventasPorFuenteMap.get(fuente) || { fuente, registros: 0, m3Facturados: 0, m3Entregados: 0, valorTotal: 0 };
        ventasPorFuenteMap.set(fuente, {
          fuente,
          registros: pf.registros + 1,
          m3Facturados: pf.m3Facturados + m3,
          m3Entregados: pf.m3Entregados + m3 + 1,
          valorTotal: pf.valorTotal + (consumo ? 0 : val),
        });
      });

      const porFuente: ResumenPorFuente[] = Array.from(ventasPorFuenteMap.values())
        .map(f => ({
          ...f,
          m3Facturados: Math.round(f.m3Facturados * 100) / 100,
          m3Entregados: Math.round(f.m3Entregados * 100) / 100,
          valorTotal: Math.round(f.valorTotal),
        }))
        .sort((a, b) => b.m3Facturados - a.m3Facturados);

      const ventas: ResumenVentas = {
        totalRegistros: totalRegistrosVentas,
        totalM3Vendidos: Math.round(totalM3Vendidos * 100) / 100,
        totalM3Entregados: Math.round((totalM3Vendidos + totalRegistrosVentas) * 100) / 100,
        totalValor: Math.round(totalValorVentas),
        porTipo: Array.from(ventasPorTipoMap.entries()).map(([tipo, d]) => ({ tipo, ...d })),
        porSilice: Array.from(ventasPorSiliceMap.entries()).map(([silice, d]) => ({ silice, ...d })),
      };

      // ── Acopio ──────────────────────────────────────────────────
      const acopioData = await traerTodo<AcopioResumen>((desde, hasta) => {
        let q = supabase
          .from('acopios')
          .select('cantidad_viajes, silice, fuente, placa')
          .gte('fecha', filtros.fechaInicio)
          .lte('fecha', filtros.fechaFin);
        if (filtros.tipoSilice !== 'todos') q = q.eq('silice', filtros.tipoSilice);
        return q.order('id', { ascending: true }).range(desde, hasta) as unknown as ConsultaPaginada<AcopioResumen>;
      });

      const acopioPorSiliceMap = new Map<string, { viajes: number; m3: number; valor: number }>();
      const acopioPorFuenteMap = new Map<string, { viajes: number }>();
      let totalViajesAcopio = 0;
      let totalM3Acopio = 0;
      let totalValorAcopio = 0;

      acopioData?.forEach(a => {
        const viajes = a.cantidad_viajes;
        const m3 = CAPACIDAD_M3_ACOPIO * viajes;
        const precio = PRECIO_M3[a.silice] ?? 0;
        const valor = m3 * precio;
        totalViajesAcopio += viajes;
        totalM3Acopio += m3;
        totalValorAcopio += valor;

        const ps = acopioPorSiliceMap.get(a.silice) || { viajes: 0, m3: 0, valor: 0 };
        acopioPorSiliceMap.set(a.silice, { viajes: ps.viajes + viajes, m3: ps.m3 + m3, valor: ps.valor + valor });

        const pf = acopioPorFuenteMap.get(a.fuente) || { viajes: 0 };
        acopioPorFuenteMap.set(a.fuente, { viajes: pf.viajes + viajes });
      });

      const acopio: ResumenAcopio = {
        totalRegistros: acopioData?.length || 0,
        totalViajes: totalViajesAcopio,
        totalM3: Math.round(totalM3Acopio * 100) / 100,
        totalValor: Math.round(totalValorAcopio),
        porSilice: Array.from(acopioPorSiliceMap.entries()).map(([silice, d]) => ({ silice, ...d })),
        porFuente: Array.from(acopioPorFuenteMap.entries()).map(([fuente, d]) => ({ fuente, ...d })),
      };

      // ── Movimientos ─────────────────────────────────────────────
      const movData = await traerTodo<MovimientoResumen>((desde, hasta) => {
        let q = supabase
          .from('movimientos')
          .select('placa, silice, origen, destino, cantidad_movimientos')
          .gte('fecha', filtros.fechaInicio)
          .lte('fecha', filtros.fechaFin);
        if (filtros.tipoSilice !== 'todos') q = q.eq('silice', filtros.tipoSilice);
        return q.order('id', { ascending: true }).range(desde, hasta) as unknown as ConsultaPaginada<MovimientoResumen>;
      });

      let totalMovimientosCant = 0;
      let totalM3Mov = 0;
      let m3Fase1 = 0, m3Fase2 = 0, m3Otros = 0;
      let viajesFase1 = 0, viajesFase2 = 0;
      /** Acumulado por placa; de ahí sale también el desglose por tamaño. */
      const porPlaca = new Map<string, { capacidad: number; movimientos: number; m3: number }>();

      movData?.forEach(m => {
        const r = calcularM3PorMovimiento(m.placa, m.silice, m.origen, m.destino);
        const viajes = Number(m.cantidad_movimientos) || 0;
        const m3 = r.m3Producidos * viajes;
        totalMovimientosCant += viajes;
        totalM3Mov += m3;

        // Llevar material a un patio de residuos no es ni Fase 1 ni Fase 2:
        // no entra a la zaranda ni se reprocesa. Misma regla que el informe.
        if (esDestinoAlmacenamiento(m.destino)) {
          m3Otros += m3;
        } else if (m.origen === 'Punto de excavación') {
          m3Fase1 += m3;
          viajesFase1 += viajes;
        } else if (m.origen === 'Zaranda') {
          m3Fase2 += m3;
          viajesFase2 += viajes;
        } else {
          m3Otros += m3; // retornos de trituradora y clasificadora a la zaranda
        }

        const placa = m.placa.toUpperCase();
        const acum = porPlaca.get(placa)
          ?? { capacidad: getCapacidadVolqueta(m.placa), movimientos: 0, m3: 0 };
        acum.movimientos += viajes;
        acum.m3 += m3;
        porPlaca.set(placa, acum);
      });

      const porVolqueta: MovimientosPorVolqueta[] = Array.from(porPlaca.entries())
        .map(([placa, d]) => ({
          placa,
          capacidad: d.capacidad,
          tamano: etiquetaTamano(d.capacidad),
          movimientos: d.movimientos,
          m3Producidos: Math.round(d.m3 * 100) / 100,
        }))
        .sort((a, b) => b.m3Producidos - a.m3Producidos);

      const tamanoMap = new Map<number, MovimientosPorTamano>();
      porVolqueta.forEach(v => {
        const t = tamanoMap.get(v.capacidad) ?? {
          tamano: v.tamano,
          capacidad: v.capacidad,
          volquetas: 0,
          movimientos: 0,
          m3Producidos: 0,
        };
        t.volquetas += 1;
        t.movimientos += v.movimientos;
        t.m3Producidos = Math.round((t.m3Producidos + v.m3Producidos) * 100) / 100;
        tamanoMap.set(v.capacidad, t);
      });

      const movimientos: ResumenMovimientos = {
        totalRegistros: movData?.length || 0,
        totalMovimientos: totalMovimientosCant,
        totalM3Producidos: Math.round(totalM3Mov * 100) / 100,
        m3Fase1: Math.round(m3Fase1 * 100) / 100,
        m3Fase2: Math.round(m3Fase2 * 100) / 100,
        m3Otros: Math.round(m3Otros * 100) / 100,
        viajesFase1,
        viajesFase2,
        porTamano: Array.from(tamanoMap.values()).sort((a, b) => b.capacidad - a.capacidad),
        porVolqueta,
      };

      // ── Clientes ────────────────────────────────────────────────
      const clientesData = await traerTodo<ClienteVenta>((desde, hasta) => {
        let q = supabase
          .from('ventas')
          .select('placa, nombre_cliente, nit_cliente, cantidad_m3, valor_total, silice, tipo_transaccion, fecha, descuenta_anticipo')
          .gte('fecha', filtros.fechaInicio)
          .lte('fecha', filtros.fechaFin);
        if (filtros.tipoSilice !== 'todos') q = q.eq('silice', filtros.tipoSilice);
        if (filtros.tipoTransaccion !== 'todos') q = q.eq('tipo_transaccion', filtros.tipoTransaccion);
        if (filtros.fuente !== 'todos') q = q.eq('fuente', filtros.fuente);
        return q.order('id', { ascending: true }).range(desde, hasta) as unknown as ConsultaPaginada<ClienteVenta>;
      });

      // Agrupar por placa (identificador único del cliente)
      const clienteMap = new Map<string, ResumenCliente>();
      clientesData?.forEach(v => {
        const tipo = (v as any).tipo_transaccion || 'Venta';
        // Los cruces de arena no son ventas reales: no cuentan en el historial de clientes
        if (tipo === 'Cruce de Arena') return;
        const placa = v.placa;
        const nombre = (v as any).nombre_cliente as string | null;
        const m3 = Number(v.cantidad_m3);
        const val = Number(v.valor_total);
        const consumo = esConsumoAnticipo(v as any);

        const prev = clienteMap.get(placa) || {
          nombre: nombre || placa,
          placa,
          tieneNombre: !!nombre,
          totalCompras: 0,
          m3Facturados: 0,
          m3Entregados: 0,
          valorTotal: 0,
          ultimaCompra: v.fecha,
          silices: [] as string[],
          tiposTransaccion: [] as string[],
        };

        if (nombre && !prev.tieneNombre) { prev.nombre = nombre; prev.tieneNombre = true; }

        prev.totalCompras += 1;
        prev.m3Facturados += m3;
        prev.m3Entregados += m3 + 1;
        if (!consumo) prev.valorTotal += val;
        if (v.fecha > prev.ultimaCompra) prev.ultimaCompra = v.fecha;
        if (!prev.silices.includes(v.silice)) prev.silices.push(v.silice);
        if (!prev.tiposTransaccion.includes(tipo)) prev.tiposTransaccion.push(tipo);

        clienteMap.set(placa, prev);
      });

      // Saldos de anticipo por NIT: anticipos registrados + ventas con descuenta_anticipo
      const [{ data: anticipoAllData }, { data: ventasConsumoData }] = await Promise.all([
        supabase.from('anticipos').select('nit, nombre, valor'),
        supabase.from('ventas').select('nit_cliente, nombre_cliente, valor_total').eq('descuenta_anticipo', true),
      ]);

      const anticipoNITMap = new Map<string, { nombre: string; totalAnticipo: number; consumo: number }>();

      anticipoAllData?.forEach(a => {
        const entry = anticipoNITMap.get(a.nit) || { nombre: a.nombre || a.nit, totalAnticipo: 0, consumo: 0 };
        if (a.nombre) entry.nombre = a.nombre;
        entry.totalAnticipo += Number(a.valor);
        anticipoNITMap.set(a.nit, entry);
      });

      ventasConsumoData?.forEach(v => {
        if (!v.nit_cliente) return;
        const entry = anticipoNITMap.get(v.nit_cliente) || {
          nombre: (v as any).nombre_cliente || v.nit_cliente,
          totalAnticipo: 0,
          consumo: 0,
        };
        entry.consumo += Number(v.valor_total);
        anticipoNITMap.set(v.nit_cliente, entry);
      });

      const anticiposPorNIT: AnticipoPorNIT[] = Array.from(anticipoNITMap.entries())
        .map(([nit, d]) => ({
          nit,
          nombre: d.nombre,
          totalAnticipo: Math.round(d.totalAnticipo),
          consumo: Math.round(d.consumo),
          saldo: Math.round(d.totalAnticipo - d.consumo),
        }))
        .sort((a, b) => b.totalAnticipo - a.totalAnticipo);

      // Ordenar por valor total descendente
      const clientes = Array.from(clienteMap.values())
        .map(c => ({
          ...c,
          m3Facturados: Math.round(c.m3Facturados * 100) / 100,
          m3Entregados: Math.round(c.m3Entregados * 100) / 100,
          valorTotal: Math.round(c.valorTotal),
        }))
        .sort((a, b) => b.valorTotal - a.valorTotal);

      const ventasAcopio: ResumenVentasAcopio = {
        totalRegistros: totalRegistrosVA,
        totalM3: Math.round(totalM3VA * 100) / 100,
        totalValor: Math.round(totalValorVA),
        porSilice: Array.from(ventasAcopioPorSiliceMap.entries()).map(([silice, d]) => ({ silice, ...d })),
      };

      return {
        ventas,
        ventasAcopio,
        acopio,
        movimientos,
        porFuente,
        clientes,
        totalCombinado: Math.round(ventas.totalValor + acopio.totalValor),
        totalVentas: Math.round(ventas.totalValor),
        /**
         * Producto final entregado: lo que salió hacia clientes (facturado más
         * la yapa) más lo que se llevó al acopio. Es la fila "Producto final
         * entregado" del informe diario de la empresa.
         */
        productoFinalEntregado: Math.round((ventas.totalM3Entregados + acopio.totalM3) * 100) / 100,
        anticiposPorNIT,
      };
    },
    staleTime: 15000,
    refetchInterval: 30000,
  });
};
