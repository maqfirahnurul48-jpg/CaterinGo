
import { supabase } from './supabaseClient';
import { getSisaBayar } from './formatters';

const ORDER_ATTACHMENT_BUCKET = 'order-attachments';
const MAX_ATTACHMENT_SIZE = 5 * 1024 * 1024;

export function isSupabaseConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export async function fetchUserProfile(userId, fallbackEmail = '', fallbackName = '') {
  if (!userId) return null;

  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, phone, address, role, created_at')
    .eq('id', userId)
    .single();

  if (error || !data) {
    return {
      id: userId,
      name: fallbackName || fallbackEmail.split('@')[0] || 'Pengguna',
      email: fallbackEmail,
      phone: '-',
      address: '',
      role: 'customer',
    };
  }

  return {
    id: data.id,
    name: data.full_name,
    email: fallbackEmail,
    phone: data.phone || '-',
    address: data.address || '',
    role: data.role === 'admin' ? 'admin' : 'customer',
  };
}

export async function signInWithEmailPassword(email, password) {
  if (!isSupabaseConfigured()) {
    throw new Error(
      'Konfigurasi Supabase belum diisi (NEXT_PUBLIC_SUPABASE_URL & NEXT_PUBLIC_SUPABASE_ANON_KEY).'
    );
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error) {
    throw new Error(error.message || 'Email atau password tidak sesuai.');
  }

  return fetchUserProfile(
    data.user.id,
    data.user.email,
    data.user.user_metadata?.full_name
  );
}

export async function signUpCustomer({ name, phone, email, password }) {
  if (!isSupabaseConfigured()) {
    throw new Error(
      'Konfigurasi Supabase belum diisi (NEXT_PUBLIC_SUPABASE_URL & NEXT_PUBLIC_SUPABASE_ANON_KEY).'
    );
  }

  const cleanEmail = email.trim().toLowerCase();

  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      data: {
        full_name: name.trim(),
        phone: phone.trim(),
        role: 'customer',
      },
    },
  });

  if (error) {
    throw new Error(error.message || 'Gagal mendaftarkan akun pelanggan.');
  }

  if (!data.user) {
    throw new Error('Pendaftaran diproses. Silakan cek email atau coba masuk.');
  }

  await supabase.from('profiles').upsert(
    {
      id: data.user.id,
      full_name: name.trim(),
      phone: phone.trim(),
      address: '',
      role: 'customer',
    },
    { onConflict: 'id' }
  );

  const profile = await fetchUserProfile(
    data.user.id,
    cleanEmail,
    name.trim()
  );

  return {
    profile,
    hasSession: Boolean(data.session),
  };
}

export async function signOutUser() {
  if (!isSupabaseConfigured()) return;
  await supabase.auth.signOut();
}

export async function fetchMenusFromDb() {
  const { data, error } = await supabase
    .from('menus')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message || 'Gagal memuat katalog menu.');
  }

  return (data || []).map((row) => ({
    id: row.id,
    name: row.name,
    category: row.category,
    price: Math.round(Number(row.price) || 0),
    unit: row.unit_label || 'porsi',
    description: row.description || '',
    available: Boolean(row.is_available),
  }));
}

export async function createMenuInDb(menuData) {
  const payload = {
    name: menuData.name.trim(),
    category: menuData.category,
    price: Math.round(Number(menuData.price) || 0),
    unit_label: (menuData.unit || 'porsi').trim(),
    description: (menuData.description || '').trim(),
    is_available: Boolean(menuData.available),
  };

  const { data, error } = await supabase
    .from('menus')
    .insert(payload)
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message || 'Gagal menambahkan menu.');
  }

  return {
    id: data.id,
    name: data.name,
    category: data.category,
    price: Math.round(Number(data.price) || 0),
    unit: data.unit_label || 'porsi',
    description: data.description || '',
    available: Boolean(data.is_available),
  };
}

