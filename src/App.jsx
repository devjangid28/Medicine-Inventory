import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Medicines from './pages/Medicines';
import MedicineDetail from './pages/MedicineDetail';
import Batches from './pages/Batches';
import Inventory from './pages/Inventory';
import POS from './pages/POS';
import Sales from './pages/Sales';
import SalesDetail from './pages/SalesDetail';
import Suppliers from './pages/Suppliers';
import Procurement from './pages/Procurement';
import ImportData from './pages/ImportData';
import Reports from './pages/Reports';
import AuditTrail from './pages/AuditTrail';
import Alerts from './pages/Alerts';
import Settings from './pages/Settings';

function Protected({ children }) {
  const { user, authing, failed } = useAuth();
  if (authing) return <div className="empty">Loading…</div>;
  if (!user && failed) {
    return <div className="empty">Cannot reach the API server. Start the backend and refresh.</div>;
  }
  return children;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Protected><Layout /></Protected>}>
        <Route index element={<Dashboard />} />
        <Route path="medicines" element={<Medicines />} />
        <Route path="medicines/:id" element={<MedicineDetail />} />
        <Route path="batches" element={<Batches />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="pos" element={<POS />} />
        <Route path="sales" element={<Sales />} />
        <Route path="sales/:id" element={<SalesDetail />} />
        <Route path="suppliers" element={<Suppliers />} />
        <Route path="procurement" element={<Procurement />} />
        <Route path="import" element={<ImportData />} />
        <Route path="reports" element={<Reports />} />
        <Route path="audit" element={<AuditTrail />} />
        <Route path="alerts" element={<Alerts />} />
        <Route path="settings" element={<Settings />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
          <Toaster position="top-right" />
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
