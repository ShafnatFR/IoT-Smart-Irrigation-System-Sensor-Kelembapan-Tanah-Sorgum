/*
  Firmware pompa - PKM IoT Penyiraman Sorgum (KWT Melati) untuk backend Kebun Pintar.
  Alur: tiap 5 dtk GET /api/device/commands -> start/stop relay -> POST .../ack.
  Butuh library: ArduinoJson (Library Manager).
  Sebelum upload: salin config.example.h menjadi config.h lalu isi.
*/
#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <ArduinoJson.h>
#include "config.h"

bool pompaOn = false;
unsigned long mulaiMs = 0, durasiMs = 0, lastOkMs = 0, lastPollMs = 0;
String lastCmdId = "";   // perintah dieksekusi sekali

void setPompa(bool on, unsigned long detik = 0) {
  digitalWrite(PIN_RELAY, on ? RELAY_ON : RELAY_OFF);
  pompaOn = on;
  if (on) { mulaiMs = millis(); durasiMs = min(detik, MAX_DURASI_DETIK) * 1000UL; }
  Serial.println(on ? "POMPA ON" : "POMPA OFF");
}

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
  Serial.println(WiFi.status() == WL_CONNECTED ? " OK " + WiFi.localIP().toString() : " gagal");
}

// Kirim request ke backend. Balikan kode HTTP (<=0 = gagal jaringan).
int request(const char* method, const String& path, const String& body, String& resp) {
  WiFiClientSecure client;
  client.setInsecure();  // TLS tetap terenkripsi, sertifikat tidak diverifikasi (sederhana untuk PKM)
  HTTPClient http;
  http.setTimeout(8000);
  if (!http.begin(client, String(SERVER_URL) + path)) return -1;
  http.addHeader("x-device-uid", DEVICE_UID);
  http.addHeader("x-device-token", DEVICE_TOKEN);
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
    Serial.printf("ack gagal (%d), coba lagi\n", code);
    delay(1000);
  }
  return false;
}

void jalankan(JsonObject c) {
  String id = c["id"] | "";
  String action = c["action"] | "";
  if (id.length() == 0 || id == lastCmdId) return;
  lastCmdId = id;

  if (action == "start") {
    unsigned long menit = c["duration_min"] | 5;
    setPompa(true, menit * 60UL);
    // Kalau server tidak tahu pompa nyala, lebih aman dimatikan.
    if (!ack(id, true)) setPompa(false);
  } else if (action == "stop") {
    setPompa(false);
    ack(id, true);
  } else {
    ack(id, false);
  }
}

void poll() {
  String resp;
  int code = request("GET", "/api/device/commands", "", resp);
  if (code != 200) {
    Serial.printf("poll gagal: %d %s\n", code, resp.c_str());
    return;
  }
  lastOkMs = millis();
  JsonDocument doc;
  if (deserializeJson(doc, resp)) { Serial.println("JSON rusak"); return; }
  for (JsonObject c : doc["commands"].as<JsonArray>()) jalankan(c);
}

void setup() {
  // Aturan keamanan: relay OFF dulu, baru jadi OUTPUT (tidak sempat "kedip" ON).
  digitalWrite(PIN_RELAY, RELAY_OFF);
  pinMode(PIN_RELAY, OUTPUT);
  Serial.begin(115200);
  Serial.println("\nKebun Pintar - pompa " DEVICE_UID);
  // Log alasan putus: 2/15/202/204 = password/handshake, 201 = AP tidak ketemu, 200 = beacon timeout (sinyal).
  WiFi.onEvent([](WiFiEvent_t, WiFiEventInfo_t info) {
    Serial.printf("WiFi putus, alasan=%d\n", info.wifi_sta_disconnected.reason);
  }, ARDUINO_EVENT_WIFI_STA_DISCONNECTED);
  sambungWiFi();
  lastOkMs = millis();
}

void loop() {
  unsigned long now = millis();

  // Timer durasi habis -> OFF.
  if (pompaOn && now - mulaiMs >= durasiMs) { Serial.println("Durasi habis"); setPompa(false); }

  // Failsafe: putus dari server > 60 dtk -> OFF.
  if (pompaOn && now - lastOkMs > FAILSAFE_MS) { Serial.println("FAILSAFE: server putus"); setPompa(false); }

  if (now - lastPollMs >= POLL_MS) {
    lastPollMs = now;
    sambungWiFi();
    if (WiFi.status() == WL_CONNECTED) poll();
  }
  delay(50);
}