export async function updateMenuInDb(menuId, menuData) {
  const payload = {
    name: menuData.name.trim(),
    category: menuData.category,
    price: Math.round(Number(menuData.price) || 0),
    unit_label: (menuData.unit || 'porsi').trim(),
    description: (menuData.description || '').trim(),
    is_available: Boolean(menuData.available),
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('menus')
    .update(payload)
    .eq('id', menuId)
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message || 'Gagal memperbarui menu.');
  }

  return {
    id: data.id,
    name: data.name,
    category: data.category,
    price: Math.round(Number(data.price) || 0),
    unit: data.unit_label || 'porsi',
    description: data.description || '',
    available: Boolean(data.is_available),
  };
}

export async function deleteMenuInDb(menuId) {
  const { error } = await supabase
    .from('menus')
    .delete()
    .eq('id', menuId);

  if (error) {
    throw new Error(error.message || 'Gagal menghapus menu.');
  }
}

export async function fetchOrdersFromDb(currentUser) {
  if (!currentUser) return [];

  let ordersQuery = supabase
    .from('orders')
    .select(
      `
      *,
      customer:profiles!orders_customer_id_fkey(id, full_name, phone),
      order_items(
        id,
        menu_id,
        quantity,
        unit_price,
        subtotal,
        menu:menus(name, unit_label)
      ),
      payments(
        id,
        order_id,
        payment_type,
        amount,
        payment_date,
        note,
        created_at
      ),
      order_messages(
        id,
        order_id,
        sender_id,
        sender_role,
        message,
        image_path,
        created_at,
        sender:profiles!order_messages_sender_id_fkey(full_name)
      )
    `
    )
    .order('created_at', { ascending: false });

  if (currentUser.role !== 'admin') {
    ordersQuery = ordersQuery.eq('customer_id', currentUser.id);
  }

  const { data, error } = await ordersQuery;

  if (error) {
    throw new Error(error.message || 'Gagal memuat data pesanan.');
  }

  return Promise.all(
    (data || []).map(async (row) => {
      const firstItem =
        Array.isArray(row.order_items) && row.order_items.length > 0
          ? row.order_items[0]
          : null;

      const totalAmount = Math.round(Number(row.total_amount) || 0);
      const paidAmount = Math.round(Number(row.paid_amount) || 0);

      const sortedPayments = [...(row.payments || [])].sort((a, b) =>
        String(a.created_at || '').localeCompare(String(b.created_at || ''))
      );

      const sortedMessages = [...(row.order_messages || [])].sort((a, b) =>
        String(a.created_at || '').localeCompare(String(b.created_at || ''))
      );

      const messages = await Promise.all(
        sortedMessages.map(async (msg) => {
          let imageUrl = null;

          if (msg.image_path) {
            const { data: signedData, error: signedError } =
              await supabase.storage
                .from(ORDER_ATTACHMENT_BUCKET)
                .createSignedUrl(msg.image_path, 3600);

            if (!signedError) {
              imageUrl = signedData?.signedUrl || null;
            }
          }

          return {
            id: msg.id,
            senderId: msg.sender_id,
            senderRole: msg.sender_role,
            senderName:
              msg.sender?.full_name ||
              (msg.sender_role === 'admin'
                ? 'Admin CaterinGo'
                : 'Pelanggan'),
            text: msg.message,
            imagePath: msg.image_path || null,
            imageUrl,
            createdAt: msg.created_at,
          };
        })
      );

      return {
        id: row.id,
        code: row.order_code,
        customerId: row.customer_id,
        customerName: row.customer?.full_name || currentUser.name || 'Pelanggan',
        customerPhone: row.customer?.phone || currentUser.phone || '-',
        menuName: firstItem?.menu?.name || 'Paket Katering',
        quantity: firstItem
          ? Math.round(Number(firstItem.quantity) || 1)
          : 1,
        unitPrice: firstItem
          ? Math.round(Number(firstItem.unit_price) || 0)
          : totalAmount,
        totalAmount,
        paidAmount,
        remainingAmount: Math.max(0, totalAmount - paidAmount),
        eventDate: row.event_date,
        location: row.event_location,
        notes: row.notes || '',
        status: row.status,
        payments: sortedPayments.map((p) => ({
          id: p.id,
          type: p.payment_type,
          amount: Math.round(Number(p.amount) || 0),
          date: p.payment_date,
        })),
        messages,
      };
    })
  );
}

