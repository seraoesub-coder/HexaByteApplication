import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { switchMap, tap } from 'rxjs';
import { ZoneSessionService } from '../../services/zone_session.service';
import {
  UiZoneStatus,
  Zone,
  ZoneStateResponse,
  ZoneStatus as BackendZoneStatus
} from '../../services/zone_session.model';

import { SessionService } from '../../core/services/session.service';
import { AuthService } from '../../auth/auth.service';
import { LoginRequest } from '../../auth/auth.model';
import { toApiError } from '../../core/utils/api-error.util';

export type { Zone };

@Component({
  selector: 'app-area',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './area.component.html',
  styleUrls: ['./area.component.css']
})
export class AreaComponent implements OnInit, OnDestroy {
  private router = inject(Router);
  private session = inject(SessionService);
  private authService = inject(AuthService);
  private zoneSessionService = inject(ZoneSessionService);

  private readonly REQUIRED_SERIAL_CHAR = 'C';
  private readonly UNLOCK_DELAY_MS = 1000;
  readonly REQUIRED_PASSWORD: string = 'hexabyte';

  selectedFilter: 'all' | UiZoneStatus = 'all';

  isModalOpen: boolean = false;
  selectedZone: Zone | null = null;

  newPseudo: string = '';
  enteredPassword: string = '';
  selectedStatus: UiZoneStatus = 'available';

  // Serial & RFID card state: false = red (waiting), true = green (acquired)
  isListeningSerial: boolean = false;
  serialAcquired: boolean = false;
  rfidRawData: string = '';

  private serialPort: any = null;
  private serialReader: ReadableStreamDefaultReader<string> | null = null;
  private unlockTimeoutId: ReturnType<typeof setTimeout> | null = null;

  Login_Fill = {
    email: 'agent.support@hexabyte.tn',
    motDePasse: 'Support2026'
  };

  loginError: boolean = false;
  isLoading: boolean = false;
  isSaving: boolean = false;
  errorMessage: string = '';

  private readonly routesParRole: Record<string, string> = {
    AGENT_SUPPORT: '/admin/area',
  };

  private readonly routeParDefaut = '/admin/area';

  zones: Zone[] = [];

  // Champs pour créer une nouvelle zone via POST /api/zone-sessions/zones
  newZoneCode: string = '';
  newZoneName: string = '';
  newZoneSerialChar: string = 'C';
  isCreatingZone: boolean = false;
  createZoneMessage: string = '';
  createZoneError: boolean = false;

  ngOnInit(): void {
    this.ensureAuthenticatedAndLoadZones();
  }

  private ensureAuthenticatedAndLoadZones(): void {
    const existingToken = this.session.getToken?.();
    if (existingToken) {
      this.loadZonesFromBackend(existingToken);
      return;
    }

    const request: LoginRequest = {
      email: this.Login_Fill.email.trim(),
      motDePasse: this.Login_Fill.motDePasse
    };

    this.isLoading = true;
    this.loginError = false;
    this.errorMessage = '';

    this.authService
      .login(request)
      .pipe(
        tap(() => {
          this.isLoading = false;
        }),
        switchMap(() => {
          const freshToken = this.session.getToken?.() ?? undefined;
          return this.zoneSessionService.listZones(freshToken);
        })
      )
      .subscribe({
        next: (backendZones: ZoneStateResponse[]) => {
          const freshToken = this.session.getToken?.() ?? undefined;
          this.applyBackendZonesAndActiveSessions(backendZones, freshToken);
        },
        error: (err: HttpErrorResponse) => {
          this.isLoading = false;
          this.loginError = true;
          this.errorMessage = err.error?.message || 'Échec de la connexion agent support.';
          this.zones = [];
        }
      });
  }

  loadZonesFromBackend(bearerToken?: string): void {
    const token = bearerToken ?? this.session.getToken?.() ?? undefined;
    this.isLoading = true;
    this.errorMessage = '';

    this.zoneSessionService.listZones(token).subscribe({
      next: (backendZones: ZoneStateResponse[]) => {
        this.isLoading = false;
        this.applyBackendZonesAndActiveSessions(backendZones, token);
      },
      error: (err: HttpErrorResponse) => {
        this.isLoading = false;
        console.error('Failed to load zones from backend:', err);
        this.errorMessage = err.error?.message || 'Impossible de charger les zones.';
        this.zones = [];
      }
    });
  }

