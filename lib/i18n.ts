export type AppLanguage = "en" | "id";

export const SUPPORTED_LANGUAGES: readonly {
  code: AppLanguage;
  name: string;
  nativeName: string;
  flag: string;
}[] = [
  {
    code: "en",
    name: "English",
    nativeName: "English",
    flag: "🇺🇸",
  },
  {
    code: "id",
    name: "Indonesian",
    nativeName: "Bahasa Indonesia",
    flag: "🇮🇩",
  },
] as const;

export const DEFAULT_LANGUAGE: AppLanguage = "en";
export const LANGUAGE_STORAGE_KEY = "dclne_language";
export const LANGUAGE_COOKIE_NAME = "dclne_language";

export function isValidLanguage(value: unknown): value is AppLanguage {
  return value === "en" || value === "id";
}

export function trByLang(lang: AppLanguage, enText: string, idText: string): string {
  return lang === "id" ? idText : enText;
}

export const LOADING_TEXT_ID: Record<string, string> = {
  "Preparing workspace": "Menyiapkan ruang kerja",
  "Syncing ledger state": "Menyinkronkan status buku besar",
  "Syncing page state": "Menyinkronkan status halaman",
  "Updating Ledger...": "Memperbarui Buku Besar...",
  "Fetching your financial data": "Mengambil data keuangan Anda",
  "Loading Account...": "Memuat Akun...",
  "Fetching your profile & settings": "Mengambil profil & pengaturan Anda",
  "Loading My Account...": "Memuat Akun Saya...",
  "Fetching profile, security & devices": "Mengambil profil, keamanan & perangkat",
  "Loading Help...": "Memuat Bantuan...",
  "Preparing support options": "Menyiapkan opsi dukungan",
  "Loading Support...": "Memuat Dukungan...",
  "Loading Tickets...": "Memuat Tiket...",
  "Loading Wallets...": "Memuat Dompet...",
  "Fetching your wallets": "Mengambil dompet Anda",
  "Fetching your financial accounts": "Mengambil akun keuangan Anda",
  "Loading Wallet...": "Memuat Dompet...",
  "Fetching wallet details": "Mengambil detail dompet",
  "Loading Permissions...": "Memuat Izin...",
  "Fetching member access rights": "Mengambil hak akses anggota",
  "Loading Transactions...": "Memuat Transaksi...",
  "Fetching your transactions": "Mengambil transaksi Anda",
  "Fetching financial records & categories": "Mengambil catatan keuangan & kategori",
  "Loading Transaction...": "Memuat Transaksi...",
  "Fetching transaction details": "Mengambil detail transaksi",
  "Loading Budgets...": "Memuat Anggaran...",
  "Fetching your budgets": "Mengambil anggaran Anda",
  "Calculating spending & allowances": "Menghitung pengeluaran & batas anggaran",
  "Loading Budget...": "Memuat Anggaran...",
  "Fetching budget details": "Mengambil detail anggaran",
  "Loading Events...": "Memuat Acara...",
  "Fetching your events": "Mengambil acara Anda",
  "Fetching your events & travel records": "Mengambil catatan acara & perjalanan Anda",
  "Loading Event...": "Memuat Acara...",
  "Fetching event details": "Mengambil detail acara",
  "Loading Report...": "Memuat Laporan...",
  "Crunching your spending analytics": "Menganalisis data pengeluaran Anda",
  "Loading Export...": "Memuat Ekspor...",
  "Preparing Excel exporter": "Menyiapkan pengekspor Excel",
  "Loading Transfer...": "Memuat Transfer...",
  "Preparing wallet transfer": "Menyiapkan transfer dompet",
  "Loading Adjust Balance...": "Memuat Penyesuaian Saldo...",
  "Preparing balance adjustment": "Menyiapkan penyesuaian saldo",
  "Loading Savings Plan...": "Memuat Rencana Tabungan...",
  "Fetching your savings goals": "Mengambil target tabungan Anda",
  "Preparing plan configuration": "Menyiapkan konfigurasi rencana",
  "Loading Allocations...": "Memuat Alokasi...",
  "Fetching savings allocations": "Mengambil alokasi tabungan",
  "Loading Sign In...": "Memuat Halaman Masuk...",
  "Preparing authentication": "Menyiapkan autentikasi",
  "Preparing sign in & theme": "Menyiapkan halaman masuk & tema",
};