export async function createOrderInDb({
  customer,
  menu,
  quantity,
  eventDate,
  location,
  notes,
}) {
  const numQty = Math.max(1, Math.round(Number(quantity) || 1));
  const unitPrice = Math.round(Number(menu.price) || 0);
  const totalAmount = numQty * unitPrice;
  const randomSuffix = Math.floor(100 + Math.random() * 900);
  const orderCode = `ORD-${Date.now().toString().slice(-5)}-${randomSuffix}`;

  const { data: createdOrder, error: orderError } = await supabase
    .from('orders')
    .insert({
      order_code: orderCode,
      customer_id: customer.id,
      event_date: eventDate,
      event_location: location.trim(),
      notes: (notes || '').trim(),
      status: 'Menunggu Konfirmasi',
      total_amount: totalAmount,
      paid_amount: 0,
      remaining_amount: totalAmount,
    })
    .select('*')
    .single();

  if (orderError || !createdOrder) {
    throw new Error(orderError?.message || 'Gagal menyimpan pesanan.');
  }

  const { error: itemError } = await supabase.from('order_items').insert({
    order_id: createdOrder.id,
    menu_id: menu.id,
    quantity: numQty,
    unit_price: unitPrice,
    subtotal: totalAmount,
  });

  if (itemError) {
    throw new Error(
      itemError.message || 'Gagal menyimpan rincian menu pesanan.'
    );
  }

  return {
    id: createdOrder.id,
    code: createdOrder.order_code,
    customerId: customer.id,
    customerName: customer.name,
    customerPhone: customer.phone,
    menuName: menu.name,
    quantity: numQty,
    unitPrice,
    totalAmount,
    paidAmount: 0,
    remainingAmount: totalAmount,
    eventDate: createdOrder.event_date,
    location: createdOrder.event_location,
    notes: createdOrder.notes || '',
    status: createdOrder.status,
    payments: [],
    messages: [],
  };
}

export async function updateOrderStatusInDb(orderId, nextStatus) {
  const { error } = await supabase
    .from('orders')
    .update({
      status: nextStatus,
      updated_at: new Date().toISOString(),
    })
    .eq('id', orderId);

  if (error) {
    throw new Error(error.message || 'Gagal memperbarui status pesanan.');
  }
}

export async function recordPaymentInDb({
  order,
  adminId,
  paymentType,
  amount,
}) {
  const cleanAmount = Math.round(Number(amount) || 0);
  const currentSisa = Math.round(getSisaBayar(order));
  const currentPaid = Math.round(Number(order.paidAmount) || 0);
  const totalAmount = Math.round(Number(order.totalAmount) || 0);
  const paymentDate = new Date().toISOString().split('T')[0];

  if (cleanAmount <= 0 || cleanAmount > currentSisa) {
    throw new Error(
      'Nominal pembayaran tidak valid atau melebihi sisa tagihan.'
    );
  }

  const { data: createdPayment, error: payError } = await supabase
    .from('payments')
    .insert({
      order_id: order.id,
      recorded_by: adminId,
      payment_type: paymentType,
      amount: cleanAmount,
      payment_date: paymentDate,
    })
    .select('*')
    .single();

  if (payError || !createdPayment) {
    throw new Error(payError?.message || 'Gagal mencatat pembayaran.');
  }

  const nextPaid = currentPaid + cleanAmount;
  const nextRemaining = Math.max(0, totalAmount - nextPaid);

  const { error: orderUpdateError } = await supabase
    .from('orders')
    .update({
      paid_amount: nextPaid,
      remaining_amount: nextRemaining,
      updated_at: new Date().toISOString(),
    })
    .eq('id', order.id);

  if (orderUpdateError) {
    throw new Error(
      orderUpdateError.message || 'Gagal memperbarui total bayar pesanan.'
    );
  }

  return {
    payment: {
      id: createdPayment.id,
      type: createdPayment.payment_type,
      amount: Math.round(Number(createdPayment.amount) || 0),
      date: createdPayment.payment_date,
    },
    paidAmount: nextPaid,
    remainingAmount: nextRemaining,
  };
}