  private applyBackendZonesAndActiveSessions(
    backendZones: ZoneStateResponse[],
    token?: string
  ): void {
    this.zones = (backendZones ?? []).map((bz) => {
      const uiStatus = this.mapBackendStatusToUi(bz.status);
      return {
        id: bz.id,
        code: bz.code,
        name: bz.name || `Zone ${bz.code}`,
        status: uiStatus,
        statusLabel: this.getStatusLabel(uiStatus),
        pseudo: bz.agentPseudo || undefined
      };
    });

    this.zoneSessionService.listActiveSessions(token).subscribe({
      next: (activeSessions) => {
        for (const s of activeSessions) {
          const match = this.zones.find(
            (z) => z.code === s.zoneCode || z.id === s.zoneId
          );
          if (match) {
            match.status = 'occupied';
            match.statusLabel = this.getStatusLabel('occupied');
            match.pseudo = s.agentPseudo;
          }
        }
      },
      error: (err) => console.warn('Could not load active zone sessions:', err)
    });
  }

  createNewZone(): void {
    if (this.isCreatingZone) return;

    const code = this.newZoneCode.trim();
    if (!code) {
      this.createZoneError = true;
      this.createZoneMessage = 'Veuillez saisir un code de zone (ex: 13).';
      return;
    }

    this.isCreatingZone = true;
    this.createZoneError = false;
    this.createZoneMessage = '';

    const token = this.session.getToken?.() ?? undefined;
    const payload = {
      code,
      name: this.newZoneName.trim() || `Zone ${code}`,
      serialChar: (this.newZoneSerialChar.trim() || 'C').slice(0, 1)
    };

    this.zoneSessionService.createZone(payload, token).subscribe({
      next: (created: ZoneStateResponse) => {
        const uiStatus = this.mapBackendStatusToUi(created.status);
        const exists = this.zones.some((z) => z.code === created.code || z.id === created.id);
        if (!exists) {
          this.zones = [
            ...this.zones,
            {
              id: created.id,
              code: created.code,
              name: created.name || `Zone ${created.code}`,
              status: uiStatus,
              statusLabel: this.getStatusLabel(uiStatus),
              pseudo: created.agentPseudo || undefined
            }
          ];
        }

        this.newZoneCode = '';
        this.newZoneName = '';
        this.isCreatingZone = false;
        this.createZoneError = false;
        this.createZoneMessage = `Zone ${created.code} créée en base.`;
      },
      error: (err: HttpErrorResponse) => {
        this.isCreatingZone = false;
        this.createZoneError = true;
        this.createZoneMessage =
          err.error?.message || 'Erreur lors de la création de la zone (code déjà existant ?).';
      }
    });
  }

  get filteredZones(): Zone[] {
    if (this.selectedFilter === 'all') return this.zones;
    return this.zones.filter((zone) => zone.status === this.selectedFilter);
  }

  async onZoneClick(zone: Zone): Promise<void> {
    if (!zone || zone.status !== 'available') {
      this.errorMessage = `Accès refusé : "${zone?.name ?? 'Zone'}" n'est pas disponible.`;
      return;
    }

    this.clearUnlockTimer();
    await this.stopSerial();

    this.selectedZone = zone;
    this.newPseudo = zone.pseudo || '';
    this.selectedStatus = zone.status;
    this.enteredPassword = '';
    this.rfidRawData = '';
    this.serialAcquired = false;
    this.errorMessage = '';
    this.isModalOpen = true;

    await this.startSerialForUnlock();
  }

