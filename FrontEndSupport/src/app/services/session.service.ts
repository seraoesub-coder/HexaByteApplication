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

  getSerialAccess(): SerialAccessRecord | null {
    const raw = sessionStorage.getItem(this.SERIAL_ACCESS_KEY);
    if (!raw) return null;

    try {
      const parsed: SerialAccessRecord = JSON.parse(raw);
      if (parsed.expiresAt > Date.now() && parsed.serialNumber === this.EXPECTED_SERIAL) {
        return parsed;
      }
      this.revokeSerialAccess();
      return null;
    } catch {
      this.revokeSerialAccess();
      return null;
    }
  }

  hasSerialAccess(): boolean {
    return this.getSerialAccess() !== null;
  }

  revokeSerialAccess(): void {
    sessionStorage.removeItem(this.SERIAL_ACCESS_KEY);
  }
}