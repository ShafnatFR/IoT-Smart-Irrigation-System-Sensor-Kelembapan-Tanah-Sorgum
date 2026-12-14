/*
  Firmware pompa - PKM IoT Penyiraman Sorgum (KWT Melati) untuk backend Kebun Pintar.
  Alur: long-poll GET /api/device/commands?wait=20 (server menahan request sampai ada
  perintah) -> start/stop relay -> POST .../ack. Perintah sampai ke alat < 1 detik.
  Log kejadian alat dikirim ke POST /api/device/logs (terlihat di aplikasi).
  Butuh library: ArduinoJson (Library Manager).
  Sebelum upload: salin config.example.h menjadi config.h lalu isi.

  Aturan keamanan:
  - Relay SELALU OFF saat alat baru dicolok / restart. Pompa hanya nyala lewat perintah.
  - Modul relay aktif LOW dikendalikan open-drain: OFF = pin dilepas (tidak menarik arus),
    jadi tidak ada "setengah nyala" walau ESP32 3.3 V dan modul relay 5 V.
  - TASK PENGAMAN terpisah (tiap 20 ms, prioritas lebih tinggi dari loop) mematikan pompa
    kalau durasi habis atau server putus > FAILSAFE_MS. Task ini hanya bisa MEMATIKAN.
    Jadi walau jaringan/HTTP macet atau loop() hang, timer keselamatan tetap jalan.
  - Pompa juga mati kalau ack start gagal. Kalau start & stop datang bersamaan, stop menang.
*/
#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <ArduinoJson.h>
#include <esp_system.h>
#include "config.h"

// Nilai bawaan kalau config.h lama belum punya.
#ifndef LONGPOLL_S
#define LONGPOLL_S 20UL          // server menahan poll maks sekian detik
#endif
#ifndef POLL_MIN_GAP_MS
#define POLL_MIN_GAP_MS 1000UL   // jeda minimal antar poll (jaga kalau server tidak menahan)
#endif
#ifndef POLL_RETRY_MS
#define POLL_RETRY_MS 3000UL     // jeda setelah poll gagal
#endif

// ---------- Keadaan pompa (dibagi loop() & task pengaman, dijaga mutex) ----------
SemaphoreHandle_t pompaMutex;
volatile bool pompaOn = false;
volatile unsigned long mulaiMs = 0, durasiMs = 0;
volatile unsigned long lastOkMs = 0;           // poll sukses terakhir (dipakai failsafe)
const char* volatile alasanPengaman = nullptr; // diisi task pengaman, dicatat di loop()

unsigned long lastPollStartMs = 0, nextPollMs = 0;
String lastCmdId = "";   // perintah dieksekusi sekali
bool serverOk = true;    // untuk log transisi putus/sambung (tidak spam tiap poll)
bool wifiWasUp = false;
volatile int wifiLostReason = -1;  // diisi event WiFi, dicatat di loop()

// ---------- Relay ----------
// Aktif LOW -> open-drain: LOW menarik ke GND (ON), HIGH = lepas/high-Z (OFF).
void relayWrite(bool on) {
  digitalWrite(PIN_RELAY, on ? RELAY_ON : RELAY_OFF);
}

void relayInit() {
  // Level OFF dulu, baru jadi output -> tidak sempat "kedip" ON saat boot.
  digitalWrite(PIN_RELAY, RELAY_OFF);
#if RELAY_ON == LOW
  pinMode(PIN_RELAY, OUTPUT_OPEN_DRAIN);
#else
  pinMode(PIN_RELAY, OUTPUT);
#endif
  relayWrite(false);
}

// ---------- Log perangkat (antrian kecil di RAM, dikirim setelah poll) ----------
// Hanya dipanggil dari loop() (task pengaman tidak menulis log langsung).
struct LogItem { char event[24]; char level[6]; char msg[72]; unsigned long upS; };
const int LOG_CAP = 16;
LogItem logBuf[LOG_CAP];
int logCount = 0;
unsigned long logDropped = 0;

