const request = require('supertest');
const app = require('../src/app');

describe('devops-demo API', () => {
  test('GET / returns a greeting', async () => {
    const res = await request(app).get('/');
    expect(res.statusCode).toBe(200);
    expect(res.body.message).toBe('Hello from devops-demo');
  });

  test('GET / reports the environment', async () => {
    const res = await request(app).get('/');
    expect(res.body).toHaveProperty('environment');
    expect(res.body).toHaveProperty('version');
  });

  test('GET /health returns UP', async () => {
    const res = await request(app).get('/health');
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ status: 'UP' });
  });

  test('GET /version returns version and environment', async () => {
    const res = await request(app).get('/version');
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('version');
    expect(res.body).toHaveProperty('environment');
  });

  test('unknown route returns 404', async () => {
    const res = await request(app).get('/does-not-exist');
    expect(res.statusCode).toBe(404);
    expect(res.body.error).toBe('Not Found');
  });
});
