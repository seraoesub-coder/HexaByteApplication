// src/app/core/services/session.service.ts
import { Injectable } from '@angular/core';

export interface SerialAccessRecord {
  email?: string;
  serialNumber: number;
  expiresAt: number;
}

@Injectable({
  providedIn: 'root'
})
export class SessionService {
  private readonly SERIAL_ACCESS_KEY = 'hexa_serial_access';
  private readonly EXPECTED_SERIAL = 48152342;
  private readonly ONE_HOUR_MS = 60 * 60 * 1000;

  grantSerialAccess(serialNumber: number, email?: string, durationMs: number = this.ONE_HOUR_MS): void {
    const record: SerialAccessRecord = {
      email,
      serialNumber,
      expiresAt: Date.now() + durationMs
    };
    sessionStorage.setItem(this.SERIAL_ACCESS_KEY, JSON.stringify(record));
  }


  hasSerialAccess(): boolean {
    return this.getSerialAccess() !== null;
  }

  revokeSerialAccess(): void {
    sessionStorage.removeItem(this.SERIAL_ACCESS_KEY);
  }

  getSerialAccess(): SerialAccessRecord | null {
  const keys = ['hexa_serial_access', 'hexa_serial_session', 'hexa_admin_gate_session'];

  for (const key of keys) {
    const raw = sessionStorage.getItem(key);
    if (!raw) continue;

    try {
      const parsed: SerialAccessRecord = JSON.parse(raw);
      if (parsed.expiresAt > Date.now() && parsed.serialNumber === this.EXPECTED_SERIAL) {
        return parsed;
      }
    } catch {
      // Ignore malformed entry and check next key
    }
  }

  return null;
}
}