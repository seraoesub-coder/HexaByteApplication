import { Component, EventEmitter, OnDestroy, OnInit, Output } from '@angular/core';
import { AuthService } from '../../auth/auth.service'; // adjust path if needed
import { LoginRequest } from '../../auth/auth.model'; // adjust path if needed

interface DigitSlot {
  digit: string;
  exposed: boolean;
}

interface GateSession {
  email: string;
  serialNumber: number;
  expiresAt: number;
}

@Component({
  selector: 'app-content',
  templateUrl: './content.component.html',
  styleUrls: ['./content.component.css'],
})
export class ContentComponent implements OnInit, OnDestroy {
  @Output() unlocked = new EventEmitter<void>();

  readonly EXPECTED_SERIAL = 48152342;
  readonly SESSION_DURATION_MS = 60 * 60 * 1000;
  readonly DEFAULT_SUPPORT_EMAIL = 'agent.support@hexabyte.tn';
  private readonly DIGIT_EXPOSE_MS = 450;
  private readonly STORAGE_KEY = 'hexa_admin_gate_session';

  adminImageUrl = 'assets/images/admin_dashboard.jpg';
  email = this.DEFAULT_SUPPORT_EMAIL;
  password = 'Support2026';
  showPassword = false;
  showPasswordSection = false;
  isSubmitting = false;

  serialNumber: number | null = null;
  digitSlots: DigitSlot[] = [];
  private serialBuffer = '';
  private hideTimers: ReturnType<typeof setTimeout>[] = [];

  isAccessGranted = false;
  sessionEndClock = '--:--:--';
  remainingCountdown = '00:00:00';
  private clockTimer: ReturnType<typeof setInterval> | null = null;

  isSerialSupported = typeof navigator !== 'undefined' && 'serial' in navigator;
  isSerialConnected = false;
  errorMessage = '';

  private port: any = null;
  private reader: ReadableStreamDefaultReader<string> | null = null;
  private streamClosed: Promise<void> | null = null;
  private keepReading = false;

  constructor(private authService: AuthService) {}

  ngOnInit(): void {
    this.syncSession();
    this.clockTimer = setInterval(() => this.syncSession(), 1000);
  }

  private syncSession(): void {
    const raw = sessionStorage.getItem(this.STORAGE_KEY);
    if (!raw) {
      this.resetSessionClock();
      return;
    }

    try {
      const data: GateSession = JSON.parse(raw);
      const remaining = data.expiresAt - Date.now();
      if (remaining > 0 && data.serialNumber === this.EXPECTED_SERIAL) {
        this.isAccessGranted = true;
        this.sessionEndClock = new Date(data.expiresAt).toLocaleTimeString();
        this.remainingCountdown = this.formatCountdown(remaining);
      } else {
        this.lockAccess();
      }
    } catch {
      this.lockAccess();
    }
  }

  private resetSessionClock(): void {
    this.isAccessGranted = false;
    this.sessionEndClock = '--:--:--';
    this.remainingCountdown = '00:00:00';
  }

  lockAccess(): void {
    sessionStorage.removeItem(this.STORAGE_KEY);
    this.password = '';
    this.isSubmitting = false;
    this.clearSerial();
    this.resetSessionClock();
  }

  private formatCountdown(ms: number): string {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
  }

  async connectSerial(): Promise<void> {
    if (!this.isSerialSupported || this.isSerialConnected) return;
    this.errorMessage = '';

    try {
      const port = await (navigator as any).serial.requestPort();
      await port.open({ baudRate: 9600 });
      this.port = port;
      this.isSerialConnected = true;
      this.keepReading = true;
      void this.readLoop();
    } catch (err: any) {
      this.errorMessage = err?.message || 'Erreur port série';
    }
  }

