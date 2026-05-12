import './App.css';
import Signin from './pages/auth/signin';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ThemeProvider } from './components/ui/theme-provider';

function AppContent() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Signin />} />
        {/* <Route
          path="/"
          element={
            <Layout>
            </Layout>
          }
        /> */}
      </Routes>
    </BrowserRouter>
  );
}

function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}

export default App;
