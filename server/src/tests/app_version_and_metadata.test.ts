import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import app from '../app.js';

after(async () => {
  await mongoose.disconnect();
});

test('Android release metadata and SMS OTP routes are unavailable', async () => {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const port = (server.address() as { port: number }).port;
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  try {
    const responses = await Promise.all([
      fetch(`${baseUrl}/app/version`),
      fetch(`${baseUrl}/app/latest`),
      fetch(`${baseUrl}/auth/request-otp`, { method: 'POST' }),
      fetch(`${baseUrl}/auth/verify-otp`, { method: 'POST' }),
    ]);
    for (const response of responses) {
      assert.equal(response.status, 404, response.url);
    }
  } finally {
    server.close();
  }
});

test('Public Live Statistics Endpoint: /stats returns verified counts', async () => {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as any;
  const port = address.port;

  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/v1/stats`);
    assert.equal(res.status, 200);
    const data: any = await res.json();

    assert.equal(data.success, true);
    assert.ok(data.stats, 'stats object must exist');
    assert.equal(typeof data.stats.totalDonors, 'number');
    assert.equal(typeof data.stats.availableDonors, 'number');
    assert.equal(typeof data.stats.activeRequests, 'number');
    assert.equal(typeof data.stats.districtsCovered, 'number');
    assert.equal(typeof data.stats.totalInstitutions, 'number');
    assert.ok(data.stats.totalDonors >= 0);
  } finally {
    server.close();
  }
});