export function translateLoadingText(text: string | undefined, lang: AppLanguage): string | undefined {
  if (!text || lang !== "id") return text;
  return LOADING_TEXT_ID[text] ?? text;
}

export const WALLET_TYPE_ID: Record<string, { label: string; description: string }> = {
  CASH: {
    label: "Tunai",
    description: "Uang tunai fisik, uang kertas & koin",
  },
  BANK: {
    label: "Rekening Bank",
    description: "Rekening giro, tabungan & kartu debit",
  },
  E_WALLET: {
    label: "Dompet Digital",
    description: "Dompet digital & aplikasi pembayaran seluler",
  },
  INVESTMENT: {
    label: "Investasi",
    description: "Saham, kripto, reksa dana & obligasi",
  },
  OTHER: {
    label: "Lainnya",
    description: "Kartu hadiah, voucher & aset lainnya",
  },
};

export const CATEGORY_NAME_ID: Record<string, string> = {
  // Expense parent categories
  "Food & Beverage": "Makanan & Minuman",
  "General Food": "Makanan Umum",
  "Drinks & Beverages": "Minuman",
  "Snacks": "Camilan",
  "Groceries & Market": "Belanja & Pasar",
  "Transportation": "Transportasi",
  "Fuel & Gas": "Bensin & Bahan Bakar",
  "Public Transit": "Transportasi Umum",
  "Parking & Tolls": "Parkir & Tol",
  "Maintenance & Repairs": "Perawatan & Perbaikan",
  "Shopping": "Belanja",
  "Clothing & Footwear": "Pakaian & Sepatu",
  "Electronics & Gadgets": "Elektronik & Gawai",
  "Home & Furniture": "Rumah & Furnitur",
  "Personal Care & Beauty": "Perawatan Diri & Kecantikan",
  "Personal Items": "Barang Pribadi",
  "Bills & Utilities": "Tagihan & Utilitas",
  "Electricity Bill": "Tagihan Listrik",
  "Gas Bill": "Tagihan Gas",
  "Other Utility Bills": "Tagihan Utilitas Lainnya",
  "Rentals": "Sewa",
  "Water Bill": "Tagihan Air",
  "Laundry Bill": "Tagihan Laundry",
  "Internet & Phone": "Internet & Telepon",
  "Subscriptions & TV": "Langganan & TV",
  "Housing & Rent": "Hunian & Sewa",
  "Rent & Mortgage": "Sewa & KPR",
  "House Repairs": "Perbaikan Rumah",
  // Entertainment & Leisure
  "Entertainment": "Hiburan",
  "Entertainment & Leisure": "Hiburan & Rekreasi",
  "Movies & Streaming": "Film & Streaming",
  "Movies & Gaming": "Film & Game",
  "Games & Hobbies": "Game & Hobi",
  "Music & Events": "Musik & Acara",
  "Travel & Vacations": "Perjalanan & Liburan",
  "Hobbies & Sports": "Hobi & Olahraga",
  // Health & Medical
  "Health & Fitness": "Kesehatan & Kebugaran",
  "Health & Medical": "Kesehatan & Medis",
  "Medical & Doctor": "Medis & Dokter",
  "Pharmacy & Medicine": "Apotek & Obat",
  "Doctor & Clinic": "Dokter & Klinik",
  "Gym & Sports": "Gym & Olahraga",
  "Fitness & Gym": "Kebugaran & Gym",
  // Travel & Education
  "Travel & Vacation": "Perjalanan & Liburan",
  "Flights & Hotels": "Penerbangan & Hotel",
  "Sightseeing & Tours": "Wisata & Tur",
  "Education": "Pendidikan",
  "Tuition & Courses": "Biaya Kuliah & Kursus",
  "Books & Supplies": "Buku & Perlengkapan",
  "Courses & Books": "Kursus & Buku",
  "Tuition Fees": "Biaya Pendidikan",
  // Family, Gifts, Other
  "Family & Pets": "Keluarga & Hewan Peliharaan",
  "Kids & Baby": "Anak & Bayi",
  "Pets & Vet": "Hewan Peliharaan & Dokter Hewan",
  "Gifts & Donations": "Hadiah & Donasi",
  "Donation & Gift": "Donasi & Hadiah",
  "Gifts": "Hadiah",
  "Charity & Zakat": "Amal & Zakat",
  "Other Expense": "Pengeluaran Lainnya",
  "Miscellaneous": "Lain-lain",
  "Bank Fees & Tax": "Biaya Bank & Pajak",
  "Investment": "Investasi",
  "Adjust Balance": "Penyesuaian Saldo",
  "Lost": "Hilang",
  "All Categories": "Semua Kategori",
  // Income
  "Salary & Wages": "Gaji & Upah",
  "Monthly Salary": "Gaji Bulanan",
  "Bonus & Overtime": "Bonus & Lembur",
  "Bonus & Commission": "Bonus & Komisi",
  "Business & Freelance": "Bisnis & Lepas",
  "Freelance & Business": "Freelance & Bisnis",
  "Freelance Income": "Pendapatan Freelance",
  "Client Projects": "Proyek Klien",
  "Business Sales": "Penjualan Bisnis",
  "Business Profits": "Keuntungan Bisnis",
  "Investment Returns": "Hasil Investasi",
  "Dividends & Interest": "Dividen & Bunga",
  "Capital Gains": "Keuntungan Modal",
  "Other Income": "Pemasukan Lainnya",
  "Gifts Received": "Hadiah Diterima",
  "Gifts & Transfers": "Hadiah & Transfer",
  "Selling Used Items": "Penjualan Barang Bekas",
  "Refunds & Cashback": "Pengembalian Dana & Cashback",
  "Cashback & Refunds": "Cashback & Pengembalian Dana",
  "Balance Adjustment": "Penyesuaian Saldo",
  "Wallet Transfer": "Transfer Dompet",
  // Debt / Receivable
  "Debt": "Utang",
  "Loan": "Pinjaman",
  "Credit Card": "Kartu Kredit",
  "Tuition Debt": "Utang Pendidikan",
  "Friend/Family Debt": "Utang Teman/Keluarga",
  "Others": "Lainnya",
  "Personal Loan": "Pinjaman Pribadi",
  "Friend/Family Loan": "Pinjaman Teman/Keluarga",
  "Bank Loan": "Pinjaman Bank",
  "Debt Repayment": "Pembayaran Utang",
  "Receivable": "Piutang",
  "Lent": "Dipinjamkan",
  "Lent Money": "Uang Dipinjamkan",
  "Claimable": "Dapat Diklaim",
  "Debt Collection": "Penagihan Piutang",
};