export async function sendOrderMessageInDb({
  orderId,
  sender,
  messageText,
}) {
  const cleanText = String(messageText || '').trim();

  if (!cleanText) {
    throw new Error('Tulis pesan terlebih dahulu.');
  }

  const { data, error } = await supabase
    .from('order_messages')
    .insert({
      order_id: orderId,
      sender_id: sender.id,
      sender_role: sender.role === 'admin' ? 'admin' : 'customer',
      message: cleanText,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Gagal mengirim pesan.');
  }

  return {
    id: data.id,
    senderId: data.sender_id,
    senderRole: data.sender_role,
    senderName:
      sender.name ||
      (sender.role === 'admin' ? 'Admin CaterinGo' : 'Pelanggan'),
    text: data.message,
    imagePath: null,
    imageUrl: null,
    createdAt: data.created_at,
  };
}

export async function uploadOrderAttachmentInDb({
  orderId,
  sender,
  file,
  messageText = 'Bukti transfer',
}) {
  if (!orderId || !sender?.id || !file) {
    throw new Error('Data pesanan atau foto belum lengkap.');
  }

  const allowedTypes = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  };

  const extension = allowedTypes[file.type];

  if (!extension) {
    throw new Error('Format foto harus JPG, PNG, atau WEBP.');
  }

  if (file.size > MAX_ATTACHMENT_SIZE) {
    throw new Error('Ukuran foto maksimal 5 MB.');
  }

  if (file.size <= 0) {
    throw new Error('File foto kosong atau tidak valid.');
  }

  const fileName = `${sender.id}-${Date.now()}.${extension}`;
  const filePath = `${orderId}/${fileName}`;

  const { error: uploadError } = await supabase.storage
    .from(ORDER_ATTACHMENT_BUCKET)
    .upload(filePath, file, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) {
    throw new Error(uploadError.message || 'Gagal mengunggah foto.');
  }

  const cleanText = String(messageText || '').trim() || 'Bukti transfer';

  const { data, error } = await supabase
    .from('order_messages')
    .insert({
      order_id: orderId,
      sender_id: sender.id,
      sender_role: sender.role === 'admin' ? 'admin' : 'customer',
      message: cleanText,
      image_path: filePath,
    })
    .select('*')
    .single();

  if (error || !data) {
    await supabase.storage
      .from(ORDER_ATTACHMENT_BUCKET)
      .remove([filePath]);

    throw new Error(error?.message || 'Gagal menyimpan pesan foto.');
  }

  const { data: signedData, error: signedError } = await supabase.storage
    .from(ORDER_ATTACHMENT_BUCKET)
    .createSignedUrl(filePath, 3600);

  if (signedError) {
    throw new Error(
      signedError.message || 'Foto tersimpan, tetapi gagal menampilkan foto.'
    );
  }

  return {
    id: data.id,
    senderId: data.sender_id,
    senderRole: data.sender_role,
    senderName:
      sender.name ||
      (sender.role === 'admin' ? 'Admin CaterinGo' : 'Pelanggan'),
    text: data.message,
    imagePath: filePath,
    imageUrl: signedData.signedUrl,
    createdAt: data.created_at,
  };
}