void devLog(const char* event, const char* level, const String& msg) {
  Serial.printf("[log] %s %s %s\n", level, event, msg.c_str());
  if (logCount == LOG_CAP) {  // penuh: buang yang paling lama
    for (int i = 1; i < LOG_CAP; i++) logBuf[i - 1] = logBuf[i];
    logCount--;
    logDropped++;
  }
  LogItem& it = logBuf[logCount++];
  strlcpy(it.event, event, sizeof(it.event));
  strlcpy(it.level, level, sizeof(it.level));
  strlcpy(it.msg, msg.c_str(), sizeof(it.msg));
  it.upS = millis() / 1000UL;
}

const char* alasanReset() {
  switch (esp_reset_reason()) {
    case ESP_RST_POWERON:  return "dicolok/listrik nyala";
    case ESP_RST_SW:       return "restart software";
    case ESP_RST_PANIC:    return "crash (panic)";
    case ESP_RST_INT_WDT:
    case ESP_RST_TASK_WDT:
    case ESP_RST_WDT:      return "watchdog";
    case ESP_RST_BROWNOUT: return "tegangan drop (brownout)";
    case ESP_RST_DEEPSLEEP:return "bangun dari deep sleep";
    case ESP_RST_EXT:      return "tombol reset";
    default:               return "lainnya";
  }
}

// ---------- Pompa ----------
void setPompa(bool on, unsigned long detik, const char* alasan) {
  xSemaphoreTake(pompaMutex, portMAX_DELAY);
  bool berubah = (on != pompaOn);
  if (on) {
    mulaiMs = millis();
    durasiMs = min(detik, MAX_DURASI_DETIK) * 1000UL;
  }
  relayWrite(on);
  pompaOn = on;
  xSemaphoreGive(pompaMutex);
  Serial.println(on ? "POMPA ON" : "POMPA OFF");
  if (on) devLog("pump_on", "info", String("nyala ") + (durasiMs / 60000UL) + " menit (" + alasan + ")");
  else if (berubah) devLog("pump_off", strcmp(alasan, "perintah stop") == 0 ? "info" : "warn", String("mati: ") + alasan);
}

// Task pengaman: jalan sendiri, tidak terpengaruh HTTP/WiFi yang lambat atau macet.
void tugasPengaman(void*) {
  for (;;) {
    const char* alasan = nullptr;
    xSemaphoreTake(pompaMutex, portMAX_DELAY);
    if (pompaOn) {
      unsigned long now = millis();
      if (now - mulaiMs >= durasiMs) alasan = "durasi habis";
      else if (now - lastOkMs > FAILSAFE_MS) alasan = "FAILSAFE server putus";
      if (alasan) {
        relayWrite(false);
        pompaOn = false;
      }
    }
    xSemaphoreGive(pompaMutex);
    if (alasan) alasanPengaman = alasan;
    vTaskDelay(pdMS_TO_TICKS(20));
  }
}

// ---------- WiFi (tanpa blocking) ----------
// Tampilkan WiFi yang terlihat ESP32 (bantu cek SSID salah / 5 GHz / jangkauan). Hanya saat boot.
void scanWiFi() {
  int n = WiFi.scanNetworks();
  Serial.printf("Scan WiFi: %d jaringan\n", n);
  for (int i = 0; i < n; i++) {
    Serial.printf("  %-32s %4d dBm  ch%d%s\n", WiFi.SSID(i).c_str(), WiFi.RSSI(i), WiFi.channel(i),
                  WiFi.SSID(i) == WIFI_SSID ? "  <-- target" : "");
  }
  WiFi.scanDelete();
}

unsigned long wifiNextTryMs = 0;
int wifiGagal = 0;

// Dipanggil tiap loop. Tidak pernah menunggu: coba sambung, cek lagi nanti (3, 6, 12, 15 dtk + acak).
bool jagaWiFi() {
  if (WiFi.status() == WL_CONNECTED) {
    if (!wifiWasUp) {
      Serial.println("WiFi OK " + WiFi.localIP().toString());
      devLog("wifi_connected", "info", String("RSSI ") + WiFi.RSSI() + " dBm");
      wifiWasUp = true;
      wifiGagal = 0;
    }
    return true;
  }
  if ((long)(millis() - wifiNextTryMs) < 0) return false;
  WiFi.disconnect();
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  unsigned long jeda = min(3000UL << min(wifiGagal, 3), 15000UL) + random(0, 1000);
  wifiGagal++;
  wifiNextTryMs = millis() + jeda;
  Serial.printf("WiFi: coba sambung (ke-%d), cek lagi %lu ms\n", wifiGagal, jeda);
  return false;
}

