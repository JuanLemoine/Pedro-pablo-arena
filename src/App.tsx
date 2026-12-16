import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import Index from "./pages/Index";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Ventas from "./pages/Ventas";
import Acopio from "./pages/Acopio";
import Movimientos from "./pages/Movimientos";
import Tiempos from "./pages/Tiempos";
import Simulador from "./pages/Simulador";
import Anticipos from "./pages/Anticipos";
import AcopioConfirmacion from "./pages/AcopioConfirmacion";
import VentasAcopio from "./pages/VentasAcopio";
import Volquetas from "./pages/Volquetas";
import DashboardLayout from "./components/layout/DashboardLayout";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/login" element={<Login />} />
            <Route element={<DashboardLayout />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/ventas" element={<Ventas />} />
              <Route path="/acopio" element={<Acopio />} />
              <Route path="/movimientos" element={<Movimientos />} />
              <Route path="/tiempos" element={<Tiempos />} />
              <Route path="/simulador" element={<Simulador />} />
              <Route path="/anticipos" element={<Anticipos />} />
              <Route path="/acopio-confirmacion" element={<AcopioConfirmacion />} />
              <Route path="/ventas-acopio" element={<VentasAcopio />} />
              <Route path="/volquetas" element={<Volquetas />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
