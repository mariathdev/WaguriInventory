export function healthCheck(req, res) {
  res.json({
    ok: true,
    timestamp: new Date().toISOString(),
    service: 'inventory-api',
  });
}