// ---------- HTTP (satu koneksi TLS dipakai ulang / keep-alive) ----------
WiFiClientSecure tls;
HTTPClient http;

// Kirim request ke backend. Balikan kode HTTP (<=0 = gagal jaringan).
// Setiap request membawa keadaan relay + uptime supaya server bisa menyamakan status.
int request(const char* method, const String& path, const String& body, String& resp, uint16_t timeoutMs) {
  http.setReuse(true);
  http.setConnectTimeout(5000);
  http.setTimeout(timeoutMs);
  if (!http.begin(tls, String(SERVER_URL) + path)) return -1;
  http.addHeader("x-device-uid", DEVICE_UID);
  http.addHeader("x-device-token", DEVICE_TOKEN);
  http.addHeader("x-pump-state", pompaOn ? "on" : "off");
  http.addHeader("x-uptime-s", String(millis() / 1000UL));
  int code;
  if (strcmp(method, "POST") == 0) {
    http.addHeader("Content-Type", "application/json");
    code = http.POST(body);
  } else {
    code = http.GET();
  }
  if (code > 0) resp = http.getString();
  http.end();                 // koneksi tetap dibuka untuk request berikutnya (reuse)
  if (code <= 0) tls.stop();  // koneksi rusak: buang, request berikutnya buka baru
  return code;
}

bool ack(const String& id, bool ok) {
  String resp;
  String body = String("{\"result\":\"") + (ok ? "ok" : "failed") + "\"}";
  for (int i = 0; i < 3; i++) {
    int code = request("POST", "/api/device/commands/" + id + "/ack", body, resp, 5000);
    if (code == 200) return true;
    if (code == 404) break;  // perintah sudah tidak berlaku di server: jangan diulang
    Serial.printf("ack gagal (%d), coba lagi\n", code);
    delay(300);
  }
  devLog("ack_failed", "warn", "ack " + id.substring(0, 8) + " gagal");
  return false;
}

void kirimLog() {
  if (logCount == 0) return;
  JsonDocument doc;
  doc["uptime_s"] = millis() / 1000UL;
  JsonArray arr = doc["logs"].to<JsonArray>();
  int n = logCount;
  for (int i = 0; i < n; i++) {
    JsonObject o = arr.add<JsonObject>();
    o["event"] = logBuf[i].event;
    o["level"] = logBuf[i].level;
    o["message"] = logBuf[i].msg;
    o["uptime_s"] = logBuf[i].upS;
  }
  if (logDropped) {
    JsonObject o = arr.add<JsonObject>();
    o["event"] = "log_dropped";
    o["level"] = "warn";
    o["message"] = String(logDropped) + " log lama terbuang (antrian penuh)";
  }
  String body, resp;
  serializeJson(doc, body);
  int code = request("POST", "/api/device/logs", body, resp, 3000);
  if (code == 201) {
    // Hapus hanya yang terkirim; log baru selama request tetap disimpan.
    for (int i = n; i < logCount; i++) logBuf[i - n] = logBuf[i];
    logCount -= n;
    logDropped = 0;
  } else {
    Serial.printf("kirim log gagal: %d\n", code);
  }
}

// ---------- Perintah ----------
void jalankan(JsonObject c, bool adaStop) {
  String id = c["id"] | "";
  String action = c["action"] | "";
  if (id.length() == 0 || id == lastCmdId) return;
  lastCmdId = id;

  if (action == "start") {
    if (adaStop) {  // start + stop datang bersamaan: jangan nyalakan
      devLog("command_skipped", "warn", "start dilewati karena ada stop");
      ack(id, false);
      return;
    }
    unsigned long menit = c["duration_min"] | 5;
    setPompa(true, menit * 60UL, "perintah start");
    // Kalau server tidak tahu pompa nyala, lebih aman dimatikan.
    if (!ack(id, true)) setPompa(false, 0, "ack start gagal");
  } else if (action == "stop") {
    setPompa(false, 0, "perintah stop");
    ack(id, true);
  } else {
    devLog("command_unknown", "warn", "aksi tidak dikenal: " + action);
    ack(id, false);
  }
}

