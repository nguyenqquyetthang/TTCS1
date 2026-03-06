import { NavLink, Route, Routes } from 'react-router-dom'
import Dashboard from './pages/Dashboard'
import Patients from './pages/Patients'
import Dosing from './pages/Dosing'
import Results from './pages/Results'
import Validation from './pages/Validation'
import Settings from './pages/Settings'
import Topbar from './components/Topbar'

export default function App() {
  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="brand">VancoDose</div>
        <nav className="sidebar-nav">
          <NavLink to="/" end>Dashboard</NavLink>
          <NavLink to="/patients">Patients</NavLink>
          <NavLink to="/dosing">Dose Calculator</NavLink>
          <NavLink to="/results">Results</NavLink>
          <NavLink to="/validation">Validation</NavLink>
          <NavLink to="/settings">Settings</NavLink>
        </nav>
      </aside>
      <main className="content">
        <Topbar />
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/patients" element={<Patients />} />
          <Route path="/dosing" element={<Dosing />} />
          <Route path="/results" element={<Results />} />
          <Route path="/validation" element={<Validation />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </main>
    </div>
  )
}