  async startSerialForUnlock(): Promise<void> {
    const nav = navigator as any;
    if (!nav?.serial) {
      this.errorMessage = 'Web Serial non supporté (utilisez Chrome ou Edge).';
      return;
    }

    if (!this.selectedZone || this.selectedZone.status !== 'available') {
      this.errorMessage = 'Zone non disponible.';
      return;
    }

    try {
      this.errorMessage = '';
      this.serialAcquired = false;

      if (!this.serialPort) {
        this.serialPort = await nav.serial.requestPort();
      }

      if (!this.serialPort.readable && !this.serialPort.writable) {
        await this.serialPort.open({ baudRate: 9600 });
      }

      this.isListeningSerial = true;

      const decoder = new TextDecoderStream();
      const pipeDone = this.serialPort.readable.pipeTo(decoder.writable);
      this.serialReader = decoder.readable.getReader();

      while (this.isListeningSerial && this.serialReader) {
        const { value, done } = await this.serialReader.read();
        if (done) break;

        if (value) {
          for (const ch of value) {
            console.log(ch);

            if (ch === this.REQUIRED_SERIAL_CHAR) {
              this.rfidRawData = ch;
              this.serialAcquired = true;
              this.isListeningSerial = false;
              await this.unlockZone();
              await pipeDone.catch(() => {});
              return;
            }
          }
        }
      }
    } catch (err: any) {
      this.serialAcquired = false;
      this.isListeningSerial = false;
      this.errorMessage = err?.message || 'Erreur lors de la lecture du port série.';
    }
  }

  private async unlockZone(): Promise<void> {
    if (!this.selectedZone || this.selectedZone.status !== 'available') {
      return;
    }

    const zone = this.selectedZone;
    const finalName = this.newPseudo.trim() || `Opérateur_${this.rfidRawData || 'RFID'}`;
    const token = this.session.getToken?.() ?? undefined;
    const zoneCode = String(zone.code ?? zone.id);

    localStorage.setItem('hexabyte_active_zone_code', zoneCode);
    localStorage.setItem('hexabyte_active_zone_id', String(zone.id ?? zoneCode));
    localStorage.setItem('hexabyte_active_agent_name', finalName);

    zone.pseudo = finalName;
    zone.status = 'occupied';
    zone.statusLabel = this.getStatusLabel('occupied');

    this.zoneSessionService
      .updateZoneStatus(
        zoneCode,
        {
          status: 'occupied',
          agentPseudo: finalName,
          token,
          reason: 'rfid_unlock'
        },
        token
      )
      .subscribe({
        next: () => {},
        error: (err: HttpErrorResponse) => console.warn('Backend RFID status PATCH warning:', err)
      });

    this.clearUnlockTimer();

    this.unlockTimeoutId = setTimeout(async () => {
      this.unlockTimeoutId = null;
      await this.closeModal();
      this.router.navigate(['/admin/zone'], {
        queryParams: { zoneCode, agent: finalName }
      });
    }, this.UNLOCK_DELAY_MS);
  }

  async closeModal(): Promise<void> {
    this.clearUnlockTimer();
    await this.stopSerial();
    this.isModalOpen = false;
    this.selectedZone = null;
    this.errorMessage = '';
  }

  async stopSerial(): Promise<void> {
    this.isListeningSerial = false;

    try {
      if (this.serialReader) {
        await this.serialReader.cancel();
        this.serialReader = null;
      }
    } catch {
      // Ignore reader cancel errors
    }

    try {
      if (this.serialPort) {
        await this.serialPort.close();
        this.serialPort = null;
      }
    } catch {
      // Ignore port close errors
    }
  }

  private clearUnlockTimer(): void {
    if (this.unlockTimeoutId) {
      clearTimeout(this.unlockTimeoutId);
      this.unlockTimeoutId = null;
    }
  }

