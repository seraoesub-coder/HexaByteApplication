import { Component } from '@angular/core';
import { OnDestroy, OnInit } from '@angular/core';
import { SessionService } from '../../services/session.service';
import { RendezVousService } from '../../services/rendezvous.service'; // ajuste si le dossier services est ailleurs


export type RendezVousStatut = 'PROPOSE' | 'CONFIRME' | 'ANNULE' | 'REALISE';


export interface Technicien {
  id?: number;
  nom?: string;
  prenom?: string;
  telephone?: string;
  email?: string;
  specialite?: string;
  niveauExperience?: string;
}

export interface RendezVous {
  id: number;
  reference: string;            // ex. "RDV-2026-000001"
  statut: RendezVousStatut | string;
  dateHeure: string;            // ISO 8601
  dureeMinutes: number;
  adresse: string;              // reprise automatiquement du profil du client
  motif: string | null;
  prix: number | null;          // en euros, null si non encore fixé
  reclamationReference: string | null;
  technicien: Technicien | null;
  dateCreation: string;
  dateConfirmation: string | null;
}

@Component({
  selector: 'app-archive',
  templateUrl: './archive.component.html',
  styleUrls: ['./archive.component.css']
})
export class ArchiveComponent implements OnInit, OnDestroy {

readonly statuts: RendezVousStatut[] = ['PROPOSE', 'CONFIRME', 'ANNULE', 'REALISE'];

  selectedStatut: 'TOUS' | RendezVousStatut = 'TOUS';
  selectedMonth = ''; // Format "YYYY-MM"
  searchQuery = '';

  rendezVousList: RendezVous[] = [];
  selectedRdvModal: RendezVous | null = null;

  isAccessAllowed = false;
  isLoading = false;
  errorMessage = '';

  showTechnicienDetails = false;

  private accessWatcher: ReturnType<typeof setInterval> | null = null;

  constructor(
    private sessionService: SessionService,
    private rendezVousService: RendezVousService
  ) {}

  ngOnInit(): void {
    this.verifyAccessAndLoad();
    this.accessWatcher = setInterval(() => {
      const allowed = this.sessionService.hasSerialAccess();
      if (allowed !== this.isAccessAllowed) {
        this.isAccessAllowed = allowed;
        if (allowed) {
          this.loadArchives();
        } else {
          this.rendezVousList = [];
          this.selectedRdvModal = null;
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
    this.loadArchives();
  }

  loadArchives(page = 0, size = 50): void {
    if (!this.sessionService.hasSerialAccess()) {
      this.isAccessAllowed = false;
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    this.rendezVousService.lister(page, size).subscribe({
      next: (response: any) => {
        const list = Array.isArray(response)
          ? response
          : Array.isArray(response?.content)
            ? response.content
            : [];

        this.rendezVousList = list as RendezVous[];
        this.isLoading = false;
      },
      error: (err: any) => {
        this.errorMessage =
          err?.error?.message || err?.message || 'Erreur lors du chargement des archives de rendez-vous.';
        this.isLoading = false;
      }
    });
  }

  private extractMonthKey(dateStr?: string | null): string {
    if (!dateStr) return '';
    const isoMatch = /^(\d{4}-\d{2})/.exec(dateStr.trim());
    if (isoMatch) {
      return isoMatch[1];
    }
    const parsed = new Date(dateStr);
    if (!Number.isNaN(parsed.getTime())) {
      const y = parsed.getFullYear();
      const m = String(parsed.getMonth() + 1).padStart(2, '0');
      return `${y}-${m}`;
    }
    return '';
  }


  clearFilters(): void {
    this.selectedStatut = 'TOUS';
    this.selectedMonth = '';
    this.searchQuery = '';
  }

  get filteredRendezVous(): RendezVous[] {
    const q = this.searchQuery.trim().toLowerCase();

    return this.rendezVousList.filter((rdv) => {
      const matchesStatut = this.selectedStatut === 'TOUS' || rdv.statut === this.selectedStatut;
      if (!matchesStatut) return false;

      if (this.selectedMonth) {
        const rdvMonth =
          this.extractMonthKey(rdv.dateHeure) || this.extractMonthKey(rdv.dateCreation);
        if (rdvMonth !== this.selectedMonth) return false;
      }

      if (!q) return true;

      const techText = this.formatTechnicien(rdv.technicien).toLowerCase();
      return (
        (rdv.reference || '').toLowerCase().includes(q) ||
        (rdv.adresse || '').toLowerCase().includes(q) ||
        (rdv.motif || '').toLowerCase().includes(q) ||
        (rdv.reclamationReference || '').toLowerCase().includes(q) ||
        techText.includes(q)
      );
    });
  }

  formatTechnicien(tech: Technicien | null): string {
    if (!tech) return 'Non affecté';
    const fullName = [tech.prenom, tech.nom].filter(Boolean).join(' ').trim();
    return fullName || 'Technicien affecté';
  }

  toggleTechnicienDetails(): void {
    this.showTechnicienDetails = !this.showTechnicienDetails;
  }

  openRdvModal(rdv: RendezVous): void {
    if (!this.sessionService.hasSerialAccess()) {
      this.isAccessAllowed = false;
      return;
    }
    this.selectedRdvModal = rdv;
    this.showTechnicienDetails = Boolean(rdv.technicien);
  }

  closeRdvModal(): void {
    this.selectedRdvModal = null;
    this.showTechnicienDetails = false;
  }


  ngOnDestroy(): void {
    if (this.accessWatcher) {
      clearInterval(this.accessWatcher);
    }
  }
}
