// src/app/components/status/status.component.ts
import { Component, OnDestroy, OnInit } from '@angular/core';
import { SessionService } from '../../services/session.service'; // ajuste le chemin selon ton projet
import { ReclamationService } from '../../services/reclamation.service'; // ajuste le chemin selon ton projet

export type ReclamationStatut =
  | 'OUVERTE'
  | 'EN_COURS_IA'
  | 'RESOLUE_PAR_IA'
  | 'ESCALADEE_SUPPORT'
  | 'CLOTUREE';

export interface SupportReclamationResponse {
  client: {
    clientId?: number;
    numeroClient?: string;
    nom: string;
    prenom: string;
    telephone?: string;
    email?: string;
    adresseInstallation?: string;
  };
  reclamation: {
    id: number;
    reference: string;
    statut: string;
    priorite: string;
    description: string;
    categorieCode: string;
    categorieLibelle: string;
    sousCategorieLibelle: string;
    dateCreation: string;
  };
}

@Component({
  selector: 'app-status',
  standalone: false,
  templateUrl: './status.component.html'
})
export class StatusComponent implements OnInit, OnDestroy {
 readonly statuts: ReclamationStatut[] = [
    'OUVERTE',
    'EN_COURS_IA',
    'RESOLUE_PAR_IA',
    'ESCALADEE_SUPPORT',
    'CLOTUREE'
  ];

  selectedStatut: 'TOUS' | ReclamationStatut = 'TOUS';
  selectedMonth = ''; // Format attendu par <input type="month"> : "YYYY-MM"
  searchQuery = '';

  items: SupportReclamationResponse[] = [];
  selectedRowModal: SupportReclamationResponse | null = null;

  isAccessAllowed = false;
  isLoading = false;
  errorMessage = '';

  private accessWatcher: ReturnType<typeof setInterval> | null = null;

  constructor(
    private sessionService: SessionService,
    private reclamationService: ReclamationService
  ) {}

  ngOnInit(): void {
    this.verifyAccessAndLoad();
    this.accessWatcher = setInterval(() => {
      const allowed = this.sessionService.hasSerialAccess();
      if (allowed !== this.isAccessAllowed) {
        this.isAccessAllowed = allowed;
        if (allowed) {
          this.loadReclamations();
        } else {
          this.items = [];
          this.selectedRowModal = null;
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
    this.loadReclamations();
  }

  loadReclamations(): void {
    if (!this.sessionService.hasSerialAccess()) {
      this.isAccessAllowed = false;
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    this.reclamationService.getReclamations().subscribe({
      next: (rawData: any) => {
        const list = Array.isArray(rawData)
          ? rawData
          : Array.isArray(rawData?.content)
            ? rawData.content
            : [];

        this.items = list.map((entry: any) => this.normalizeItem(entry));
        this.isLoading = false;
      },
      error: (err: any) => {
        this.errorMessage =
          err?.error?.message || err?.message || 'Erreur lors du chargement des réclamations.';
        this.isLoading = false;
      }
    });
  }

  private normalizeItem(entry: any): SupportReclamationResponse {
    if (entry?.reclamation && entry?.client) {
      return entry as SupportReclamationResponse;
    }

    return {
      client: {
        clientId: entry?.clientId ?? entry?.client?.clientId,
        numeroClient: entry?.numeroClient ?? entry?.client?.numeroClient ?? '—',
        nom: entry?.nom ?? entry?.clientNom ?? entry?.client?.nom ?? 'Client',
        prenom: entry?.prenom ?? entry?.clientPrenom ?? entry?.client?.prenom ?? '',
        telephone: entry?.telephone ?? entry?.client?.telephone ?? '—',
        email: entry?.email ?? entry?.client?.email ?? '—',
        adresseInstallation: entry?.adresseInstallation ?? entry?.client?.adresseInstallation ?? '—'
      },
      reclamation: {
        id: entry?.id ?? 0,
        reference: entry?.reference ?? `REC-${entry?.id ?? ''}`,
        statut: entry?.statut ?? 'OUVERTE',
        priorite: entry?.priorite ?? 'NORMALE',
        description: entry?.description ?? '',
        categorieCode: entry?.categorieCode ?? '',
        categorieLibelle: entry?.categorieLibelle ?? '—',
        sousCategorieLibelle: entry?.sousCategorieLibelle ?? '—',
        dateCreation: entry?.dateCreation ?? ''
      }
    };
  }

  private extractMonthKey(dateStr?: string): string {
    if (!dateStr) return '';
    // Gère les formats ISO ("2026-12-13T10:20:30" ou "2026-12-13") et "DD/MM/YYYY"
    const isoMatch = /^(\d{4}-\d{2})/.exec(dateStr.trim());
    if (isoMatch) {
      return isoMatch[1];
    }
    const frMatch = /^\d{2}\/(\d{2})\/(\d{4})/.exec(dateStr.trim());
    if (frMatch) {
      return `${frMatch[2]}-${frMatch[1]}`;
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

  get filteredItems(): SupportReclamationResponse[] {
    const q = this.searchQuery.trim().toLowerCase();

    return this.items.filter((item) => {
      const matchesStatut =
        this.selectedStatut === 'TOUS' || item.reclamation.statut === this.selectedStatut;
      if (!matchesStatut) return false;

      if (this.selectedMonth) {
        const itemMonth = this.extractMonthKey(item.reclamation.dateCreation);
        if (itemMonth !== this.selectedMonth) return false;
      }

      if (!q) return true;

      const fullClientName = `${item.client.prenom} ${item.client.nom}`.toLowerCase();
      return (
        item.reclamation.reference.toLowerCase().includes(q) ||
        fullClientName.includes(q) ||
        (item.client.numeroClient || '').toLowerCase().includes(q) ||
        item.reclamation.categorieLibelle.toLowerCase().includes(q) ||
        item.reclamation.sousCategorieLibelle.toLowerCase().includes(q) ||
        item.reclamation.description.toLowerCase().includes(q)
      );
    });
  }

  openDetailsModal(item: SupportReclamationResponse): void {
    if (!this.sessionService.hasSerialAccess()) {
      this.isAccessAllowed = false;
      return;
    }
    this.selectedRowModal = item;
  }

  closeDetailsModal(): void {
    this.selectedRowModal = null;
  }

  ngOnDestroy(): void {
    if (this.accessWatcher) {
      clearInterval(this.accessWatcher);
    }
  }
}