// Balikan: -1 gagal, 0 kosong (waktu tahan habis), >0 jumlah perintah.
int poll() {
  String resp;
  // Read timeout > waktu tahan server, supaya long-poll tidak dianggap gagal.
  int code = request("GET", "/api/device/commands?wait=" + String(LONGPOLL_S), "", resp,
                     (LONGPOLL_S + 10UL) * 1000UL);
  if (code != 200) {
    Serial.printf("poll gagal: %d %s\n", code, resp.c_str());
    if (serverOk) { serverOk = false; devLog("server_lost", "warn", String("poll gagal, kode ") + code); }
    return -1;
  }
  lastOkMs = millis();
  if (!serverOk) { serverOk = true; devLog("server_back", "info", "terhubung lagi ke server"); }
  JsonDocument doc;
  if (deserializeJson(doc, resp)) { devLog("bad_json", "error", "respons perintah rusak"); return 0; }
  JsonArray cmds = doc["commands"].as<JsonArray>();
  bool adaStop = false;
  for (JsonObject c : cmds) if (String(c["action"] | "") == "stop") adaStop = true;
  for (JsonObject c : cmds) jalankan(c, adaStop);
  return cmds.size();
}

void setup() {
  relayInit();  // PALING PERTAMA: pompa OFF sebelum apa pun
  pompaMutex = xSemaphoreCreateMutex();
  // Prioritas 2 > loop() (1), di core 1 yang sama dengan loop -> selalu dapat giliran.
  xTaskCreatePinnedToCore(tugasPengaman, "pengaman", 3072, nullptr, 2, nullptr, 1);

  Serial.begin(115200);
  Serial.println("\nKebun Pintar - pompa " DEVICE_UID);
  devLog("boot", "info", String("alat menyala: ") + alasanReset() + ", relay OFF");
  randomSeed(esp_random());

  // Log alasan putus: 2/15/202/204 = password/handshake, 201 = AP tidak ketemu, 200 = beacon timeout (sinyal).
  WiFi.onEvent([](WiFiEvent_t, WiFiEventInfo_t info) {
    // Jalan di task WiFi: cukup simpan alasannya, log dicatat di loop() (hindari tabrakan buffer).
    Serial.printf("WiFi putus, alasan=%d\n", info.wifi_sta_disconnected.reason);
    wifiLostReason = info.wifi_sta_disconnected.reason;
  }, ARDUINO_EVENT_WIFI_STA_DISCONNECTED);
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  scanWiFi();  // sekali saat boot (pompa pasti OFF di sini)

  tls.setInsecure();  // TLS tetap terenkripsi, sertifikat tidak diverifikasi (sederhana untuk PKM)
  lastOkMs = millis();
}

void loop() {
  unsigned long now = millis();

  if (wifiLostReason >= 0) {
    int r = wifiLostReason;
    wifiLostReason = -1;
    if (wifiWasUp) devLog("wifi_lost", "warn", String("WiFi putus, alasan ") + r);
    wifiWasUp = false;
  }

  // Pompa dimatikan task pengaman -> catat di sini (log hanya ditulis dari loop()).
  if (alasanPengaman) {
    const char* a = (const char*)alasanPengaman;
    alasanPengaman = nullptr;
    Serial.println("POMPA OFF");
    devLog("pump_off", strcmp(a, "durasi habis") == 0 ? "info" : "warn", String("mati: ") + a);
  }

  if (jagaWiFi() && (long)(now - nextPollMs) >= 0) {
    lastPollStartMs = now;
    int hasil = poll();
    // Sukses: langsung poll lagi (server yang menahan), minimal jeda 1 dtk. Gagal: tunggu 3 dtk.
    nextPollMs = hasil >= 0 ? lastPollStartMs + POLL_MIN_GAP_MS : millis() + POLL_RETRY_MS;
    // Log dikirim HANYA saat senggang (poll kosong). Setelah ada perintah, alat langsung
    // kembali menunggu perintah berikutnya, jadi Stop yang ditekan cepat tidak tertahan
    // oleh pengiriman log yang lambat/gagal.
    if (hasil == 0 && serverOk) kirimLog();
  }
  delay(10);
}