  saveZoneProfile(): void {
    if (this.isSaving) return;

    if (this.enteredPassword !== this.REQUIRED_PASSWORD) {
      this.errorMessage = 'Mot de passe incorrect (Indice: hexabyte)';
      return;
    }

    if (!this.selectedZone) return;

    this.isSaving = true;
    this.errorMessage = '';

    const zone = this.selectedZone;
    const trimmedPseudo = this.newPseudo.trim();
    const token = this.session.getToken?.() ?? undefined;

    if (trimmedPseudo !== '') {
      this.zoneSessionService
        .openSession(zone.code, { agentPseudo: trimmedPseudo, token }, token)
        .subscribe({
          next: () => {
            zone.pseudo = trimmedPseudo;
            zone.status = 'occupied';
            zone.statusLabel = this.getStatusLabel('occupied');
            void this.finishSaveAndNavigate();
          },
          error: (err: HttpErrorResponse) => {
            this.isSaving = false;
            this.errorMessage =
              err.error?.message || 'Erreur lors de l’ouverture de la session zone.';
          }
        });
      return;
    }

    const backendNextStatus: BackendZoneStatus =
      this.selectedStatus === 'maintenance' ? 'in_maintenance' : this.selectedStatus;

    if (backendNextStatus === 'occupied') {
      this.zoneSessionService
        .closeSession(zone.code, { reason: 'pseudo_cleared', nextZoneStatus: 'available' }, token)
        .subscribe({
          next: () => {
            zone.pseudo = undefined;
            zone.status = 'available';
            zone.statusLabel = this.getStatusLabel('available');
            void this.finishSaveAndNavigate();
          },
          error: (err: HttpErrorResponse) => {
            this.isSaving = false;
            this.errorMessage =
              err.error?.message || 'Erreur lors de la mise à jour de la zone.';
          }
        });
      return;
    }

    this.zoneSessionService
      .updateZoneStatus(
        zone.code,
        {
          status: backendNextStatus,
          agentPseudo: undefined,
          token,
          reason: `ui_status_${backendNextStatus}`
        },
        token
      )
      .subscribe({
        next: () => {
          zone.pseudo = undefined;
          zone.status = this.selectedStatus;
          zone.statusLabel = this.getStatusLabel(this.selectedStatus);
          void this.finishSaveAndNavigate();
        },
        error: (err: HttpErrorResponse) => {
          this.isSaving = false;
          this.errorMessage =
            err.error?.message || 'Erreur lors du changement de statut.';
        }
      });
  }

  private async finishSaveAndNavigate(): Promise<void> {
    this.isSaving = false;
    await this.closeModal();
    this.router.navigate(['/admin/zone']);
  }

  private mapBackendStatusToUi(status: BackendZoneStatus): UiZoneStatus {
    return status === 'in_maintenance' ? 'maintenance' : status;
  }

  private getStatusLabel(status: UiZoneStatus): string {
    switch (status) {
      case 'available':
        return 'Disponible';
      case 'occupied':
        return 'Occupé';
      case 'maintenance':
        return 'En maintenance';
      case 'closed':
        return 'Fermé (Admin)';
    }
  }

  ngOnDestroy(): void {
    this.clearUnlockTimer();
    void this.stopSerial();
  }

  authentification() {
    if (this.isLoading) return;

    this.isLoading = true;
    this.loginError = false;
    this.errorMessage = '';

    const request: LoginRequest = {
      email: this.Login_Fill.email.trim(),
      motDePasse: this.Login_Fill.motDePasse
    };

    this.authService.login(request).subscribe({
      next: (response) => {
        this.isLoading = false;
        const targetRoute = this.routesParRole[response.role] ?? this.routeParDefaut;
        this.router.navigate([targetRoute]);
      },
      error: (err: HttpErrorResponse) => {
        this.isLoading = false;
        this.loginError = true;

        if (err.status === 401) {
          this.errorMessage = 'Incorrect email or password.';
        } else if (err.status === 403) {
          this.errorMessage = 'This account is disabled. Please contact support.';
        } else {
          this.errorMessage = toApiError(err).message;
        }

        this.Login_Fill.motDePasse = '';
      }
    });
  }

    private persistActiveZoneContext(zone: Zone, agentLabel: string): void {
    const code = String(zone.code ?? zone.id ?? '');
    if (code) {
      localStorage.setItem('hexabyte_active_zone_code', code);
      localStorage.setItem('hexabyte_active_zone_id', String(zone.id ?? code));
    }
    if (agentLabel) {
      localStorage.setItem('hexabyte_active_agent_name', agentLabel);
    }
  }

  private navigateToZoneWorkspace(zone: Zone, agentLabel: string): void {
    const code = String(zone.code ?? zone.id ?? '');
    this.persistActiveZoneContext(zone, agentLabel);
    this.router.navigate(['/admin/zone'], {
      queryParams: {
        ...(code ? { zoneCode: code } : {}),
        ...(agentLabel ? { agent: agentLabel } : {})
      }
    });
  }
}