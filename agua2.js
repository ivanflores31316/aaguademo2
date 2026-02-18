import React, { useState, useEffect } from 'react';
import { initializeApp } from 'firebase/app';
import { 
  getFirestore, 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  onSnapshot, 
  query, 
  updateDoc 
} from 'firebase/firestore';
import { 
  getAuth, 
  signInAnonymously, 
  signInWithCustomToken, 
  onAuthStateChanged 
} from 'firebase/auth';
import { House, Lock, User, CreditCard, CheckCircle, Clock, LogOut, Settings, Database } from 'lucide-react';

// Firebase configuration from environment
const firebaseConfig = JSON.parse(__firebase_config);
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'agua-app-default';

const App = () => {
  const [user, setUser] = useState(null);
  const [view, setView] = useState('auth-choice'); // auth-choice, prop-login, prop-reg, admin-login, prop-dashboard, admin-dashboard
  const [currentUserData, setCurrentUserData] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [payments, setPayments] = useState([]);
  const [config, setConfig] = useState({
    monthly: 250,
    yearly: 2700,
    bank: "Banco del Bienestar",
    owner: "Tesorería Colonia",
    clabe: "0123 4567 8901 2345 67"
  });
  const [notice, setNotice] = useState(null);

  // Constants
  const ADMIN_CREDENTIALS = { id: "admin", pass: "agua2024" };

  // Helper for notices
  const showNotice = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  // 1. Initial Auth
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (error) {
        console.error("Auth error:", error);
      }
    };
    initAuth();

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  // 2. Load Global Config
  useEffect(() => {
    if (!auth.currentUser) return;

    const configRef = doc(db, 'artifacts', appId, 'public', 'data', 'settings', 'main');
    const unsub = onSnapshot(configRef, (docSnap) => {
      if (docSnap.exists()) {
        setConfig(prev => ({ ...prev, ...docSnap.data() }));
      }
    }, (err) => console.error("Config fetch error:", err));

    return () => unsub();
  }, [auth.currentUser]);

  // 3. Load Payments (Admin or User)
  useEffect(() => {
    if (!auth.currentUser) return;

    const paymentsRef = collection(db, 'artifacts', appId, 'public', 'data', 'payments');
    const unsub = onSnapshot(paymentsRef, (snapshot) => {
      const pList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setPayments(pList);
    }, (err) => console.error("Payments fetch error:", err));

    return () => unsub();
  }, [auth.currentUser]);

  // Actions
  const handleRegister = async (e) => {
    e.preventDefault();
    const name = e.target.regName.value;
    const house = e.target.regHouse.value.trim().toUpperCase();
    const pass = e.target.regPass.value;

    try {
      const userRef = doc(db, 'artifacts', appId, 'public', 'data', 'users', house);
      const check = await getDoc(userRef);
      if (check.exists()) {
        showNotice("Esta casa ya está registrada.");
        return;
      }
      await setDoc(userRef, { name, house, password: pass, createdAt: Date.now() });
      showNotice("Registro exitoso. Ahora inicia sesión.");
      setView('prop-login');
    } catch (err) {
      showNotice("Error al registrar: " + err.message);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    const house = e.target.loginHouse.value.trim().toUpperCase();
    const pass = e.target.loginPass.value;

    try {
      const userRef = doc(db, 'artifacts', appId, 'public', 'data', 'users', house);
      const snap = await getDoc(userRef);
      if (snap.exists() && snap.data().password === pass) {
        setCurrentUserData(snap.data());
        setView('prop-dashboard');
      } else {
        showNotice("Datos incorrectos.");
      }
    } catch (err) {
      showNotice("Error de acceso.");
    }
  };

  const handleAdminLogin = (e) => {
    e.preventDefault();
    if (e.target.adminId.value === ADMIN_CREDENTIALS.id && e.target.adminPass.value === ADMIN_CREDENTIALS.pass) {
      setIsAdmin(true);
      setView('admin-dashboard');
    } else {
      showNotice("Acceso administrativo denegado.");
    }
  };

  const reportPayment = async (e) => {
    e.preventDefault();
    const type = e.target.payType.value;
    const month = e.target.payMonth.value;
    const pid = Date.now().toString();

    try {
      await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'payments', pid), {
        id: pid,
        userHouse: currentUserData.house,
        userName: currentUserData.name,
        type,
        month,
        amount: type === 'Anual' ? config.yearly : config.monthly,
        status: 'Pendiente',
        timestamp: Date.now()
      });
      showNotice("Comprobante enviado a revisión.");
      e.target.reset();
    } catch (err) {
      showNotice("Error al enviar.");
    }
  };

  const validatePayment = async (id) => {
    try {
      const payRef = doc(db, 'artifacts', appId, 'public', 'data', 'payments', id);
      await updateDoc(payRef, { status: 'Confirmado' });
      showNotice("Pago validado.");
    } catch (err) {
      showNotice("Error al validar.");
    }
  };

  const updatePrices = async (e) => {
    e.preventDefault();
    const m = parseFloat(e.target.mPrice.value);
    const y = parseFloat(e.target.yPrice.value);
    try {
      await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'settings', 'main'), {
        ...config,
        monthly: m,
        yearly: y
      });
      showNotice("Precios actualizados.");
    } catch (err) {
      showNotice("Error al actualizar configuración.");
    }
  };

  const logout = () => {
    setCurrentUserData(null);
    setIsAdmin(false);
    setView('auth-choice');
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 font-sans">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600 font-medium">Conectando con base de datos...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 p-4 md:p-8 font-sans text-gray-800">
      {notice && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 bg-blue-900 text-white px-6 py-3 rounded-full z-50 shadow-2xl animate-bounce text-sm font-bold">
          {notice}
        </div>
      )}

      <div className="max-w-5xl mx-auto">
        <header className="mb-10 text-center">
          <h1 className="text-4xl font-black text-blue-900 mb-2 flex items-center justify-center gap-2">
            <Database className="text-blue-600" /> Sistema de Agua
          </h1>
          <div className="inline-flex items-center px-3 py-1 bg-green-100 text-green-700 rounded-full text-xs font-bold border border-green-200">
            <div className="w-2 h-2 bg-green-500 rounded-full mr-2 animate-pulse"></div> Base de Datos en la Nube
          </div>
        </header>

        {/* VISTA: SELECCIÓN */}
        {view === 'auth-choice' && (
          <div className="grid md:grid-cols-2 gap-8 mt-12">
            <button onClick={() => setView('prop-login')} className="group bg-white p-10 rounded-3xl shadow-xl hover:shadow-2xl transition-all border-2 border-transparent hover:border-blue-500">
              <House size={48} className="mx-auto mb-4 text-blue-600 group-hover:scale-110 transition-transform" />
              <h3 className="text-2xl font-bold">Soy Propietario</h3>
              <p className="text-gray-500 mt-2">Registra pagos y consulta deudas</p>
            </button>
            <button onClick={() => setView('admin-login')} className="group bg-gray-900 p-10 rounded-3xl shadow-xl hover:shadow-2xl transition-all text-white">
              <Lock size={48} className="mx-auto mb-4 text-blue-400 group-hover:scale-110 transition-transform" />
              <h3 className="text-2xl font-bold">Administración</h3>
              <p className="text-gray-400 mt-2">Control total y validación de pagos</p>
            </button>
          </div>
        )}

        {/* VISTA: LOGIN PROP */}
        {view === 'prop-login' && (
          <div className="max-w-md mx-auto bg-white p-8 rounded-3xl shadow-2xl">
            <h2 className="text-2xl font-bold mb-6 text-center">Inicia Sesión</h2>
            <form onSubmit={handleLogin} className="space-y-4">
              <input name="loginHouse" placeholder="Número de Casa (Ej: B-10)" required className="w-full p-4 bg-gray-50 border rounded-2xl outline-blue-500" />
              <input name="loginPass" type="password" placeholder="Tu Contraseña" required className="w-full p-4 bg-gray-50 border rounded-2xl outline-blue-500" />
              <button className="w-full bg-blue-600 text-white py-4 rounded-2xl font-bold shadow-lg shadow-blue-200">Ingresar</button>
            </form>
            <p className="mt-6 text-center text-sm">¿Primera vez? <button onClick={() => setView('prop-reg')} className="text-blue-600 font-bold">Regístrate aquí</button></p>
            <button onClick={() => setView('auth-choice')} className="w-full mt-4 text-gray-400 text-sm">Volver</button>
          </div>
        )}

        {/* VISTA: REGISTRO PROP */}
        {view === 'prop-reg' && (
          <div className="max-w-md mx-auto bg-white p-8 rounded-3xl shadow-2xl">
            <h2 className="text-2xl font-bold mb-6 text-center">Crea tu Cuenta</h2>
            <form onSubmit={handleRegister} className="space-y-4">
              <input name="regName" placeholder="Nombre Completo" required className="w-full p-4 bg-gray-50 border rounded-2xl outline-blue-500" />
              <input name="regHouse" placeholder="Número de Casa (ID)" required className="w-full p-4 bg-gray-50 border rounded-2xl outline-blue-500" />
              <input name="regPass" type="password" placeholder="Elige una Contraseña" required className="w-full p-4 bg-gray-50 border rounded-2xl outline-blue-500" />
              <button className="w-full bg-green-600 text-white py-4 rounded-2xl font-bold shadow-lg shadow-green-200">Registrar Casa</button>
            </form>
            <button onClick={() => setView('prop-login')} className="w-full mt-4 text-blue-600 font-bold text-sm">Ya tengo cuenta</button>
          </div>
        )}

        {/* VISTA: LOGIN ADMIN */}
        {view === 'admin-login' && (
          <div className="max-w-md mx-auto bg-gray-900 p-8 rounded-3xl shadow-2xl text-white">
            <h2 className="text-2xl font-bold mb-6 text-center text-blue-400">Panel Maestro</h2>
            <form onSubmit={handleAdminLogin} className="space-y-4">
              <input name="adminId" placeholder="ID Administrador" required className="w-full p-4 bg-gray-800 border-none rounded-2xl text-white" />
              <input name="adminPass" type="password" placeholder="Contraseña de Seguridad" required className="w-full p-4 bg-gray-800 border-none rounded-2xl text-white" />
              <button className="w-full bg-blue-500 text-white py-4 rounded-2xl font-bold">Autenticar Panel</button>
            </form>
            <button onClick={() => setView('auth-choice')} className="w-full mt-4 text-gray-500 text-sm">Cancelar</button>
          </div>
        )}

        {/* DASHBOARD PROPIETARIO */}
        {view === 'prop-dashboard' && currentUserData && (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-3xl shadow-lg flex justify-between items-center">
              <div>
                <p className="text-gray-500 text-sm">Bienvenido(a)</p>
                <h2 className="text-2xl font-bold text-blue-900">{currentUserData.name}</h2>
                <span className="bg-blue-100 text-blue-700 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">Casa {currentUserData.house}</span>
              </div>
              <button onClick={logout} className="p-3 bg-red-50 text-red-500 rounded-2xl hover:bg-red-100 transition-colors"><LogOut /></button>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <div className="bg-white p-8 rounded-3xl shadow-lg">
                <h3 className="text-lg font-bold mb-4 flex items-center gap-2 text-blue-800">
                  <CreditCard /> Datos de Pago
                </h3>
                <div className="bg-blue-50 p-6 rounded-2xl border border-blue-100 space-y-2 text-sm">
                  <p><strong>Banco:</strong> {config.bank}</p>
                  <p><strong>Titular:</strong> {config.owner}</p>
                  <p><strong>CLABE:</strong> {config.clabe}</p>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <div className="p-3 bg-gray-50 rounded-xl text-center">
                    <p className="text-xs text-gray-500">Mes</p>
                    <p className="font-bold text-blue-600">${config.monthly}</p>
                  </div>
                  <div className="p-3 bg-gray-50 rounded-xl text-center">
                    <p className="text-xs text-gray-500">Anual</p>
                    <p className="font-bold text-blue-600">${config.yearly}</p>
                  </div>
                </div>
              </div>

              <div className="bg-white p-8 rounded-3xl shadow-lg">
                <h3 className="text-lg font-bold mb-4">Reportar Pago</h3>
                <form onSubmit={reportPayment} className="space-y-4">
                  <select name="payType" className="w-full p-4 bg-gray-50 border rounded-2xl outline-blue-500">
                    <option value="Mensual">Pago Mensual</option>
                    <option value="Anual">Anualidad Completa</option>
                  </select>
                  <input name="payMonth" type="month" required className="w-full p-4 bg-gray-50 border rounded-2xl outline-blue-500" />
                  <button className="w-full bg-blue-600 text-white py-4 rounded-2xl font-bold hover:shadow-lg transition-all">Enviar a Revisión</button>
                </form>
              </div>
            </div>

            <div className="bg-white p-8 rounded-3xl shadow-lg">
              <h3 className="text-xl font-bold mb-6 border-b pb-4">Mis Pagos Recientes</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="text-gray-400 text-sm uppercase tracking-widest">
                    <tr>
                      <th className="pb-4 font-medium">Mes/Periodo</th>
                      <th className="pb-4 font-medium text-center">Monto</th>
                      <th className="pb-4 font-medium text-right">Estatus</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.filter(p => p.userHouse === currentUserData.house).map(p => (
                      <tr key={p.id} className="border-t border-gray-50">
                        <td className="py-4 font-bold">{p.month}</td>
                        <td className="py-4 text-center text-blue-600 font-bold">${p.amount}</td>
                        <td className="py-4 text-right">
                          <span className={`px-4 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 ${p.status === 'Confirmado' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                            {p.status === 'Confirmado' ? <CheckCircle size={12} /> : <Clock size={12} />}
                            {p.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* DASHBOARD ADMIN */}
        {view === 'admin-dashboard' && isAdmin && (
          <div className="space-y-6">
            <div className="bg-gray-900 text-white p-6 rounded-3xl shadow-xl flex justify-between items-center">
              <h2 className="text-2xl font-bold flex items-center gap-2"><Settings className="text-blue-400" /> Panel Administrador</h2>
              <button onClick={logout} className="text-red-400 font-bold hover:text-red-300">Salir del Panel</button>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              <div className="bg-white p-6 rounded-3xl shadow-lg border-t-8 border-green-500">
                <p className="text-gray-500 text-sm font-bold uppercase">Recaudado Total</p>
                <div className="text-4xl font-black text-green-600 mt-2">
                  ${payments.filter(p => p.status === 'Confirmado').reduce((acc, c) => acc + (parseFloat(c.amount) || 0), 0).toFixed(2)}
                </div>
              </div>

              <div className="md:col-span-2 bg-white p-8 rounded-3xl shadow-lg">
                <h3 className="text-lg font-bold mb-4 flex items-center gap-2"><Clock className="text-yellow-500" /> Pagos por Validar</h3>
                <div className="space-y-3">
                  {payments.filter(p => p.status === 'Pendiente').length === 0 && <p className="text-gray-400 text-center py-4">No hay pagos pendientes de revisión.</p>}
                  {payments.filter(p => p.status === 'Pendiente').map(p => (
                    <div key={p.id} className="flex flex-col md:flex-row md:items-center justify-between p-4 bg-gray-50 rounded-2xl gap-4">
                      <div>
                        <p className="font-bold text-gray-800">Casa {p.userHouse} — {p.userName}</p>
                        <p className="text-xs text-gray-500">Mes: {p.month} | Monto: <span className="text-blue-600 font-bold">${p.amount}</span></p>
                      </div>
                      <button onClick={() => validatePayment(p.id)} className="bg-green-600 text-white px-6 py-2 rounded-xl font-bold text-sm shadow-md hover:bg-green-700 transition-colors">Confirmar Recibido</button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="bg-white p-8 rounded-3xl shadow-lg">
              <h3 className="text-lg font-bold mb-6">Configuración de Precios</h3>
              <form onSubmit={updatePrices} className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                  <label className="block text-xs font-bold text-gray-500 mb-2 uppercase">Cuota Mensual ($)</label>
                  <input name="mPrice" type="number" step="0.01" defaultValue={config.monthly} className="w-full p-4 bg-gray-50 border rounded-2xl outline-blue-500" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-500 mb-2 uppercase">Cuota Anual ($)</label>
                  <input name="yPrice" type="number" step="0.01" defaultValue={config.yearly} className="w-full p-4 bg-gray-50 border rounded-2xl outline-blue-500" />
                </div>
                <div className="flex items-end">
                  <button className="w-full bg-blue-900 text-white py-4 rounded-2xl font-bold shadow-lg">Guardar en Nube</button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default App;