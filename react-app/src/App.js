import "./App.css";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import Header from "./components/Header";
import Home from "./components/Home";
import AdminDashboard from "./components/AdminDashboard";
import OfflineBanner from "./components/OfflineBanner";
import SyncIndicator from "./components/SyncIndicator";

function App() {
  return (
    <Router>
      <div className="App">
        <OfflineBanner />
        <Header />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/admin" element={<AdminDashboard />} />
        </Routes>
        <SyncIndicator />
      </div>
    </Router>
  );
}

export default App;
