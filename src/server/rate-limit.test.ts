import { describe, expect, it, vi } from "vitest";
import { clearRateLimit, clientIp, rateLimit } from "./rate-limit";

describe("rateLimit", () => {
  it("laat het ingestelde aantal toe en blokkeert daarna tot het tijdvak voorbij is", () => {
    vi.useFakeTimers();
    try {
      const key = "test:venster";
      for (let i = 0; i < 3; i++) expect(rateLimit(key, 3, 60_000).ok).toBe(true);

      vi.advanceTimersByTime(20_000);
      expect(rateLimit(key, 3, 60_000)).toEqual({ ok: false, retryAfterSeconds: 40 });

      vi.advanceTimersByTime(40_000);
      expect(rateLimit(key, 3, 60_000).ok).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("houdt sleutels uit elkaar en kan een sleutel wissen", () => {
    expect(rateLimit("test:a", 1, 60_000).ok).toBe(true);
    expect(rateLimit("test:a", 1, 60_000).ok).toBe(false);
    expect(rateLimit("test:b", 1, 60_000).ok).toBe(true);
    clearRateLimit("test:a");
    expect(rateLimit("test:a", 1, 60_000).ok).toBe(true);
  });
});

describe("clientIp", () => {
  const headers = (forwarded?: string, real?: string) => {
    const result = new Headers();
    if (forwarded) result.set("x-forwarded-for", forwarded);
    if (real) result.set("x-real-ip", real);
    return result;
  };

  it("neemt het adres dat de laatste vertrouwde proxy zag, niet wat de bezoeker meestuurt", () => {
    expect(clientIp(headers("1.2.3.4"), 1)).toBe("1.2.3.4");
    expect(clientIp(headers("9.9.9.9, 1.2.3.4"), 1)).toBe("1.2.3.4");
    expect(clientIp(headers("9.9.9.9, 1.2.3.4, 10.0.0.2"), 2)).toBe("1.2.3.4");
  });

  it("valt terug op het eerste adres als de keten korter is dan verwacht", () => {
    expect(clientIp(headers("1.2.3.4"), 3)).toBe("1.2.3.4");
  });

  it("gebruikt X-Real-IP of een vaste waarde als de keten ontbreekt", () => {
    expect(clientIp(headers(undefined, "5.6.7.8"), 1)).toBe("5.6.7.8");
    expect(clientIp(headers(), 1)).toBe("onbekend");
  });
});
