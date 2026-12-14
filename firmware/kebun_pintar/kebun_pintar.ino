/*
  Firmware pompa - PKM IoT Penyiraman Sorgum (KWT Melati) untuk backend Kebun Pintar.
  Alur: tiap 5 dtk GET /api/device/commands -> start/stop relay -> POST .../ack.
  Log kejadian alat dikirim ke POST /api/device/logs (terlihat di aplikasi).
  Butuh library: ArduinoJson (Library Manager).
  Sebelum upload: salin config.example.h menjadi config.h lalu isi.

  Aturan keamanan:
  - Relay SELALU OFF saat alat baru dicolok / restart. Pompa hanya nyala lewat perintah.
  - Modul relay aktif LOW dikendalikan open-drain: OFF = pin dilepas (tidak menarik arus),
    jadi tidak ada "setengah nyala" walau ESP32 3.3 V dan modul relay 5 V.
  - Pompa mati sendiri kalau durasi habis, server putus > FAILSAFE_MS, atau ack start gagal.
  - Satu poll = paling banyak satu aksi; kalau ada stop, stop yang menang.
*/
#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <ArduinoJson.h>
#include <esp_system.h>
#include "config.h"

bool pompaOn = false;
unsigned long mulaiMs = 0, durasiMs = 0, lastOkMs = 0, lastPollMs = 0;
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
  bool berubah = (on != pompaOn);
  relayWrite(on);
  pompaOn = on;
  if (on) { mulaiMs = millis(); durasiMs = min(detik, MAX_DURASI_DETIK) * 1000UL; }
  Serial.println(on ? "POMPA ON" : "POMPA OFF");
  if (on) devLog("pump_on", "info", String("nyala ") + (durasiMs / 60000UL) + " menit (" + alasan + ")");
  else if (berubah) devLog("pump_off", strcmp(alasan, "perintah stop") == 0 || strcmp(alasan, "durasi habis") == 0 ? "info" : "warn",
                           String("mati: ") + alasan);
}

// ---------- WiFi ----------
// Tampilkan WiFi yang terlihat ESP32 (bantu cek SSID salah / 5 GHz / jangkauan).
void scanWiFi() {
  int n = WiFi.scanNetworks();
  Serial.printf("Scan WiFi: %d jaringan\n", n);
  for (int i = 0; i < n; i++) {
    Serial.printf("  %-32s %4d dBm  ch%d%s\n", WiFi.SSID(i).c_str(), WiFi.RSSI(i), WiFi.channel(i),
                  WiFi.SSID(i) == WIFI_SSID ? "  <-- target" : "");
  }
  WiFi.scanDelete();
}

void sambungWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  WiFi.disconnect(true);  // hentikan percobaan lama dulu (hindari "sta is connecting")
  delay(100);
  WiFi.mode(WIFI_STA);
  scanWiFi();
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.print("WiFi...");
  for (int i = 0; i < 30 && WiFi.status() != WL_CONNECTED; i++) { delay(500); Serial.print("."); }
  bool ok = WiFi.status() == WL_CONNECTED;
  Serial.println(ok ? " OK " + WiFi.localIP().toString() : " gagal");
  if (ok && !wifiWasUp) devLog("wifi_connected", "info", String("RSSI ") + WiFi.RSSI() + " dBm");
  wifiWasUp = ok;
}

// ---------- HTTP ----------
// Kirim request ke backend. Balikan kode HTTP (<=0 = gagal jaringan).
// Setiap request membawa keadaan relay + uptime supaya server bisa menyamakan status.
int request(const char* method, const String& path, const String& body, String& resp) {
  WiFiClientSecure client;
  client.setInsecure();  // TLS tetap terenkripsi, sertifikat tidak diverifikasi (sederhana untuk PKM)
  HTTPClient http;
  http.setTimeout(8000);
  if (!http.begin(client, String(SERVER_URL) + path)) return -1;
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
  http.end();
  return code;
}

bool ack(const String& id, bool ok) {
  String resp;
  String body = String("{\"result\":\"") + (ok ? "ok" : "failed") + "\"}";
  for (int i = 0; i < 3; i++) {
    int code = request("POST", "/api/device/commands/" + id + "/ack", body, resp);
    if (code == 200) return true;
    if (code == 404) break;  // perintah sudah tidak berlaku di server: jangan diulang
    Serial.printf("ack gagal (%d), coba lagi\n", code);
    delay(1000);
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
  int code = request("POST", "/api/device/logs", body, resp);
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

void poll() {
  String resp;
  int code = request("GET", "/api/device/commands", "", resp);
  if (code != 200) {
    Serial.printf("poll gagal: %d %s\n", code, resp.c_str());
    if (serverOk) { serverOk = false; devLog("server_lost", "warn", String("poll gagal, kode ") + code); }
    return;
  }
  lastOkMs = millis();
  if (!serverOk) { serverOk = true; devLog("server_back", "info", "terhubung lagi ke server"); }
  JsonDocument doc;
  if (deserializeJson(doc, resp)) { devLog("bad_json", "error", "respons perintah rusak"); return; }
  JsonArray cmds = doc["commands"].as<JsonArray>();
  bool adaStop = false;
  for (JsonObject c : cmds) if (String(c["action"] | "") == "stop") adaStop = true;
  for (JsonObject c : cmds) jalankan(c, adaStop);
}

void setup() {
  relayInit();  // PALING PERTAMA: pompa OFF sebelum apa pun
  Serial.begin(115200);
  Serial.println("\nKebun Pintar - pompa " DEVICE_UID);
  devLog("boot", "info", String("alat menyala: ") + alasanReset() + ", relay OFF");
  // Log alasan putus: 2/15/202/204 = password/handshake, 201 = AP tidak ketemu, 200 = beacon timeout (sinyal).
  WiFi.onEvent([](WiFiEvent_t, WiFiEventInfo_t info) {
    // Jalan di task WiFi: cukup simpan alasannya, log dicatat di loop() (hindari tabrakan buffer).
    Serial.printf("WiFi putus, alasan=%d\n", info.wifi_sta_disconnected.reason);
    wifiLostReason = info.wifi_sta_disconnected.reason;
  }, ARDUINO_EVENT_WIFI_STA_DISCONNECTED);
  sambungWiFi();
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

  // Timer durasi habis -> OFF.
  if (pompaOn && now - mulaiMs >= durasiMs) setPompa(false, 0, "durasi habis");

  // Failsafe: putus dari server > 60 dtk -> OFF.
  if (pompaOn && now - lastOkMs > FAILSAFE_MS) setPompa(false, 0, "FAILSAFE server putus");

  if (now - lastPollMs >= POLL_MS) {
    lastPollMs = now;
    sambungWiFi();
    if (WiFi.status() == WL_CONNECTED) {
      poll();
      if (serverOk) kirimLog();
    }
  }
  delay(50);
}