export function translateCategoryName(name: string, lang: AppLanguage): string {
  if (lang !== "id" || !name) return name;
  if (CATEGORY_NAME_ID[name]) return CATEGORY_NAME_ID[name];
  // Handle "Parent: Child" compound format from getCategoryDisplayName()
  if (name.includes(": ")) {
    return name
      .split(": ")
      .map((part) => CATEGORY_NAME_ID[part] ?? part)
      .join(": ");
  }
  // Handle comma-separated multi-category labels
  if (name.includes(", ")) {
    return name
      .split(", ")
      .map((part) => translateCategoryName(part, lang))
      .join(", ");
  }
  return name;
}

export const THEME_COLOR_ID: Record<
  string,
  { name: string; badge?: string; description: string }
> = {
  green: {
    name: "Hijau Zamrud",
    badge: "Terbaik",
    description: "Identitas warna Money Documents",
  },
  blue: {
    name: "Biru Laut",
    badge: "Klasik",
    description: "Identitas warna Declane's Documents",
  },
  purple: {
    name: "Ungu Neon",
    badge: "Cerah",
    description: "Ungu cyberpunk & nila elektrik yang elegan",
  },
  cyan: {
    name: "Sian Siber",
    badge: "Modern",
    description: "Sian berenergi tinggi & biru langit",
  },
  amber: {
    name: "Kuning Senja",
    badge: "Hangat",
    description: "Kuning keemasan hangat & senja yang cerah",
  },
  rose: {
    name: "Merah Mawar",
    badge: "Berani",
    description: "Merah tua modern & mawar elegan",
  },
};

