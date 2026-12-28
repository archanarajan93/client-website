import { Route, Routes } from 'react-router-dom';
import { AuthProvider } from './lib/auth';
import Home from './pages/Home';
import Admin from './pages/Admin';

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </AuthProvider>
  );
}