  private async readLoop(): Promise<void> {
    while (this.port?.readable && this.keepReading) {
      const decoder = new TextDecoderStream();
      this.streamClosed = this.port.readable.pipeTo(decoder.writable).catch(() => {});
      this.reader = decoder.readable.getReader();

      try {
        while (this.keepReading) {
          const { value, done } = await this.reader.read();
          if (done) break;
          if (value) {
            this.handleChunk(value);
          }
        }
      } finally {
        this.reader?.releaseLock();
        this.reader = null;
        await this.streamClosed?.catch(() => {});
        this.streamClosed = null;
      }
    }
  }

  private handleChunk(chunk: string): void {
    const digits = chunk.replace(/\D+/g, '');
    if (!digits) return;

    const prevLength = this.serialBuffer.length;
    this.serialBuffer += digits;

    if (this.serialBuffer.endsWith(String(this.EXPECTED_SERIAL))) {
      this.serialBuffer = String(this.EXPECTED_SERIAL);
    }

    const parsed = Number(this.serialBuffer);
    if (!Number.isNaN(parsed)) {
      this.serialNumber = parsed;
    }

    this.rebuildDigitSlots(prevLength);
  }

  onSerialInput(val: number | string | null): void {
    if (val === null || val === '') {
      this.clearSerial();
      return;
    }
    const prevLength = this.serialBuffer.length;
    const digits = String(val).replace(/\D+/g, '');
    this.serialBuffer = digits;
    this.serialNumber = digits ? Number(digits) : null;
    this.rebuildDigitSlots(prevLength);
  }

  private rebuildDigitSlots(previousExposedCount: number): void {
    this.clearDigitTimers();
    const chars = this.serialBuffer.split('');

    this.digitSlots = chars.map((digit, index) => {
      const shouldExpose = index >= previousExposedCount;
      if (shouldExpose) {
        const timer = setTimeout(() => {
          if (this.digitSlots[index]) {
            this.digitSlots[index].exposed = false;
          }
        }, this.DIGIT_EXPOSE_MS);
        this.hideTimers.push(timer);
      }
      return { digit, exposed: shouldExpose };
    });
  }

  private clearDigitTimers(): void {
    for (const t of this.hideTimers) {
      clearTimeout(t);
    }
    this.hideTimers = [];
  }

  clearSerial(): void {
    this.clearDigitTimers();
    this.serialNumber = null;
    this.serialBuffer = '';
    this.digitSlots = [];
  }

  validateGate(): void {
    this.errorMessage = '';

    const currentSerial = this.serialNumber;
    if (currentSerial !== this.EXPECTED_SERIAL) {
      this.errorMessage = 'Numéro série invalide.';
      return;
    }

    const loginEmail = (this.email || this.DEFAULT_SUPPORT_EMAIL).trim();
    const payload: LoginRequest = {
      email: loginEmail,
      motDePasse: this.password,
    };

    this.isSubmitting = true;

    this.authService.login(payload).subscribe({
      next: () => {
        const session: GateSession = {
          email: loginEmail,
          serialNumber: currentSerial,
          expiresAt: Date.now() + this.SESSION_DURATION_MS,
        };

        sessionStorage.setItem(this.STORAGE_KEY, JSON.stringify(session));
        this.password = '';
        this.isSubmitting = false;
        this.clearSerial();
        this.syncSession();
        this.unlocked.emit();
      },
      error: (err) => {
        this.isSubmitting = false;
        this.errorMessage = err?.error?.message || err?.message || 'Authentification refusée.';
      },
    });
  }

  async disconnectSerial(): Promise<void> {
    this.keepReading = false;
    try { await this.reader?.cancel(); } catch {}
    try { await this.streamClosed; } catch {}
    try { await this.port?.close(); } catch {}
    this.port = null;
    this.isSerialConnected = false;
  }

  ngOnDestroy(): void {
    this.clearDigitTimers();
    if (this.clockTimer) {
      clearInterval(this.clockTimer);
    }
    void this.disconnectSerial();
  }
}