import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { customerAPI } from "../../services/customer-api";
import { getRole, getToken } from "../../services/api";

const FILTERS = ["Semua", "Promo", "Terdekat", "Terbaru"];
const formatPrice = (value) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value) || 0);
const formatTime = (value) => {
  if (!value) return "Belum tersedia";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Belum tersedia" : new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(date);
};
const isCurrentlyAvailable = (item) => {
  const now = Date.now();
  return item.status === "active"
    && (!item.pickup_end_time || new Date(item.pickup_end_time).getTime() > now)
    && (!item.expiry_time || new Date(item.expiry_time).getTime() > now);
};

function PackageDetail({ item, onClose }) {
  const navigate = useNavigate();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [createdOrderId, setCreatedOrderId] = useState("");

  useEffect(() => {
    let cancelled = false;
    customerAPI.getPackageDetail(item.id)
      .then((data) => { if (!cancelled) setDetail(data); })
      .catch((err) => { if (!cancelled) setError(err.message || "Detail paket gagal dimuat."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [item.id]);

  const value = detail || item;
  const pickup = detail?.pickup;
  const remaining = Number(detail?.quantity_remaining ?? item.quantity_remaining ?? 0);
  const maxQuantity = Math.max(1, remaining);

  const startCheckout = async () => {
    const isConsumer = Boolean(getToken()) && getRole() === "customer";
    if (!isConsumer) {
      navigate("/login", {
        state: {
          from: {
            pathname: "/ExploreConsumer",
            search: `?packageId=${encodeURIComponent(item.id)}`,
          },
        },
      });
      return;
    }
    if (!pickup?.business_location_id) {
      setError("Lokasi pickup belum tersedia. Pesanan belum dibuat.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      let orderId = createdOrderId;
      if (!orderId) {
        const order = await customerAPI.createOrder(pickup.business_location_id, [
          { surplus_food_id: item.id, quantity },
        ]);
        orderId = order.order_id;
        setCreatedOrderId(orderId);
      }
      const payment = await customerAPI.createPayment(orderId);
      if (payment.redirect_url) {
        window.location.assign(payment.redirect_url);
        return;
      }
      setError("Order sudah dibuat, tetapi tautan pembayaran belum tersedia. Buka Pesanan Saya untuk mencoba lagi.");
    } catch (err) {
      setError(err.message || "Checkout belum berhasil. Periksa kembali pesanan kamu.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-5" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl" role="dialog" aria-modal="true" aria-labelledby="package-detail-title">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-700">Surprise package</p>
            <h2 id="package-detail-title" className="mt-1 text-2xl font-extrabold text-[#163d2b]">{value.surplus_food_name || value.title || item.title}</h2>
            <p className="mt-1 text-sm text-slate-500">{value.business_name || item.business_name}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-full border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">Tutup</button>
        </div>

        {loading && <p className="py-5 text-sm text-slate-500">Memuat detail paket...</p>}
        {error && <p role="alert" className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{error}</p>}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-[#f5f8f1] p-4">
            <p className="text-xs text-slate-500">Harga FoodSave</p>
            <p className="mt-1 text-lg font-extrabold text-[#163d2b]">{formatPrice(value.discount_price)}</p>
          </div>
          <div className="rounded-2xl border border-slate-100 p-4">
            <p className="text-xs text-slate-500">Harga normal</p>
            <p className="mt-1 text-lg font-bold text-slate-500 line-through">{formatPrice(value.original_price)}</p>
          </div>
          <div className="rounded-2xl border border-slate-100 p-4">
            <p className="text-xs text-slate-500">Sisa paket</p>
            <p className="mt-1 text-lg font-bold text-[#163d2b]">{detail ? remaining : "—"} paket</p>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <Info label="Kategori paket" value={value.package_category || "Belum dicantumkan"} />
          <Info label="Estimasi porsi" value={value.estimated_portions ? `± ${value.estimated_portions} porsi` : "Belum dicantumkan"} />
          <Info label="Jenis usaha" value={item.business_category || item.category || "Belum tersedia"} />
          <Info label="Area merchant" value={[pickup?.city || item.city, pickup?.province].filter(Boolean).join(", ") || "Belum tersedia"} />
          <Info label="Waktu pickup" value={pickup ? `${formatTime(pickup.pickup_start_time)} – ${formatTime(pickup.pickup_end_time)}` : "Memuat informasi pickup..."} wide />
          <Info label="Alamat pickup lengkap" value={pickup ? [pickup.address, pickup.city, pickup.province, pickup.postal_code].filter(Boolean).join(", ") : "Memuat alamat..."} wide />
          <Info label="Informasi alergen" value={value.allergen_info || "Belum dicantumkan oleh merchant"} wide />
        </div>

        <div className="mt-5">
          <h3 className="text-sm font-bold text-[#163d2b]">Keterangan paket</h3>
          <p className="mt-1 text-sm leading-6 text-slate-600">{value.description || item.description || "Merchant belum menambahkan keterangan paket."}</p>
          <p className="mt-3 rounded-xl border border-amber-100 bg-amber-50 p-3 text-xs leading-5 text-amber-900">Isi aktual merupakan paket kejutan. Informasi alergen yang belum dicantumkan tidak berarti paket bebas alergen. Jika memiliki alergi atau pantangan, konfirmasikan langsung kepada merchant sebelum membeli.</p>
        </div>

        {detail?.average_rating > 0 && <p className="mt-4 text-sm text-slate-600">Rating paket: <strong>{Number(detail.average_rating).toFixed(1)} / 5</strong> ({detail.total_reviewer || 0} ulasan)</p>}

        {createdOrderId ? (
          <div className="mt-6 rounded-2xl border border-emerald-100 bg-emerald-50 p-4">
            <p className="text-sm font-bold text-emerald-900">Pesanan sudah dibuat</p>
            <p className="mt-1 text-xs text-emerald-800">ID pesanan: {createdOrderId}. Jika halaman pembayaran belum terbuka, lanjutkan melalui halaman Pesanan Saya.</p>
          </div>
        ) : (
          <div className="mt-6 flex flex-col gap-4 rounded-2xl bg-[#f5f8f1] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <label htmlFor="package-quantity" className="block text-sm font-bold text-[#163d2b]">Jumlah paket</label>
              <div className="mt-2 flex items-center gap-3">
                <button type="button" aria-label="Kurangi jumlah" disabled={quantity <= 1} onClick={() => setQuantity((n) => Math.max(1, n - 1))} className="h-9 w-9 rounded-full border border-slate-300 bg-white font-bold disabled:opacity-40">−</button>
                <input id="package-quantity" type="number" min="1" max={maxQuantity} value={quantity} onChange={(event) => setQuantity(Math.min(maxQuantity, Math.max(1, Number(event.target.value) || 1)))} className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-2 text-center text-sm font-bold" />
                <button type="button" aria-label="Tambah jumlah" disabled={quantity >= maxQuantity} onClick={() => setQuantity((n) => Math.min(maxQuantity, n + 1))} className="h-9 w-9 rounded-full border border-slate-300 bg-white font-bold disabled:opacity-40">+</button>
              </div>
            </div>
            <div className="sm:text-right">
              <p className="text-xs text-slate-500">Total pembayaran</p>
              <p className="text-xl font-extrabold text-[#163d2b]">{formatPrice(Number(value.discount_price) * quantity)}</p>
              <button type="button" disabled={submitting || loading || !detail || remaining < 1} onClick={startCheckout} className="mt-3 rounded-full bg-[#163d2b] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#26734d] disabled:cursor-not-allowed disabled:opacity-50">
                {submitting ? "Menyiapkan pembayaran..." : "Pesan & bayar"}
              </button>
            </div>
          </div>
        )}
        <p className="mt-3 text-xs leading-5 text-slate-500">Pembayaran diproses melalui halaman aman Midtrans. Stok ditahan sementara selama batas waktu pembayaran yang diberikan sistem.</p>
      </section>
    </div>
  );
}

function Info({ label, value, wide = false }) {
  return <div className={`rounded-xl border border-slate-100 p-4 ${wide ? "sm:col-span-2" : ""}`}>
    <p className="text-xs text-slate-500">{label}</p>
    <p className="mt-1 break-words text-sm font-bold leading-6 text-[#163d2b]">{value}</p>
  </div>;
}

export default function CustomerPackageDiscovery({ limit, showFilters = true }) {
  const [searchParams] = useSearchParams();
  const requestedPackageId = searchParams.get("packageId");
  const [packages, setPackages] = useState([]);
  const [activeFilter, setActiveFilter] = useState("Semua");
  const [keyword, setKeyword] = useState("");
  const [debouncedKeyword, setDebouncedKeyword] = useState("");
  const [coordinates, setCoordinates] = useState(null);
  const [locationMessage, setLocationMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [timeoutNotice, setTimeoutNotice] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedPackage, setSelectedPackage] = useState(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedKeyword(keyword.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    if (activeFilter !== "Terdekat") return;
    if (!navigator.geolocation) {
      setLocationMessage("Browser tidak mendukung akses lokasi. Paket ditampilkan tanpa pengurutan jarak.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { setCoordinates({ lat: coords.latitude, lon: coords.longitude }); setLocationMessage(""); },
      () => setLocationMessage("Izin lokasi tidak diberikan. Paket ditampilkan tanpa pengurutan jarak."),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  }, [activeFilter]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    setTimeoutNotice(false);
    const params = { keyword: debouncedKeyword };
    if (activeFilter === "Terbaru") params.filter = "newest";
    if (activeFilter === "Terdekat" && coordinates) {
      params.filter = "closest";
      params.lat = coordinates.lat;
      params.lon = coordinates.lon;
    }
    customerAPI.getPackages(params)
      .then((data) => { if (!cancelled) setPackages(Array.isArray(data) ? data.filter(isCurrentlyAvailable) : []); })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || "Paket gagal dimuat.");
          if (err.code === "API_REQUEST_TIMEOUT") setTimeoutNotice(true);
        }
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [debouncedKeyword, activeFilter, coordinates, reloadKey]);

  useEffect(() => {
    if (!requestedPackageId || packages.length === 0) return;
    const requestedPackage = packages.find((item) => item.id === requestedPackageId);
    if (requestedPackage) setSelectedPackage(requestedPackage);
  }, [requestedPackageId, packages]);

  const visiblePackages = useMemo(() => {
    let result = packages;
    if (activeFilter === "Promo") result = result.filter((item) => Number(item.discount_price) < Number(item.original_price));
    return typeof limit === "number" ? result.slice(0, limit) : result;
  }, [packages, activeFilter, limit]);

  return (
    <section>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-[#163d2b]">Paket surplus tersedia</h2>
          <p className="mt-1 text-sm text-slate-500">Pilih paket kejutan dari merchant di sekitarmu.</p>
        </div>
        <label className="w-full sm:max-w-sm">
          <span className="sr-only">Cari paket atau keterangan</span>
          <input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="Cari nama paket atau keterangan..." className="w-full rounded-full border border-slate-200 bg-white px-5 py-3 text-sm outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" />
        </label>
      </div>

      {showFilters && <div className="mb-5 flex flex-wrap gap-2" aria-label="Filter paket">
        {FILTERS.map((filter) => <button key={filter} type="button" onClick={() => setActiveFilter(filter)} aria-pressed={activeFilter === filter} className={`rounded-full px-4 py-2 text-sm font-bold transition ${activeFilter === filter ? "bg-[#163d2b] text-white" : "border border-slate-200 bg-white text-slate-600 hover:border-emerald-700 hover:text-emerald-800"}`}>{filter}</button>)}
      </div>}

      {locationMessage && activeFilter === "Terdekat" && <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">{locationMessage}</p>}
      {loading && <div className="rounded-2xl border border-slate-100 bg-white p-8 text-center text-sm text-slate-500">Memuat paket surplus...</div>}
      {error && <div role="alert" className="rounded-2xl border border-red-100 bg-red-50 p-5 text-sm text-red-700">{error}</div>}
      {!loading && !error && visiblePackages.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <h3 className="font-bold text-[#163d2b]">Belum ada paket yang cocok</h3>
        <p className="mt-2 text-sm text-slate-500">Coba ubah kata kunci atau filter. Paket yang pickup-nya sudah berakhir tidak ditampilkan.</p>
      </div>}

      {!loading && !error && visiblePackages.length > 0 && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {visiblePackages.map((item) => {
          const discount = item.original_price > 0 ? Math.round((1 - item.discount_price / item.original_price) * 100) : 0;
          return <article key={item.id} className="flex min-h-full flex-col rounded-2xl border border-slate-100 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
            <div className="mb-4 flex items-center justify-between gap-3">
              <span className="rounded-full bg-[#eaf3e8] px-3 py-1 text-xs font-bold uppercase tracking-wide text-[#26734d]">Surprise package</span>
              {discount > 0 && <span className="text-sm font-extrabold text-emerald-700">Hemat {discount}%</span>}
            </div>
            <h3 className="text-lg font-extrabold text-[#163d2b]">{item.title}</h3>
            <p className="mt-1 text-sm font-semibold text-slate-600">{item.business_name || "Merchant FoodSave"}</p>
            <p className="mt-3 line-clamp-3 text-sm leading-6 text-slate-500">{item.description || "Keterangan paket belum ditambahkan oleh merchant."}</p>
            <div className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-sm">
              <Row label="Kategori paket" value={item.package_category || "Belum dicantumkan"} />
              <Row label="Estimasi porsi" value={item.estimated_portions ? `± ${item.estimated_portions} porsi` : "Belum dicantumkan"} />
              <Row label="Area" value={item.city || "Belum tersedia"} />
              <Row label="Batas pickup" value={formatTime(item.pickup_end_time)} />
            </div>
            <div className="mt-auto flex items-end justify-between gap-3 pt-5">
              <div>
                <p className="text-lg font-extrabold text-[#163d2b]">{formatPrice(item.discount_price)}</p>
                {item.original_price > item.discount_price && <p className="text-xs text-slate-400 line-through">{formatPrice(item.original_price)}</p>}
              </div>
              <button type="button" onClick={() => setSelectedPackage(item)} className="rounded-full bg-[#163d2b] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#26734d]">Lihat & pesan</button>
            </div>
          </article>;
        })}
      </div>}
      {selectedPackage && <PackageDetail item={selectedPackage} onClose={() => setSelectedPackage(null)} />}

      {timeoutNotice && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/55 p-4">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="package-timeout-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-amber-100 text-xl text-amber-700">!</div>
            <h2 id="package-timeout-title" className="text-lg font-extrabold text-slate-900">Paket belum berhasil dimuat</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Server tidak merespons dalam 10 detik. Periksa apakah backend aktif di localhost:5000
              dan database sudah berjalan. Setelah itu, coba muat ulang daftar paket.
            </p>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setTimeoutNotice(false)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimeoutNotice(false);
                  setReloadKey((value) => value + 1);
                }}
                className="rounded-xl bg-[#163d2b] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#26734d]"
              >
                Coba muat ulang
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

function Row({ label, value }) {
  return <div className="flex justify-between gap-3"><span className="text-slate-500">{label}</span><span className="text-right font-semibold text-slate-700">{value}</span></div>;
}
