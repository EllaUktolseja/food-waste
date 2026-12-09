import React, { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { authAPI, normalizeRole, saveAuth } from "../services/api";

// ── ICONS ──────────────────────────────────────────────
const CheckIcon = () => (
  <svg className="w-3 h-3" viewBox="0 0 12 12" fill="none">
    <polyline points="2,6 5,9 10,3" stroke="#22c55e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const LeafIcon = () => (
  <svg viewBox="0 0 24 24" fill="white" className="w-5 h-5">
    <path d="M17 8C8 10 5.9 16.17 3.82 19.34L5.71 21l1-1C7.38 19.33 9 19 9c2 0 4-2 6-2s3.5 1 3.5 1L21 14c0-6-4-6-4-6z" />
  </svg>
);
const CartIcon = () => (
  <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" />
    <path d="M1 1h4l2.68 13.39a2 2 0 002 1.61h9.72a2 2 0 002-1.61L23 6H6" />
  </svg>
);
const BagIcon = () => (
  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z" />
    <line x1="3" y1="6" x2="21" y2="6" />
    <path d="M16 10a4 4 0 01-8 0" />
  </svg>
);
const StoreIcon = () => (
  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
    <polyline points="9 22 9 12 15 12 15 22" />
  </svg>
);

// ── COMPONENT ──────────────────────────────────────────
export const PickRole = ({ pendingRegistration, onRegistrationComplete }) => {
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [timeoutInfo, setTimeoutInfo] = useState(null);
  const navigate = useNavigate();

  const doRegister = async (role) => {
    if (!pendingRegistration || loading) return;

    setLoading(true);
    setError("");

    let registrationCreated = false;
    try {
      await authAPI.register({ ...pendingRegistration, role });
      registrationCreated = true;

      const loginResponse = await authAPI.login(
        pendingRegistration.email,
        pendingRegistration.password
      );
      const auth = loginResponse?.data ?? loginResponse;
      const authenticatedRole = normalizeRole(auth?.role);

      if (!auth?.token || authenticatedRole !== role) {
        throw new Error("Registrasi berhasil, tetapi sesi login otomatis tidak valid.");
      }

      saveAuth(auth.token, authenticatedRole);
      onRegistrationComplete?.();
      navigate(
        authenticatedRole === "merchant" ? "/MerchantDashboard" : "/DashboardConsumer",
        { replace: true }
      );
    } catch (err) {
      if (err.code === "AUTH_REQUEST_TIMEOUT" || err.code === "AUTH_NETWORK_ERROR") {
        const timedOut = err.code === "AUTH_REQUEST_TIMEOUT";
        setTimeoutInfo({
          registrationCreated,
          title: registrationCreated
            ? "Akun berhasil dibuat, tetapi login otomatis belum selesai"
            : "Status registrasi belum dapat dipastikan",
          message: registrationCreated
            ? timedOut
              ? "Permintaan login otomatis tidak mendapat respons dalam 10 detik. Akun sudah dibuat oleh server, jadi jangan daftar ulang. Lanjutkan ke halaman Login dan masuk menggunakan akun yang baru dibuat."
              : "Koneksi ke server terputus saat login otomatis. Akun sudah dibuat oleh server, jadi jangan daftar ulang. Lanjutkan ke halaman Login dan masuk menggunakan akun yang baru dibuat."
            : timedOut
              ? "Server tidak memberi konfirmasi dalam 10 detik. Ada kemungkinan proses registrasi sudah diterima server, tetapi responsnya terlambat. Untuk menghindari akun ganda, coba Login terlebih dahulu. Jika akun belum ditemukan, kembali ke Register dan kirim ulang data."
              : "Koneksi ke server terputus saat registrasi. Status pendaftaran belum dapat dipastikan. Untuk menghindari akun ganda, coba Login terlebih dahulu. Jika akun belum ditemukan, kembali ke Register dan kirim ulang data.",
        });
        return;
      }

      if (registrationCreated) {
        onRegistrationComplete?.();
        navigate("/login", {
          replace: true,
          state: {
            notice: "Akun berhasil dibuat. Login otomatis gagal, silakan masuk menggunakan email dan password yang baru didaftarkan.",
          },
        });
        return;
      }

      setError(err.message || "Registrasi gagal. Periksa koneksi dan coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  const handleRoute = () => {
    if (!selected || loading) return;
    doRegister(selected);
  };

  const continueToLogin = () => {
    if (!timeoutInfo) return;

    const notice = timeoutInfo.registrationCreated
      ? "Akun berhasil dibuat, tetapi login otomatis belum mendapat respons. Silakan login menggunakan email dan password yang baru didaftarkan."
      : "Status registrasi belum dapat dipastikan. Coba login terlebih dahulu. Jika akun belum ditemukan, kembali ke Register dan coba lagi.";

    if (timeoutInfo.registrationCreated) {
      onRegistrationComplete?.();
    }

    setTimeoutInfo(null);
    navigate("/login", { replace: true, state: { notice } });
  };

  // PickRole is only the second step of registration, never a way to assign
  // a role to an existing or unauthenticated account without registration.
  if (!pendingRegistration) {
    return <Navigate to="/register" replace />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-emerald-50 via-green-50 to-white font-sans">
      {/* ── NAVBAR ── */}
      <nav className="sticky top-0 z-50 flex items-center justify-between px-8 h-16 bg-white border-b border-gray-100 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 bg-green-500 rounded-xl flex items-center justify-center flex-shrink-0">
            <LeafIcon />
          </div>
          <span className="text-[17px] font-bold text-gray-900 tracking-tight">FoodSave</span>
        </div>
        <div className="flex items-center gap-1">
          <span className="px-4 py-2 rounded-lg text-sm font-medium text-gray-500">Pilih tipe akun</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden text-sm text-slate-500 sm:inline">{pendingRegistration.email}</span>
          <CartIcon />
        </div>
      </nav>

      {/* ── MAIN CONTENT ── */}
      <div className="flex-1 flex flex-col items-center px-6 py-16">
        <div className="text-center mb-12">
          <h2 className="text-4xl font-extrabold text-slate-900 tracking-tight mb-3">Pilih tipe akun</h2>
          <p className="text-base text-slate-500">Pilih peran akun untuk melanjutkan pendaftaran FoodSave.</p>
        </div>

        {error && (
          <div role="alert" className="mb-6 px-4 py-3 bg-red-50 border border-red-200 text-red-600 text-sm rounded-xl w-full max-w-3xl">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-7 w-full max-w-3xl mb-12">
          {/* ── Card Pembeli ── */}
          <div
            onClick={() => setSelected("customer")}
            className={`bg-white rounded-2xl overflow-hidden cursor-pointer transition-all duration-200 border-2 shadow-sm hover:shadow-xl hover:-translate-y-0.5 ${selected === "customer" ? "border-green-500 shadow-green-100" : "border-transparent"}`}
          >
            <div className="relative h-56 overflow-hidden">
              <img src="https://media.istockphoto.com/id/2000117676/photo/here-try-some-tacos-are-super-tasty.jpg?s=612x612&w=0&k=20&c=cPSqg040qMkg5uYiKUhqg7QJkwwNR9_ZYbnzlZ2-rF8=" alt="Pembeli" className="w-full h-full object-cover" />
              <div className="absolute top-3.5 right-3.5 w-10 h-10 bg-white rounded-xl flex items-center justify-center shadow-md text-gray-600">
                <BagIcon />
              </div>
            </div>
            <div className="p-7">
              <h3 className="text-xl font-extrabold text-slate-900 mb-2 tracking-tight">Pembeli</h3>
              <p className="text-sm text-slate-500 leading-relaxed mb-5">Dapatkan makanan berkualitas dengan harga hemat dan bantu kurangi pemborosan makanan</p>
              <ul className="space-y-2.5 mb-7">
                {["Hemat hingga 70%", "Pickup mudah & cepat", "Makanan berkualitas"].map((feature) => (
                  <li key={feature} className="flex items-center gap-2.5 text-sm font-semibold text-slate-700">
                    <span className="w-5 h-5 rounded-full border-2 border-green-500 flex items-center justify-center flex-shrink-0"><CheckIcon /></span>
                    {feature}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={(event) => { event.stopPropagation(); setSelected("customer"); }}
                className={`w-full py-3.5 rounded-xl text-sm font-bold border transition ${selected === "customer" ? "bg-green-50 border-green-500 text-green-700" : "bg-slate-50 border-slate-200 text-slate-800 hover:bg-green-50 hover:border-green-200"}`}
              >
                Pilih sebagai Pembeli
              </button>
            </div>
          </div>

          {/* ── Card Restaurant: existing Merchant path retained ── */}
          <div
            onClick={() => setSelected("merchant")}
            className={`bg-white rounded-2xl overflow-hidden cursor-pointer transition-all duration-200 border-2 shadow-sm hover:shadow-xl hover:-translate-y-0.5 ${selected === "merchant" ? "border-green-500 shadow-green-100" : "border-transparent"}`}
          >
            <div className="relative h-56 overflow-hidden">
              <img src={new URL("../assets/image/chef.jpg", import.meta.url).href} alt="Restaurant" className="w-full h-full object-cover" />
              <div className="absolute top-3.5 right-3.5 w-10 h-10 bg-white rounded-xl flex items-center justify-center shadow-md text-gray-600">
                <StoreIcon />
              </div>
            </div>
            <div className="p-7">
              <h3 className="text-xl font-extrabold text-slate-900 mb-2 tracking-tight">Restaurant</h3>
              <p className="text-sm text-slate-500 leading-relaxed mb-5">Jual makanan surplus dan kurangi kerugian sambil berkontribusi untuk lingkungan</p>
              <ul className="space-y-2.5 mb-7">
                {["Kurangi food waste", "Dapatkan income tambahan", "Dashboard analytics lengkap"].map((feature) => (
                  <li key={feature} className="flex items-center gap-2.5 text-sm font-semibold text-slate-700">
                    <span className="w-5 h-5 rounded-full border-2 border-green-500 flex items-center justify-center flex-shrink-0"><CheckIcon /></span>
                    {feature}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={(event) => { event.stopPropagation(); setSelected("merchant"); }}
                className={`w-full py-3.5 rounded-xl text-sm font-bold border transition ${selected === "merchant" ? "bg-green-50 border-green-500 text-green-700" : "bg-slate-50 border-slate-200 text-slate-800 hover:bg-green-50 hover:border-green-200"}`}
              >
                Pilih sebagai Restaurant
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleRoute}
          disabled={!selected || loading}
          className={`flex items-center gap-2 px-14 py-4 rounded-xl text-base font-bold transition-all duration-200 ${selected && !loading ? "bg-green-500 text-white shadow-lg shadow-green-200 hover:bg-green-600 hover:-translate-y-0.5" : "bg-gray-200 text-gray-400 cursor-not-allowed"}`}
        >
          {loading ? "Memproses..." : <>Buat akun <span>→</span></>}
        </button>
      </div>

      {/* ── SITE FOOTER ── */}
      <footer className="flex items-center justify-between px-12 py-5 bg-white border-t border-gray-100">
        <p className="text-xs text-gray-400">© 2024 FoodSave. Semua Hak Dilindungi.</p>
        <div className="flex gap-6">
          <a className="text-xs text-gray-500 hover:text-green-500 cursor-pointer transition">Kebijakan Privasi</a>
          <a className="text-xs text-gray-500 hover:text-green-500 cursor-pointer transition">Syarat &amp; Ketentuan</a>
          <a className="text-xs text-gray-500 hover:text-green-500 cursor-pointer transition">Kontak</a>
        </div>
      </footer>

      {timeoutInfo && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/55 p-4">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="registration-timeout-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-amber-100 text-xl text-amber-700">!</div>
            <h2 id="registration-timeout-title" className="text-lg font-extrabold text-slate-900">{timeoutInfo.title}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">{timeoutInfo.message}</p>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={continueToLogin}
                className="rounded-xl bg-[#163d2b] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#26734d]"
              >
                Coba login dulu
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
