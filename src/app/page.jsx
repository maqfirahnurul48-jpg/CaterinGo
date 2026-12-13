
'use client';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  UtensilsCrossed,
  LogOut,
  Plus,
  Pencil,
  Trash2,
  CheckCircle2,
  XCircle,
  MessageSquare,
  Send,
  ImagePlus,
} from 'lucide-react';

import { supabase } from '@/lib/supabaseClient';
import { rupiah, parseRupiahInput, getSisaBayar } from '@/lib/formatters';

import {
  isSupabaseConfigured,
  fetchUserProfile,
  signInWithEmailPassword,
  signUpCustomer,
  signOutUser,
  fetchMenusFromDb,
  createMenuInDb,
  updateMenuInDb,
  deleteMenuInDb,
  fetchOrdersFromDb,
  createOrderInDb,
  updateOrderStatusInDb,
  recordPaymentInDb,
  sendOrderMessageInDb,
  uploadOrderAttachmentInDb,
} from '@/lib/cateringoService';

const STATUS_LIST = [
  'Menunggu Konfirmasi',
  'Dikonfirmasi',
  'Diproses',
  'Selesai',
  'Ditolak',
];

export default function CaterinGoPage() {
  const [currentUser, setCurrentUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [loadingData, setLoadingData] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [menus, setMenus] = useState([]);
  const [orders, setOrders] = useState([]);
  const [page, setPage] = useState('login');

  const [notice, setNotice] = useState('');

  const notify = useCallback((msg) => {
    setNotice(msg);
  }, []);

  useEffect(() => {
    if (!notice) return;

    const timer = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  const [authMode, setAuthMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [authError, setAuthError] = useState('');

  const [custTab, setCustTab] = useState('katalog');
  const [categoryFilter, setCategoryFilter] = useState('Semua');
  const [selectedMenu, setSelectedMenu] = useState(null);
  const [qty, setQty] = useState(20);
  const [eventDate, setEventDate] = useState('');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [orderError, setOrderError] = useState('');

  const [adminTab, setAdminTab] = useState('pesanan');
  const [editingMenuId, setEditingMenuId] = useState(null);

  const [menuForm, setMenuForm] = useState({
    name: '',
    category: 'Nasi Kotak',
    price: '',
    unit: 'kotak',
    description: '',
    available: true,
  });

  const [payInputs, setPayInputs] = useState({});
  const [openChats, setOpenChats] = useState({});
  const [chatDrafts, setChatDrafts] = useState({});

  const toggleChat = (orderId) => {
    setOpenChats((prev) => ({
      ...prev,
      [orderId]: !prev[orderId],
    }));
  };

  const handleChatDraftChange = (orderId, value) => {
    setChatDrafts((prev) => ({
      ...prev,
      [orderId]: value,
    }));
  };

  // Mengirim pesan teks pada chat pesanan
  const handleSendChat = async (e, order) => {
    e.preventDefault();

    if (!currentUser) return;

    const text = String(chatDrafts[order.id] || '').trim();
    if (!text) return;

    setSubmitting(true);

    try {
      const sent = await sendOrderMessageInDb({
        orderId: order.id,
        sender: currentUser,
        messageText: text,
      });

      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? {
                ...o,
                messages: [...(o.messages || []), sent],
              }
            : o
        )
      );

      setChatDrafts((prev) => ({
        ...prev,
        [order.id]: '',
      }));

      setOpenChats((prev) => ({
        ...prev,
        [order.id]: true,
      }));
    } catch (err) {
      notify(err.message || 'Gagal mengirim pesan.');
    } finally {
      setSubmitting(false);
    }
  };

  // Mengunggah foto bukti transfer ke Supabase Storage
  const handleSendChatImage = async (e, order) => {
    const file = e.target.files?.[0];
    const inputElement = e.target;

    if (!file || !currentUser) return;

    try {
      setSubmitting(true);

      const sent = await uploadOrderAttachmentInDb({
        orderId: order.id,
        sender: currentUser,
        file,
        messageText: 'Bukti transfer',
      });

      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? {
                ...o,
                messages: [...(o.messages || []), sent],
              }
            : o
        )
      );

      setOpenChats((prev) => ({
        ...prev,
        [order.id]: true,
      }));

      notify('Foto berhasil dikirim ke chat pesanan.');
    } catch (err) {
      notify(err.message || 'Gagal mengirim foto.');
    } finally {
      setSubmitting(false);
      inputElement.value = '';
    }
  };

  const loadWorkspaceData = useCallback(
    async (userObj) => {
      if (!userObj || !isSupabaseConfigured()) return;

      setLoadingData(true);

      try {
        const [menuRows, orderRows] = await Promise.all([
          fetchMenusFromDb(),
          fetchOrdersFromDb(userObj),
        ]);

        setMenus(menuRows);
        setOrders(orderRows);
      } catch (err) {
        notify(err.message || 'Gagal memuat data dari database.');
      } finally {
        setLoadingData(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    let active = true;

    async function initSession() {
      if (!isSupabaseConfigured()) {
        if (active) setAuthChecking(false);
        return;
      }

      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (session?.user && active) {
          const profile = await fetchUserProfile(
            session.user.id,
            session.user.email,
            session.user.user_metadata?.full_name
          );

          if (!active) return;

          setCurrentUser(profile);

          if (profile?.role === 'admin') {
            setPage('admin');
            setAdminTab('pesanan');
          } else {
            setPage('customer');
            setCustTab('katalog');
          }

          await loadWorkspaceData(profile);
        }
      } catch (err) {
        console.error('Session check error:', err);
      } finally {
        if (active) setAuthChecking(false);
      }
    }

    initSession();

    if (!isSupabaseConfigured()) {
      return () => {
        active = false;
      };
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!active) return;

      if (event === 'SIGNED_OUT' || !session?.user) {
        setCurrentUser(null);
        setOrders([]);
        setPage('login');
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadWorkspaceData]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    setSubmitting(true);

    try {
      const profile = await signInWithEmailPassword(email, password);

      setCurrentUser(profile);
      setEmail('');
      setPassword('');

      if (profile.role === 'admin') {
        setPage('admin');
        setAdminTab('pesanan');
      } else {
        setPage('customer');
        setCustTab('katalog');
      }

      await loadWorkspaceData(profile);
      notify(`Selamat datang, ${profile.name}`);
    } catch (err) {
      setAuthError(err.message || 'Email atau password salah.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setAuthError('');

    if (!name.trim() || !email.trim() || password.length < 6 || !phone.trim()) {
      setAuthError('Isi nama, email, no. HP, dan password (min. 6 karakter).');
      return;
    }

    setSubmitting(true);

    try {
      const { profile, hasSession } = await signUpCustomer({
        name,
        phone,
        email,
        password,
      });

      setName('');
      setEmail('');
      setPassword('');
      setPhone('');

      if (hasSession && profile) {
        setCurrentUser(profile);
        setPage('customer');
        setCustTab('katalog');
        await loadWorkspaceData(profile);
        notify('Akun pelanggan berhasil dibuat.');
      } else {
        setAuthMode('login');
        notify('Akun terdaftar. Silakan masuk menggunakan email dan password Anda.');
      }
    } catch (err) {
      setAuthError(err.message || 'Gagal mendaftarkan akun.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await signOutUser();
    setCurrentUser(null);
    setSelectedMenu(null);
    setOrders([]);
    setPage('login');
    setAuthMode('login');
  };

  const visibleMenus = useMemo(() => {
    return menus.filter((m) => {
      if (categoryFilter !== 'Semua' && m.category !== categoryFilter) {
        return false;
      }

      return true;
    });
  }, [menus, categoryFilter]);

  const myOrders = useMemo(() => {
    if (!currentUser || currentUser.role !== 'customer') return [];

    return orders.filter((o) => o.customerId === currentUser.id);
  }, [orders, currentUser]);

  const startOrder = (menu) => {
    setOrderError('');
    setSelectedMenu(menu);
    setQty(menu.unit === 'paket' ? 1 : 20);
    setEventDate('');
    setLocation('');
    setNotes('');
  };

  const submitOrder = async (e) => {
    e.preventDefault();

    if (!selectedMenu || !currentUser || currentUser.role !== 'customer') {
      return;
    }

    const numQty = Number(qty);

    if (!numQty || numQty < 1) {
      setOrderError('Jumlah pesanan minimal 1.');
      return;
    }

    if (!eventDate) {
      setOrderError('Tanggal acara wajib diisi.');
      return;
    }

    if (!location.trim()) {
      setOrderError('Lokasi acara wajib diisi.');
      return;
    }

    setSubmitting(true);

    try {
      const created = await createOrderInDb({
        customer: currentUser,
        menu: selectedMenu,
        quantity: numQty,
        eventDate,
        location,
        notes,
      });

      setOrders((prev) => [created, ...prev]);
      setSelectedMenu(null);
      setCustTab('pesanan');

      setOpenChats((prev) => ({
        ...prev,
        [created.id]: true,
      }));

      notify(`Pesanan ${created.code} terkirim ke database.`);
    } catch (err) {
      setOrderError(err.message || 'Gagal mengirim pesanan.');
    } finally {
      setSubmitting(false);
    }
  };

  const isAdmin = currentUser && currentUser.role === 'admin';

  const resetMenuForm = () => {
    setEditingMenuId(null);

    setMenuForm({
      name: '',
      category: 'Nasi Kotak',
      price: '',
      unit: 'kotak',
      description: '',
      available: true,
    });
  };

  const handleSaveMenu = async (e) => {
    e.preventDefault();

    if (!isAdmin) return;

    const priceNum = Number(menuForm.price);

    if (!menuForm.name.trim() || !priceNum || priceNum <= 0) {
      notify('Nama menu dan harga wajib diisi dengan benar.');
      return;
    }

    setSubmitting(true);

    try {
      if (editingMenuId) {
        const updated = await updateMenuInDb(editingMenuId, menuForm);

        setMenus((prev) =>
          prev.map((m) => (m.id === editingMenuId ? updated : m))
        );

        notify('Menu diperbarui.');
      } else {
        const created = await createMenuInDb(menuForm);

        setMenus((prev) => [created, ...prev]);
        notify('Menu ditambahkan.');
      }

      resetMenuForm();
    } catch (err) {
      notify(err.message || 'Gagal menyimpan menu.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditMenu = (menu) => {
    setEditingMenuId(menu.id);

    setMenuForm({
      name: menu.name,
      category: menu.category,
      price: String(menu.price),
      unit: menu.unit,
      description: menu.description || '',
      available: Boolean(menu.available),
    });
  };

  const handleDeleteMenu = async (id) => {
    if (!isAdmin) return;

    setSubmitting(true);

    try {
      await deleteMenuInDb(id);

      setMenus((prev) => prev.filter((m) => m.id !== id));

      if (editingMenuId === id) resetMenuForm();

      notify('Menu dihapus.');
    } catch (err) {
      notify(err.message || 'Gagal menghapus menu.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (orderId, nextStatus) => {
    if (!isAdmin) return;

    setSubmitting(true);

    try {
      await updateOrderStatusInDb(orderId, nextStatus);

      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId ? { ...o, status: nextStatus } : o
        )
      );

      notify(`Status diubah menjadi ${nextStatus}.`);
    } catch (err) {
      notify(err.message || 'Gagal mengubah status pesanan.');
    } finally {
      setSubmitting(false);
    }
  };

  // Mencatat pembayaran setelah admin memeriksa bukti transfer
  const handleRecordPayment = async (order) => {
    if (!isAdmin) return;

    const input = payInputs[order.id] || { type: 'DP', amount: '' };
    const payType = input.type || 'DP';
    const sisa = Math.round(getSisaBayar(order));

    if (sisa <= 0) {
      notify('Pesanan ini sudah lunas.');
      return;
    }

    const amt =
      payType === 'Pelunasan' && String(input.amount ?? '').trim() === ''
        ? sisa
        : parseRupiahInput(input.amount);

    if (!Number.isFinite(amt) || amt <= 0) {
      notify('Masukkan nominal pembayaran yang valid (lebih dari Rp 0).');
      return;
    }

    if (amt > sisa) {
      notify(`Nominal (${rupiah(amt)}) melebihi sisa bayar (${rupiah(sisa)}).`);
      return;
    }

    setSubmitting(true);

    try {
      const result = await recordPaymentInDb({
        order,
        adminId: currentUser.id,
        paymentType: payType,
        amount: amt,
      });

      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? {
                ...o,
                paidAmount: result.paidAmount,
                remainingAmount: result.remainingAmount,
                payments: [...(o.payments || []), result.payment],
              }
            : o
        )
      );

      setPayInputs((prev) => ({
        ...prev,
        [order.id]: { type: payType, amount: '' },
      }));

      notify(`Pembayaran ${payType} sebesar ${rupiah(amt)} berhasil dicatat.`);
    } catch (err) {
      notify(err.message || 'Gagal mencatat pembayaran.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePaymentTypeChange = (orderId, nextType) => {
    const targetOrder = orders.find((o) => o.id === orderId);
    const sisa = targetOrder ? Math.round(getSisaBayar(targetOrder)) : 0;

    setPayInputs((prev) => {
      const existing = prev[orderId] || { type: 'DP', amount: '' };

      return {
        ...prev,
        [orderId]: {
          type: nextType,
          amount:
            nextType === 'Pelunasan' && sisa > 0
              ? String(sisa)
              : existing.type === 'Pelunasan'
              ? ''
              : existing.amount,
        },
      };
    });
  };

  const handlePaymentAmountChange = (orderId, rawValue) => {
    const cleaned = String(rawValue ?? '').replace(/\D+/g, '');

    setPayInputs((prev) => {
      const existing = prev[orderId] || { type: 'DP', amount: '' };

      return {
        ...prev,
        [orderId]: {
          ...existing,
          amount: cleaned,
        },
      };
    });
  };

  const stats = useMemo(() => {
    const aktif = orders.filter((o) => o.status !== 'Ditolak');

    const totalPesanan = orders.length;
    const menunggu = orders.filter(
      (o) => o.status === 'Menunggu Konfirmasi'
    ).length;
    const selesai = orders.filter((o) => o.status === 'Selesai').length;

    const pendapatan = aktif.reduce(
      (sum, o) => sum + Math.round(Number(o.paidAmount) || 0),
      0
    );

    const sisaTagihan = aktif.reduce(
      (sum, o) => sum + Math.round(getSisaBayar(o)),
      0
    );

    return {
      totalPesanan,
      menunggu,
      selesai,
      pendapatan,
      sisaTagihan,
    };
  }, [orders]);

  // Tampilan chat untuk pelanggan dan admin
  const renderOrderChatBox = (order) => {
    const isOpen = Boolean(openChats[order.id]);
    const msgList = Array.isArray(order.messages) ? order.messages : [];
    const draft = chatDrafts[order.id] || '';

    return (
      <div className="pt-2.5 border-t border-[#F2EAE0] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => toggleChat(order.id)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5C3A21] hover:text-[#3E2212]"
          >
            <MessageSquare className="w-3.5 h-3.5 text-[#8B5A2B]" />
            <span>Chat Konfirmasi ({msgList.length})</span>
          </button>

          <span className="text-[11px] text-[#7A5C43]">
            {currentUser?.role === 'customer'
              ? 'Konfirmasi detail / pembayaran ke admin'
              : 'Balas konfirmasi pelanggan'}
          </span>
        </div>

        {isOpen && (
          <div className="bg-[#FAF6F0] rounded-xl border border-[#E5D8C5] p-3 space-y-2.5">
            <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
              {msgList.length === 0 ? (
                <p className="text-[11px] text-[#7A5C43] text-center py-2">
                  Belum ada pesan pada pesanan ini. Kirim pesan atau foto untuk konfirmasi ke admin.
                </p>
              ) : (
                msgList.map((m) => {
                  const isMine = m.senderId === currentUser?.id;

                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${
                        isMine ? 'items-end' : 'items-start'
                      }`}
                    >
                      <span className="text-[10px] text-[#7A5C43] mb-0.5">
                        {isMine ? 'Anda' : m.senderName}
                      </span>

                      <div
                        className={`max-w-[85%] px-3 py-2 rounded-xl text-xs leading-relaxed ${
                          isMine
                            ? 'bg-[#3E2212] text-[#FAF6F0]'
                            : 'bg-white text-[#2C1810] border border-[#E5D8C5]'
                        }`}
                      >
                        {m.text && <p>{m.text}</p>}

                        {m.imageUrl && (
                          <a
                            href={m.imageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block mt-2"
                          >
                            <img
                              src={m.imageUrl}
                              alt="Bukti transfer"
                              className="w-full max-w-[220px] max-h-48 object-contain rounded-lg bg-white"
                            />

                            <span className="block mt-1 text-[10px] underline">
                              Lihat foto
                            </span>
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form
              onSubmit={(e) => handleSendChat(e, order)}
              className="flex flex-wrap items-center gap-2 pt-1"
            >
              <input
                type="text"
                value={draft}
                onChange={(e) =>
                  handleChatDraftChange(order.id, e.target.value)
                }
                placeholder={
                  currentUser?.role === 'customer'
                    ? 'Tulis pesan ke admin...'
                    : 'Tulis balasan ke pelanggan...'
                }
                className="flex-1 min-w-[130px] px-3 py-1.5 rounded-xl text-xs bg-white border border-[#D5C3AA] focus:outline-none focus:border-[#8B5A2B]"
              />

              <button
                type="submit"
                disabled={submitting || !draft.trim()}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#3E2212] text-[#FAF6F0] hover:bg-[#57311B] disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Kirim</span>
              </button>

              <label
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#EFE6D8] text-[#3E2212] ${
                  submitting
                    ? 'opacity-50 cursor-not-allowed'
                    : 'cursor-pointer hover:bg-[#E2D3BC]'
                }`}
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>Foto</span>

                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={submitting}
                  onChange={(e) => handleSendChatImage(e, order)}
                />
              </label>
            </form>

            <p className="text-[10px] text-[#7A5C43]">
              Format foto JPG, PNG, atau WEBP. Maksimal 5 MB.
            </p>
          </div>
        )}
      </div>
    );
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#FAF6F0] text-[#3E2212] flex items-center justify-center p-4 font-sans">
        <div className="bg-white rounded-2xl border border-[#E5D8C5] px-6 py-4 text-xs font-semibold shadow-sm">
          Memuat sesi CaterinGo...
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-[#FAF6F0] text-[#2C1810] flex items-center justify-center p-4 font-sans">
        <div className="w-full max-w-sm bg-white rounded-2xl border border-[#E5D8C5] p-6 shadow-sm space-y-5">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#3E2212] text-[#FAF6F0] flex items-center justify-center">
              <UtensilsCrossed className="w-7 h-7" />
            </div>

            <h1 className="text-xl font-bold text-[#3E2212]">CaterinGo</h1>

            <p className="text-xs text-[#7A5C43]">
              {authMode === 'login'
                ? 'Masuk ke akun Anda'
                : 'Daftar akun pelanggan'}
            </p>
          </div>

          {!isSupabaseConfigured() && (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
              Isi <strong>NEXT_PUBLIC_SUPABASE_URL</strong> dan{' '}
              <strong>NEXT_PUBLIC_SUPABASE_ANON_KEY</strong> pada variabel
              lingkungan agar terhubung ke database online.
            </div>
          )}

          {notice && (
            <div className="p-2.5 rounded-xl bg-[#EFE6D8] border border-[#D4BC9A] text-xs font-semibold text-[#3E2212]">
              {notice}
            </div>
          )}

          {authError && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {authError}
            </div>
          )}

          {authMode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#3E2212] mb-1">
                  Email
                </label>

                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  className="w-full px-3 py-2 rounded-xl text-sm bg-[#FAF6F0] border border-[#D5C3AA] focus:bg-white focus:outline-none focus:border-[#8B5A2B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3E2212] mb-1">
                  Password
                </label>

                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 rounded-xl text-sm bg-[#FAF6F0] border border-[#D5C3AA] focus:bg-white focus:outline-none focus:border-[#8B5A2B]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl text-sm font-semibold bg-[#3E2212] text-[#FAF6F0] hover:bg-[#57311B] disabled:opacity-60"
              >
                {submitting ? 'Memproses...' : 'Masuk'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#3E2212] mb-1">
                  Nama Lengkap
                </label>

                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-sm bg-[#FAF6F0] border border-[#D5C3AA]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3E2212] mb-1">
                  No. HP
                </label>

                <input
                  type="text"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-sm bg-[#FAF6F0] border border-[#D5C3AA]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3E2212] mb-1">
                  Email
                </label>

                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-sm bg-[#FAF6F0] border border-[#D5C3AA]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3E2212] mb-1">
                  Password (min. 6 karakter)
                </label>

                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-sm bg-[#FAF6F0] border border-[#D5C3AA]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl text-sm font-semibold bg-[#3E2212] text-[#FAF6F0] hover:bg-[#57311B] disabled:opacity-60"
              >
                {submitting ? 'Mendaftarkan...' : 'Daftar'}
              </button>
            </form>
          )}

          <div className="text-center text-xs text-[#6E523B] pt-2 border-t border-[#EFE6D8]">
            {authMode === 'login' ? (
              <>
                Belum punya akun pelanggan?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setAuthError('');
                  }}
                  className="font-bold text-[#8B5A2B] underline"
                >
                  Daftar
                </button>
              </>
            ) : (
              <>
                Sudah punya akun?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthError('');
                  }}
                  className="font-bold text-[#8B5A2B] underline"
                >
                  Masuk
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#2C1810] font-sans">
      <header className="bg-white border-b border-[#E5D8C5] sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#3E2212] text-[#FAF6F0] flex items-center justify-center">
              <UtensilsCrossed className="w-4 h-4" />
            </div>

            <div>
              <span className="font-bold text-[#3E2212]">CaterinGo</span>

              <span className="ml-2 text-[11px] px-2 py-0.5 rounded-full bg-[#EFE6D8] text-[#5C3A21] font-semibold">
                {currentUser.role === 'admin' ? 'Admin' : 'Pelanggan'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs font-medium text-[#5C3A21]">
              {currentUser.name}
            </span>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#EFE6D8] text-[#3E2212] hover:bg-[#E2D3BC]"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      {notice && (
        <div className="max-w-5xl mx-auto px-4 pt-4">
          <div className="px-4 py-2.5 rounded-xl bg-[#EFE6D8] border border-[#D4BC9A] text-xs font-semibold text-[#3E2212]">
            {notice}
          </div>
        </div>
      )}

      {loadingData && (
        <div className="max-w-5xl mx-auto px-4 pt-3">
          <div className="text-[11px] text-[#7A5C43]">
            Menyinkronkan data dengan database...
          </div>
        </div>
      )}

      <main className="max-w-5xl mx-auto px-4 py-6 space-y-6">
        {currentUser.role === 'customer' && page === 'customer' && (
          <>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCustTab('katalog')}
                className={`px-4 py-2 rounded-xl text-xs font-semibold border ${
                  custTab === 'katalog'
                    ? 'bg-[#3E2212] text-[#FAF6F0] border-[#3E2212]'
                    : 'bg-white text-[#5C3A21] border-[#E5D8C5]'
                }`}
              >
                Katalog Menu
              </button>

              <button
                type="button"
                onClick={() => setCustTab('pesanan')}
                className={`px-4 py-2 rounded-xl text-xs font-semibold border ${
                  custTab === 'pesanan'
                    ? 'bg-[#3E2212] text-[#FAF6F0] border-[#3E2212]'
                    : 'bg-white text-[#5C3A21] border-[#E5D8C5]'
                }`}
              >
                Pesanan Saya ({myOrders.length})
              </button>
            </div>

            {custTab === 'katalog' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2 flex-wrap">
                  {['Semua', 'Nasi Kotak', 'Prasmanan', 'Paket Acara'].map(
                    (cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategoryFilter(cat)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                          categoryFilter === cat
                            ? 'bg-[#8B5A2B] text-white border-[#8B5A2B]'
                            : 'bg-white text-[#5C3A21] border-[#E5D8C5]'
                        }`}
                      >
                        {cat}
                      </button>
                    )
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {visibleMenus.map((m) => (
                    <div
                      key={m.id}
                      className="bg-white rounded-2xl border border-[#E5D8C5] p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#EFE6D8] text-[#5C3A21]">
                            {m.category}
                          </span>

                          <span className="text-[11px] font-medium text-[#7A5C43]">
                            {m.available ? 'Tersedia' : 'Habis'}
                          </span>
                        </div>

                        <h3 className="text-base font-bold text-[#3E2212]">
                          {m.name}
                        </h3>

                        <p className="text-xs text-[#6E523B]">
                          {m.description}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-[#F2EAE0] flex items-center justify-between">
                        <div>
                          <p className="text-sm font-bold text-[#3E2212]">
                            {rupiah(m.price)}{' '}
                            <span className="text-xs font-normal text-[#7A5C43]">
                              / {m.unit}
                            </span>
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={!m.available}
                          onClick={() => startOrder(m)}
                          className={`px-3.5 py-2 rounded-xl text-xs font-semibold ${
                            m.available
                              ? 'bg-[#3E2212] text-[#FAF6F0] hover:bg-[#57311B]'
                              : 'bg-stone-200 text-stone-500 cursor-not-allowed'
                          }`}
                        >
                          Pesan
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {custTab === 'pesanan' && (
              <div className="space-y-3">
                {myOrders.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-[#E5D8C5] p-8 text-center text-xs text-[#6E523B]">
                    Belum ada pesanan.
                  </div>
                ) : (
                  myOrders.map((o) => (
                    <div
                      key={o.id}
                      className="bg-white rounded-2xl border border-[#E5D8C5] p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-bold text-[#8B5A2B]">
                            {o.code}
                          </span>

                          <h3 className="text-sm font-bold text-[#3E2212]">
                            {o.menuName} ({o.quantity}x)
                          </h3>

                          <p className="text-xs text-[#6E523B]">
                            Tanggal Acara: {o.eventDate} • Lokasi: {o.location}
                          </p>
                        </div>

                        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[#EFE6D8] text-[#3E2212]">
                          {o.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#F2EAE0] text-xs">
                        <div className="bg-[#FAF6F0] p-2.5 rounded-xl">
                          <span className="text-[#7A5C43] block">Total</span>
                          <strong className="text-[#3E2212]">
                            {rupiah(o.totalAmount)}
                          </strong>
                        </div>

                        <div className="bg-[#FAF6F0] p-2.5 rounded-xl">
                          <span className="text-[#7A5C43] block">
                            Sudah Bayar
                          </span>
                          <strong className="text-emerald-800">
                            {rupiah(o.paidAmount)}
                          </strong>
                        </div>

                        <div className="bg-[#FAF6F0] p-2.5 rounded-xl">
                          <span className="text-[#7A5C43] block">
                            Sisa Bayar
                          </span>
                          <strong className="text-[#8B5A2B]">
                            {rupiah(getSisaBayar(o))}
                          </strong>
                        </div>
                      </div>

                      {renderOrderChatBox(o)}
                    </div>
                  ))
                )}
              </div>
            )}

            {selectedMenu && (
              <div className="fixed inset-0 z-30 bg-black/40 flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl border border-[#E5D8C5] max-w-md w-full p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-[#3E2212]">
                      Pesan: {selectedMenu.name}
                    </h3>

                    <button
                      type="button"
                      onClick={() => setSelectedMenu(null)}
                      className="text-xs font-semibold text-[#7A5C43]"
                    >
                      Tutup
                    </button>
                  </div>

                  {orderError && (
                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                      {orderError}
                    </div>
                  )}

                  <form onSubmit={submitOrder} className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Jumlah ({selectedMenu.unit})
                      </label>

                      <input
                        type="number"
                        min="1"
                        required
                        value={qty}
                        onChange={(e) => setQty(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl text-sm bg-[#FAF6F0] border border-[#D5C3AA]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Tanggal Acara
                      </label>

                      <input
                        type="date"
                        required
                        value={eventDate}
                        onChange={(e) => setEventDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl text-sm bg-[#FAF6F0] border border-[#D5C3AA]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Lokasi Acara
                      </label>

                      <input
                        type="text"
                        required
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="Alamat pengiriman / acara"
                        className="w-full px-3 py-2 rounded-xl text-sm bg-[#FAF6F0] border border-[#D5C3AA]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Catatan
                      </label>

                      <input
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Opsional"
                        className="w-full px-3 py-2 rounded-xl text-sm bg-[#FAF6F0] border border-[#D5C3AA]"
                      />
                    </div>

                    <div className="p-3 rounded-xl bg-[#FAF6F0] flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#5C3A21]">
                        Total Tagihan:
                      </span>

                      <strong className="text-sm font-bold text-[#3E2212]">
                        {rupiah(
                          (Number(qty) || 0) * Number(selectedMenu.price)
                        )}
                      </strong>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-2.5 rounded-xl text-sm font-semibold bg-[#3E2212] text-[#FAF6F0] hover:bg-[#57311B] disabled:opacity-60"
                    >
                      {submitting ? 'Mengirim...' : 'Kirim Pesanan'}
                    </button>
                  </form>
                </div>
              </div>
            )}
          </>
        )}

        {isAdmin && page === 'admin' && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white rounded-2xl border border-[#E5D8C5] p-4">
                <p className="text-[11px] text-[#7A5C43]">Total Pesanan</p>
                <p className="text-xl font-bold text-[#3E2212]">
                  {stats.totalPesanan}
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-[#E5D8C5] p-4">
                <p className="text-[11px] text-[#7A5C43]">Menunggu</p>
                <p className="text-xl font-bold text-[#8B5A2B]">
                  {stats.menunggu}
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-[#E5D8C5] p-4">
                <p className="text-[11px] text-[#7A5C43]">Pendapatan Masuk</p>
                <p className="text-lg font-bold text-[#3E2212]">
                  {rupiah(stats.pendapatan)}
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-[#E5D8C5] p-4">
                <p className="text-[11px] text-[#7A5C43]">Sisa Tagihan</p>
                <p className="text-lg font-bold text-[#8B5A2B]">
                  {rupiah(stats.sisaTagihan)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {[
                { id: 'pesanan', label: 'Pesanan & Pembayaran' },
                { id: 'menu', label: 'Kelola Menu' },
                { id: 'laporan', label: 'Laporan' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAdminTab(t.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold border ${
                    adminTab === t.id
                      ? 'bg-[#3E2212] text-[#FAF6F0] border-[#3E2212]'
                      : 'bg-white text-[#5C3A21] border-[#E5D8C5]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {adminTab === 'pesanan' && (
              <div className="space-y-4">
                {orders.map((o) => {
                  const sisa = Math.round(getSisaBayar(o));
                  const pInput = payInputs[o.id] || {
                    type: 'DP',
                    amount: '',
                  };

                  return (
                    <div
                      key={o.id}
                      className="bg-white rounded-2xl border border-[#E5D8C5] p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <span className="text-xs font-bold text-[#8B5A2B]">
                            {o.code}
                          </span>

                          <h3 className="text-sm font-bold text-[#3E2212]">
                            {o.customerName} ({o.customerPhone})
                          </h3>

                          <p className="text-xs text-[#6E523B]">
                            {o.menuName} ({o.quantity}x) • Acara: {o.eventDate} •{' '}
                            {o.location}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          {o.status === 'Menunggu Konfirmasi' && (
                            <>
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() =>
                                  handleStatusChange(o.id, 'Dikonfirmasi')
                                }
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-700 text-white inline-flex items-center gap-1 disabled:opacity-60"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Konfirmasi</span>
                              </button>

                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() =>
                                  handleStatusChange(o.id, 'Ditolak')
                                }
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-700 text-white inline-flex items-center gap-1 disabled:opacity-60"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Tolak</span>
                              </button>
                            </>
                          )}

                          <select
                            value={o.status}
                            disabled={submitting}
                            onChange={(e) =>
                              handleStatusChange(o.id, e.target.value)
                            }
                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#FAF6F0] border border-[#D5C3AA]"
                          >
                            {STATUS_LIST.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <div className="bg-[#FAF6F0] p-2.5 rounded-xl">
                          <span className="text-[#7A5C43] block">Total</span>
                          <strong>{rupiah(o.totalAmount)}</strong>
                        </div>

                        <div className="bg-[#FAF6F0] p-2.5 rounded-xl">
                          <span className="text-[#7A5C43] block">Terbayar</span>
                          <strong className="text-emerald-800">
                            {rupiah(o.paidAmount)}
                          </strong>
                        </div>

                        <div className="bg-[#EFE6D8] p-2.5 rounded-xl">
                          <span className="text-[#5C3A21] block">Sisa Bayar</span>
                          <strong>{rupiah(sisa)}</strong>
                        </div>
                      </div>

                      {sisa > 0 && o.status !== 'Ditolak' && (
                        <div className="space-y-2.5 pt-2 border-t border-[#F2EAE0]">
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={pInput.type}
                              onChange={(e) =>
                                handlePaymentTypeChange(o.id, e.target.value)
                              }
                              className="px-2.5 py-2 rounded-xl text-xs bg-[#FAF6F0] border border-[#D5C3AA]"
                            >
                              <option value="DP">DP</option>
                              <option value="Cicilan">Cicilan</option>
                              <option value="Pelunasan">Pelunasan</option>
                            </select>

                            <input
                              type="text"
                              inputMode="numeric"
                              value={
                                pInput.amount
                                  ? Number(pInput.amount).toLocaleString('id-ID')
                                  : ''
                              }
                              onChange={(e) =>
                                handlePaymentAmountChange(o.id, e.target.value)
                              }
                              placeholder={`Nominal (maks ${sisa.toLocaleString('id-ID')})`}
                              className="px-3 py-2 rounded-xl text-xs bg-[#FAF6F0] border border-[#D5C3AA] flex-1 min-w-[150px]"
                            />

                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => handleRecordPayment(o)}
                              className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#3E2212] text-[#FAF6F0] hover:bg-[#57311B] disabled:opacity-60"
                            >
                              Catat Bayar
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6E523B]">
                            <span>
                              Nominal dicatat:{' '}
                              <strong className="text-[#3E2212]">
                                {rupiah(parseRupiahInput(pInput.amount))}
                              </strong>
                            </span>

                            <span>
                              Sisa setelah bayar:{' '}
                              <strong className="text-[#8B5A2B]">
                                {rupiah(
                                  Math.max(
                                    0,
                                    sisa - parseRupiahInput(pInput.amount)
                                  )
                                )}
                              </strong>
                            </span>
                          </div>

                          {Array.isArray(o.payments) &&
                            o.payments.length > 0 && (
                              <div className="bg-[#FAF6F0] rounded-xl p-2.5 space-y-1">
                                <span className="block text-[11px] font-semibold text-[#5C3A21]">
                                  Riwayat Pembayaran:
                                </span>

                                {o.payments.map((p) => (
                                  <div
                                    key={p.id}
                                    className="flex items-center justify-between text-[11px] text-[#6E523B]"
                                  >
                                    <span>
                                      {p.type} • {p.date}
                                    </span>

                                    <strong className="text-[#3E2212]">
                                      {rupiah(p.amount)}
                                    </strong>
                                  </div>
                                ))}
                              </div>
                            )}
                        </div>
                      )}

                      {renderOrderChatBox(o)}
                    </div>
                  );
                })}

                {orders.length === 0 && (
                  <div className="bg-white rounded-2xl border border-[#E5D8C5] p-8 text-center text-xs text-[#6E523B]">
                    Belum ada pesanan masuk.
                  </div>
                )}
              </div>
            )}

            {adminTab === 'menu' && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                <form
                  onSubmit={handleSaveMenu}
                  className="md:col-span-5 bg-white rounded-2xl border border-[#E5D8C5] p-5 space-y-3"
                >
                  <h3 className="text-sm font-bold text-[#3E2212]">
                    {editingMenuId ? 'Edit Menu' : 'Tambah Menu'}
                  </h3>

                  <input
                    type="text"
                    required
                    value={menuForm.name}
                    onChange={(e) =>
                      setMenuForm({ ...menuForm, name: e.target.value })
                    }
                    placeholder="Nama menu / paket"
                    className="w-full px-3 py-2 rounded-xl text-xs bg-[#FAF6F0] border border-[#D5C3AA]"
                  />

                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={menuForm.category}
                      onChange={(e) =>
                        setMenuForm({
                          ...menuForm,
                          category: e.target.value,
                        })
                      }
                      className="px-3 py-2 rounded-xl text-xs bg-[#FAF6F0] border border-[#D5C3AA]"
                    >
                      <option value="Nasi Kotak">Nasi Kotak</option>
                      <option value="Prasmanan">Prasmanan</option>
                      <option value="Paket Acara">Paket Acara</option>
                    </select>

                    <input
                      type="text"
                      value={menuForm.unit}
                      onChange={(e) =>
                        setMenuForm({
                          ...menuForm,
                          unit: e.target.value,
                        })
                      }
                      placeholder="Satuan (kotak/porsi)"
                      className="px-3 py-2 rounded-xl text-xs bg-[#FAF6F0] border border-[#D5C3AA]"
                    />
                  </div>

                  <input
                    type="number"
                    min="1"
                    required
                    value={menuForm.price}
                    onChange={(e) =>
                      setMenuForm({
                        ...menuForm,
                        price: e.target.value,
                      })
                    }
                    placeholder="Harga (Rp)"
                    className="w-full px-3 py-2 rounded-xl text-xs bg-[#FAF6F0] border border-[#D5C3AA]"
                  />

                  <textarea
                    rows="2"
                    value={menuForm.description}
                    onChange={(e) =>
                      setMenuForm({
                        ...menuForm,
                        description: e.target.value,
                      })
                    }
                    placeholder="Deskripsi singkat"
                    className="w-full px-3 py-2 rounded-xl text-xs bg-[#FAF6F0] border border-[#D5C3AA]"
                  />

                  <label className="flex items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={menuForm.available}
                      onChange={(e) =>
                        setMenuForm({
                          ...menuForm,
                          available: e.target.checked,
                        })
                      }
                    />

                    <span>Tersedia</span>
                  </label>

                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex-1 py-2 rounded-xl text-xs font-semibold bg-[#3E2212] text-[#FAF6F0] inline-flex items-center justify-center gap-1 disabled:opacity-60"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{editingMenuId ? 'Simpan' : 'Tambah'}</span>
                    </button>

                    {editingMenuId && (
                      <button
                        type="button"
                        onClick={resetMenuForm}
                        className="px-3 py-2 rounded-xl text-xs font-semibold bg-[#EFE6D8] text-[#3E2212]"
                      >
                        Batal
                      </button>
                    )}
                  </div>
                </form>

                <div className="md:col-span-7 space-y-3">
                  {menus.map((m) => (
                    <div
                      key={m.id}
                      className="bg-white rounded-2xl border border-[#E5D8C5] p-4 flex items-center justify-between gap-3"
                    >
                      <div>
                        <span className="text-[11px] font-semibold text-[#8B5A2B]">
                          {m.category}
                        </span>

                        <h4 className="text-sm font-bold text-[#3E2212]">
                          {m.name}
                        </h4>

                        <p className="text-xs font-semibold text-[#5C3A21]">
                          {rupiah(m.price)} / {m.unit}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEditMenu(m)}
                          className="p-2 rounded-lg bg-[#FAF6F0] border border-[#D5C3AA] text-[#3E2212]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleDeleteMenu(m.id)}
                          className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 disabled:opacity-60"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {adminTab === 'laporan' && (
              <div className="bg-white rounded-2xl border border-[#E5D8C5] p-5 space-y-4">
                <h3 className="text-base font-bold text-[#3E2212]">
                  Laporan Pesanan & Pendapatan
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-[#FAF6F0]">
                    <span className="text-[#7A5C43] block">Total Pesanan</span>
                    <strong className="text-base text-[#3E2212]">
                      {stats.totalPesanan}
                    </strong>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#FAF6F0]">
                    <span className="text-[#7A5C43] block">
                      Pesanan Selesai
                    </span>
                    <strong className="text-base text-[#3E2212]">
                      {stats.selesai}
                    </strong>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#EFE6D8]">
                    <span className="text-[#5C3A21] block">
                      Pendapatan Tercatat
                    </span>
                    <strong className="text-base text-[#3E2212]">
                      {rupiah(stats.pendapatan)}
                    </strong>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
