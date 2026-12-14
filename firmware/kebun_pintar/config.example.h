// SALIN file ini menjadi "config.h" (folder yang sama), lalu isi nilainya.
// config.h berisi rahasia: JANGAN dibagikan / di-upload ke GitHub.
#pragma once

// --- WiFi modem kandang (2.4 GHz) ---
#define WIFI_SSID     "ISI_NAMA_WIFI"
#define WIFI_PASS     "ISI_PASSWORD_WIFI"

// --- Backend Kebun Pintar (Kroombox) ---
#define SERVER_URL    "https://kebun-pintar.kii.lat"   // tanpa garis miring di akhir
#define DEVICE_UID    "KP-XXXXXXXX"                    // dari panel Admin > Generator alat
#define DEVICE_TOKEN  "ISI_TOKEN_ALAT"                 // tampil SEKALI saat alat dibuat/rotate

// --- Perangkat keras ---
#define PIN_RELAY     26
#define RELAY_ON      LOW     // sudah dites: modul relay aktif LOW
#define RELAY_OFF     HIGH

// --- Pengaman ---
#define LONGPOLL_S         20UL      // server menahan poll maks 20 dtk; perintah sampai < 1 dtk (juga heartbeat "online")
#define MAX_DURASI_DETIK   900UL     // pompa maksimal 15 menit sekali nyala
#define FAILSAFE_MS        60000UL   // pompa OFF kalau 60 detik tidak terhubung ke server
