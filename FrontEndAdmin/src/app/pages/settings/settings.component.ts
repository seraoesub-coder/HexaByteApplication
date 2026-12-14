import { Component, OnDestroy, OnInit } from '@angular/core';
import { SessionService } from '../../services/session.service';
import { Technicien, TechniciensService } from '../../services/technicians.service';

@Component({
  selector: 'app-settings',
  templateUrl: './settings.component.html',
  styleUrls: ['./settings.component.css']
})

export class SettingsComponent {

  techniciens: Technicien[] = [];
  selectedTechnicienModal: Technicien | null = null;

  selectedStatut: 'TOUS' | 'ACTIF' | 'INACTIF' = 'TOUS';
  minExperience = 0; // 0 = tous, 1..5 = niveau minimum
  searchQuery = '';

  isAccessAllowed = false;
  isLoading = false;
  errorMessage = '';

  private accessWatcher: ReturnType<typeof setInterval> | null = null;

  constructor(
    private sessionService: SessionService,
    private techniciensService: TechniciensService
  ) {}

  ngOnInit(): void {
    this.verifyAccessAndLoad();
    this.accessWatcher = setInterval(() => {
      const allowed = this.sessionService.hasSerialAccess();
      if (allowed !== this.isAccessAllowed) {
        this.isAccessAllowed = allowed;
        if (allowed) {
          this.loadTechniciens();
        } else {
          this.techniciens = [];
          this.selectedTechnicienModal = null;
        }
      }
    }, 2000);
  }

  verifyAccessAndLoad(): void {
    this.isAccessAllowed = this.sessionService.hasSerialAccess();
    if (!this.isAccessAllowed) {
      this.errorMessage = 'Accès restreint : validation série requise.';
      return;
    }
    this.loadTechniciens();
  }


   // --- Techniciens over HTTP ---
  chargerTechniciens(): void {
    this.isLoading = true;
    this.errorMessage = '';

    this.techniciensService.lister(undefined, 0, 20, 'nom,asc').subscribe({
      next: (page) => {
        this.techniciens = page.content ?? [];
        this.isLoading = false;
      },
      error: (err) => {
        this.errorMessage = err?.error?.message || 'Erreur lors du chargement des techniciens.';
        this.isLoading = false;
      },
    });
  }
  
  // --- Techniciens over HTTP ---
  loadTechniciens(): void {
    this.isLoading = true;
    this.errorMessage = '';

    this.techniciensService.lister(undefined, 0, 20, 'nom,asc').subscribe({
      next: (page) => {
        this.techniciens = page.content ?? [];
        this.isLoading = false;
      },
      error: (err) => {
        this.errorMessage = err?.error?.message || 'Erreur lors du chargement des techniciens.';
        this.isLoading = false;
      },
    });
  }


  onStatutChange(): void {
    this.loadTechniciens();
  }

  clearFilters(): void {
    this.selectedStatut = 'TOUS';
    this.minExperience = 0;
    this.searchQuery = '';
    this.loadTechniciens();
  }

  get filteredTechniciens(): Technicien[] {
    const q = this.searchQuery.trim().toLowerCase();
    const qDigits = q.replace(/\s+/g, '').replace(/^\+216/, '');

    return this.techniciens.filter((t) => {
      if (this.selectedStatut === 'ACTIF' && !t.actif) return false;
      if (this.selectedStatut === 'INACTIF' && t.actif) return false;

      if (this.minExperience > 0 && t.niveauExperience < this.minExperience) {
        return false;
      }

      if (!q) return true;

      const fullName = `${t.prenom} ${t.nom}`.toLowerCase();
      const reverseName = `${t.nom} ${t.prenom}`.toLowerCase();
      const rawPhone = (t.telephone || '').replace(/\s+/g, '');
      const normPhone = rawPhone.replace(/^\+216/, '');

      return (
        String(t.id).includes(q) ||
        fullName.includes(q) ||
        reverseName.includes(q) ||
        String(t.niveauExperience).includes(q) ||
        (qDigits.length > 0 && (rawPhone.includes(qDigits) || normPhone.includes(qDigits)))
      );
    });
  }

  openTechnicienModal(technicien: Technicien): void {
    if (!this.sessionService.hasSerialAccess()) {
      this.isAccessAllowed = false;
      return;
    }
    this.selectedTechnicienModal = technicien;
  }

  closeTechnicienModal(): void {
    this.selectedTechnicienModal = null;
  }

  ngOnDestroy(): void {
    if (this.accessWatcher) {
      clearInterval(this.accessWatcher);
    }
  }

}
