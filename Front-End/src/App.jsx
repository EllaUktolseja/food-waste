import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { useState } from "react";
import { Login } from "./pages/LoginPage";
import { Register } from "./pages/RegisterPage";
import { PickRole } from "./pages/PickRole";
import ConsumerDashboard from "./pages/customer/Dashboard/DashboardCustomer";
import ExploreConsumer from "./pages/customer/Explore/ExploreCustomer";
import ExploreMerchant from "./pages/Merchant/ExploreMerchant";
import ImpactConsumer from "./pages/customer/Impact/ImpactCustomer";
import CartFlow from "./components/customer/Cart/CartCustomer";
import ProfileConsumer from "./components/customer/Profile/ProfileCustomer";
import NavbarConsumer from "./components/customer/Navbar/NavbarCustomer";
import CustomerFooter from "./components/customer/CustomerFooter";
import { MerchantDashboard } from "./pages/Merchant/MerchantDashboard";
import { getRole, getToken } from "./services/api";

function ConsumerCartPage() {
  return (
    <div className="customer-page min-h-screen bg-[#f5f8f1]">
      <NavbarConsumer activePage="cart" cartCount={0} />
      <CartFlow />
      <CustomerFooter />
    </div>
  );
}

function ConsumerProfilePage() {
  return (
    <div className="customer-page min-h-screen bg-[#f5f8f1]">
      <NavbarConsumer activePage="profile" cartCount={0} />
      <ProfileConsumer />
      <CustomerFooter />
    </div>
  );
}

function RequireCustomer({ children }) {
  const location = useLocation();
  const token = getToken();
  const role = getRole();

  if (token && role === "customer") return children;
  if (token && role === "merchant") return <Navigate to="/MerchantDashboard" replace />;

  return (
    <Navigate
      to="/login"
      replace
      state={{ from: { pathname: location.pathname, search: location.search } }}
    />
  );
}

function RequireMerchant({ children }) {
  const location = useLocation();
  const token = getToken();
  const role = getRole();

  if (token && role === "merchant") return children;
  if (token && role === "customer") return <Navigate to="/DashboardConsumer" replace />;

  return (
    <Navigate
      to="/login"
      replace
      state={{ from: { pathname: location.pathname, search: location.search } }}
    />
  );
}

function GuestOnly({ children }) {
  const token = getToken();
  const role = getRole();

  if (token && role === "customer") return <Navigate to="/DashboardConsumer" replace />;
  if (token && role === "merchant") return <Navigate to="/MerchantDashboard" replace />;

  return children;
}

function AppRoutes() {
  // Registration details stay in memory only while the user selects a role.
  // They are never written to localStorage or sessionStorage.
  const [pendingRegistration, setPendingRegistration] = useState(null);

  return (
    <Routes>
      <Route path="/" element={<Navigate to="/DashboardConsumer" replace />} />

      <Route path="/LoginPage" element={<GuestOnly><Login /></GuestOnly>} />
      <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
      <Route
        path="/RegisterPage"
        element={
          <GuestOnly>
            <Register initialRegistration={pendingRegistration} onContinue={setPendingRegistration} />
          </GuestOnly>
        }
      />
      <Route
        path="/register"
        element={
          <GuestOnly>
            <Register initialRegistration={pendingRegistration} onContinue={setPendingRegistration} />
          </GuestOnly>
        }
      />
      <Route
        path="/PickRole"
        element={
          <GuestOnly>
            <PickRole
              pendingRegistration={pendingRegistration}
              onRegistrationComplete={() => setPendingRegistration(null)}
            />
          </GuestOnly>
        }
      />

      {/* Customer browsing remains public; account and order pages require Customer auth. */}
      <Route path="/DashboardConsumer" element={<ConsumerDashboard />} />
      <Route path="/CartConsumer" element={<RequireCustomer><ConsumerCartPage /></RequireCustomer>} />
      <Route path="/ProfileConsumer" element={<RequireCustomer><ConsumerProfilePage /></RequireCustomer>} />
      <Route path="/ExploreConsumer" element={<ExploreConsumer />} />
      <Route path="/ImpactConsumer" element={<ImpactConsumer />} />

      {/* Merchant routes are deliberately preserved without changing their behavior. */}
      <Route path="/ExploreMerchant" element={<ExploreMerchant />} />
      <Route path="/MerchantDashboard" element={<RequireMerchant><MerchantDashboard /></RequireMerchant>} />

      <Route path="*" element={<Navigate to="/DashboardConsumer" replace />} />
    </Routes>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}

export default App;