export type TranslationDict = {
  nav: {
    home: string;
    transactions: string;
    budgets: string;
    account: string;
  };
  account: {
    title: string;
    support: string;
    tabAccount: string;
    tabSavings: string;
    loadingTitle: string;
    loadingSubtitle: string;
    verified: string;
    unverified: string;
    manageAccount: string;
    avatarTitle: string;
    themeColor: string;
    loginSecurity: string;
    loginSecurityDesc: string;
    myWallets: string;
    walletSingular: string;
    walletPlural: string;
    walletsConnected: string;
    savingsPlan: string;
    savingsPlanDesc: string;
    moneyConverter: string;
    moneyConverterDesc: string;
    exportTransactions: string;
    exportTransactionsDesc: string;
    eventsTravels: string;
    globalCurrency: string;
    languageSettings: string;
    signOut: string;
  };
  languageModal: {
    title: string;
    subtitle: string;
    done: string;
    englishSub: string;
    indonesianSub: string;
  };
};

export const TRANSLATIONS: Record<AppLanguage, TranslationDict> = {
  en: {
    nav: {
      home: "Home",
      transactions: "Transactions",
      budgets: "Budgets",
      account: "Account",
    },
    account: {
      title: "Account & Settings",
      support: "Support",
      tabAccount: "Account & Settings",
      tabSavings: "Savings Plan",
      loadingTitle: "Loading Account...",
      loadingSubtitle: "Fetching your profile & settings",
      verified: "Verified",
      unverified: "Unverified",
      manageAccount: "Manage Account",
      avatarTitle: "Click to customize profile avatar & picture",
      themeColor: "Theme Color",
      loginSecurity: "Login & Security",
      loginSecurityDesc: "Google account, password & lockout protection",
      myWallets: "My Wallets",
      walletSingular: "wallet",
      walletPlural: "wallets",
      walletsConnected: "connected",
      savingsPlan: "Savings Plan",
      savingsPlanDesc: "Surplus goals, priority splits & transfers",
      moneyConverter: "Money Converter",
      moneyConverterDesc: "Live exchange rates & calculator",
      exportTransactions: "Export Transactions",
      exportTransactionsDesc: "Download formatted Excel (.xlsx) report",
      eventsTravels: "Events & Travels",
      globalCurrency: "Global Currency",
      languageSettings: "Language Settings",
      signOut: "Sign out",
    },
    languageModal: {
      title: "Language Settings",
      subtitle: "Choose your preferred app language",
      done: "Done",
      englishSub: "English (Default)",
      indonesianSub: "Bahasa Indonesia",
    },
  },
  id: {
    nav: {
      home: "Beranda",
      transactions: "Transaksi",
      budgets: "Anggaran",
      account: "Akun",
    },
    account: {
      title: "Akun & Pengaturan",
      support: "Bantuan",
      tabAccount: "Akun & Pengaturan",
      tabSavings: "Rencana Tabungan",
      loadingTitle: "Memuat Akun...",
      loadingSubtitle: "Mengambil profil & pengaturan Anda",
      verified: "Terverifikasi",
      unverified: "Belum Terverifikasi",
      manageAccount: "Kelola Akun",
      avatarTitle: "Klik untuk mengubah avatar & foto profil",
      themeColor: "Warna Tema",
      loginSecurity: "Masuk & Keamanan",
      loginSecurityDesc: "Akun Google, kata sandi & proteksi kunci",
      myWallets: "Dompet Saya",
      walletSingular: "dompet",
      walletPlural: "dompet",
      walletsConnected: "terhubung",
      savingsPlan: "Rencana Tabungan",
      savingsPlanDesc: "Target surplus, pembagian prioritas & transfer",
      moneyConverter: "Konverter Mata Uang",
      moneyConverterDesc: "Kurs langsung & kalkulator",
      exportTransactions: "Ekspor Transaksi",
      exportTransactionsDesc: "Unduh laporan Excel (.xlsx) terformat",
      eventsTravels: "Acara & Perjalanan",
      globalCurrency: "Mata Uang Global",
      languageSettings: "Pengaturan Bahasa",
      signOut: "Keluar",
    },
    languageModal: {
      title: "Pengaturan Bahasa",
      subtitle: "Pilih bahasa aplikasi yang Anda inginkan",
      done: "Selesai",
      englishSub: "Bahasa Inggris",
      indonesianSub: "Bahasa Indonesia",
    },
  },
};
