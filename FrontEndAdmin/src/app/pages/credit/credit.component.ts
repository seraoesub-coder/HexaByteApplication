import { Component, OnDestroy, OnInit } from '@angular/core';
import { SessionService } from '../../services/session.service';
import { Client, ClientsService } from '../../services/clients.service';

@Component({
  selector: 'app-credit',
  templateUrl: './credit.component.html',
  styleUrls: ['./credit.component.css']
})
export class CreditsComponent implements OnInit, OnDestroy {
  clients: Client[] = [];
  selectedClientModal: Client | null = null;

  selectedMonth = ''; // Format "YYYY-MM"
  selectedGouvernorat = 'TOUS';
  searchQuery = '';

  isAccessAllowed = false;
  isLoading = false;
  errorMessage = '';

  private accessWatcher: ReturnType<typeof setInterval> | null = null;

  constructor(
    private sessionService: SessionService,
    private clientsService: ClientsService
  ) {}

  ngOnInit(): void {
    this.verifyAccessAndLoad();
    this.accessWatcher = setInterval(() => {
      const allowed = this.sessionService.hasSerialAccess();
      if (allowed !== this.isAccessAllowed) {
        this.isAccessAllowed = allowed;
        if (allowed) {
          this.loadClients();
        } else {
          this.clients = [];
          this.selectedClientModal = null;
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
    this.loadClients();
  }

  loadClients(): void {
    if (!this.sessionService.hasSerialAccess()) {
      this.isAccessAllowed = false;
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    this.clientsService.getAllClients().subscribe({
      next: (list) => {
        this.clients = list;
        this.isLoading = false;
      },
      error: (err) => {
        this.errorMessage =
          err?.error?.message || err?.message || 'Erreur lors du chargement des clients.';
        this.isLoading = false;
      }
    });
  }

  get gouvernorats(): string[] {
    const set = new Set<string>();
    for (const c of this.clients) {
      if (c.gouvernorat && c.gouvernorat.trim()) {
        set.add(c.gouvernorat.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fr'));
  }

  private toMonthKey(dateVal: Date | string | null | undefined): string {
    if (!dateVal) return '';
    const d = dateVal instanceof Date ? dateVal : new Date(dateVal);
    if (Number.isNaN(d.getTime()) || d.getTime() === 0) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }

  clearFilters(): void {
    this.selectedMonth = '';
    this.selectedGouvernorat = 'TOUS';
    this.searchQuery = '';
  }

  get filteredClients(): Client[] {
    const q = this.searchQuery.trim().toLowerCase();
    const qDigits = q.replace(/\s+/g, '').replace(/^\+216/, '');

    return this.clients.filter((client) => {
      if (this.selectedGouvernorat !== 'TOUS' && client.gouvernorat !== this.selectedGouvernorat) {
        return false;
      }

      if (this.selectedMonth) {
        const monthKey = this.toMonthKey(client.dateCreation);
        if (monthKey !== this.selectedMonth) return false;
      }

      if (!q) return true;

      const fullName = `${client.prenom} ${client.nom}`.toLowerCase();
      const rawPhone = (client.telephone || '').replace(/\s+/g, '');
      const normPhone = rawPhone.replace(/^\+216/, '');

      return (
        (client.numeroClient || '').toLowerCase().includes(q) ||
        fullName.includes(q) ||
        (client.email || '').toLowerCase().includes(q) ||
        (client.adresseInstallation || '').toLowerCase().includes(q) ||
        (client.gouvernorat || '').toLowerCase().includes(q) ||
        (qDigits.length > 0 && (rawPhone.includes(qDigits) || normPhone.includes(qDigits)))
      );
    });
  }

  openClientModal(client: Client): void {
    if (!this.sessionService.hasSerialAccess()) {
      this.isAccessAllowed = false;
      return;
    }
    this.selectedClientModal = client;
  }

  closeClientModal(): void {
    this.selectedClientModal = null;
  }

  ngOnDestroy(): void {
    if (this.accessWatcher) {
      clearInterval(this.accessWatcher);
    }
  }
}