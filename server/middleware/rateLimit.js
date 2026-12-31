function createRateLimiter({ windowMs, max, message }) {
  const hits = new Map();
  return (req, res, next) => {
    const key = req.ip || req.socket.remoteAddress || "unknown";
    const now = Date.now();
    const recent = (hits.get(key) || []).filter(time => now - time < windowMs);
    if (recent.length >= max) {
      res.set("Retry-After", String(Math.ceil((windowMs - (now - recent[0])) / 1000)));
      return res.status(429).json({ message });
    }
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 5000) {
      for (const [entry, times] of hits) {
        if (!times.some(time => now - time < windowMs)) hits.delete(entry);
      }
    }
    return next();
  };
}
module.exports = createRateLimiter;