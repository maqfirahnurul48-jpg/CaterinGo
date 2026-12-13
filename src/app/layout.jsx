import './globals.css';

export const metadata = {
  title: 'CaterinGo — Sistem Pemesanan & Manajemen Katering',
  description: 'Aplikasi pemesanan menu katering, pencatatan pembayaran, dan manajemen pesanan.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <body className="bg-[#FAF6F0] text-[#2C1810] antialiased">{children}</body>
    </html>
  );
}
