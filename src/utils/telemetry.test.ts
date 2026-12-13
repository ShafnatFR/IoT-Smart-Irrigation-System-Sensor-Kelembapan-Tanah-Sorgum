import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateMoistureStatus,
  filterLogs,
  formatWhatsAppMessage,
  WaterLog,
} from './telemetry';

test('evaluateMoistureStatus flags dry soil under threshold', () => {
  const result = evaluateMoistureStatus(24, 30);
  assert.equal(result.status, 'kering');
  assert.equal(result.isAlert, true);
  assert.equal(result.badgeText, 'Tanah Haus / Kering');

  const safeResult = evaluateMoistureStatus(35, 30);
  assert.equal(safeResult.status, 'optimal');
  assert.equal(safeResult.isAlert, false);

  const freshResult = evaluateMoistureStatus(45, 30);
  assert.equal(freshResult.status, 'basah');
});

test('filterLogs correctly filters by mode and petak', () => {
  const dummyLogs: WaterLog[] = [
    {
      id: '1',
      petakId: 'petak-b',
      petakName: 'Petak B',
      variety: 'Tomat Servo',
      dateStr: '28 Okt 2024',
      timeStr: '06.00 Pagi',
      timestamp: Date.now(),
      durationMinutes: 15,
      mode: 'Otomatis',
    },
    {
      id: '2',
      petakId: 'petak-a',
      petakName: 'Petak A',
      variety: 'Cabai Rawit',
      dateStr: '27 Okt 2024',
      timeStr: '17.20 Sore',
      timestamp: Date.now() - 86400000,
      durationMinutes: 10,
      mode: 'Siram Sendiri',
    },
  ];

  const filteredByMode = filterLogs(dummyLogs, 'Semua Petak', 'Bulan Ini', 'Otomatis');
  assert.equal(filteredByMode.length, 1);
  assert.equal(filteredByMode[0].petakId, 'petak-b');

  const filteredByPetak = filterLogs(dummyLogs, 'Petak A', 'Bulan Ini', 'Semua');
  assert.equal(filteredByPetak.length, 1);
  assert.equal(filteredByPetak[0].petakId, 'petak-a');
});

test('formatWhatsAppMessage formats the alert string correctly', () => {
  const msg = formatWhatsAppMessage('Petak B', 'Tomat Servo', 24, 30);
  assert.match(msg, /Petak B \(Tomat Servo\)/);
  assert.match(msg, /24%/);
  assert.match(msg, /30%/);
});
