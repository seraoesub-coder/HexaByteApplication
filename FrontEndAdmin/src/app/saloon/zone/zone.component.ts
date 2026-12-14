import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { finalize } from 'rxjs';
import { ReclamationService } from '../../services/reclamation.service';
import { CarnetEntree, SupportReclamationResponse } from '../../services/reclamation.model';
import { SessionService } from '../../core/services/session.service';
import { ZoneSessionService } from '../../services/zone_session.service';

export interface NotificationItem {
  id: number;
  message: string;
  time: string;
  unread: boolean;
}

@Component({
  selector: 'app-zone',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './zone.component.html',
  styleUrls: ['./zone.component.css']
})
export class ZoneComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private session = inject(SessionService);
  private zoneSessionService = inject(ZoneSessionService);
  private reclamationService = inject(ReclamationService);

  agentName: string = 'Agent Support';
  agentRole: string = 'Agent Support Senior';
  activeZoneCode: string | null = null;
  isLoggingOut: boolean = false;

  currentTimeFormatted: string = '';
  private clockInterval: any;

  isReclamationModalOpen: boolean = false;
  selectedReclamationDetails: any | null = null;

  showNotifications: boolean = false;
  notifications: NotificationItem[] = [
    { id: 1, message: 'Nouvelle réclamation urgente (Fibre Optique)', time: 'Il y a 5 min', unread: true },
    { id: 2, message: 'Technicien assigné à la Zone #04', time: 'Il y a 20 min', unread: true }
  ];

  searchTerm: string = '';
  selectedStatusFilter: string = 'TOUS';

  loading: boolean = false;
  errorMessage: string = '';

  isClientModalOpen: boolean = false;
  selectedClient: any | null = null;
  selectedReclamationRef: string = '';

  messagesConversation: any[] = [];
  reponseClientTexte: string = '';
  carnetEntrees: CarnetEntree[] = [];
  chargementCarnet = false;
  isConversationOpen: boolean = false;

  reclamations: SupportReclamationResponse[] = [];
  isLoading = true;

  messagesList: any[] = [];
  reponseMessage: string = '';
  carnetNote: string = '';
  isClotureConfirmed: boolean = false;

  rendezVousList: any[] = [];
  selectedRendezVousId: number | null = null;
  rendezVousRealise: boolean = false;
  carnetSupportNote = '';

  motifRealisation = '';
  motifCloture = '';

  ngOnInit(): void {
    this.loadAgentIdentity();
    this.loadReclamations();
    this.startClock();
    this.chargerRendezVous();
  }

  ngOnDestroy(): void {
    if (this.clockInterval) {
      clearInterval(this.clockInterval);
    }
  }

  private loadAgentIdentity(): void {
    const queryAgent = this.route.snapshot.queryParamMap.get('agent');
    const storedAgent = localStorage.getItem('hexabyte_active_agent_name');

    const s = this.session as any;
    const user =
      s.getUser?.() ??
      s.getCurrentUser?.() ??
      s.user ??
      s.currentUser ??
      this.readStoredUser();

    const sessionAgent =
      user?.fullName ||
      user?.nomComplet ||
      user?.name ||
      [user?.prenom, user?.nom].filter(Boolean).join(' ') ||
      user?.pseudo ||
      user?.username ||
      s.getPseudo?.() ||
      user?.email ||
      s.getEmail?.();

    const resolvedName = queryAgent || storedAgent || sessionAgent;
    if (resolvedName) {
      this.agentName = String(resolvedName);
    }

    this.activeZoneCode =
      this.route.snapshot.queryParamMap.get('zoneCode') ||
      this.route.snapshot.paramMap.get('zoneCode') ||
      localStorage.getItem('hexabyte_active_zone_code') ||
      localStorage.getItem('hexabyte_active_zone_id');

    const token = s.getToken?.() ?? undefined;
    this.zoneSessionService.listActiveSessions(token).subscribe({
      next: (sessions: any[]) => {
        const match = this.activeZoneCode
          ? sessions.find((item) => String(item.zoneCode ?? item.code ?? item.zoneId) === String(this.activeZoneCode))
          : sessions.find((item) => !resolvedName || item.agentPseudo === resolvedName);

        if (match) {
          this.activeZoneCode = String(match.zoneCode ?? match.code ?? match.zoneId ?? this.activeZoneCode);
          if (!queryAgent && !storedAgent && match.agentPseudo) {
            this.agentName = match.agentPseudo;
          }
        }
      },
      error: (err) => console.warn('Could not load active zone sessions:', err)
    });
  }

  private readStoredUser(): any {
    try {
      for (const key of ['user', 'currentUser', 'auth_user', 'hexabyte_user']) {
        const raw = localStorage.getItem(key) || sessionStorage.getItem(key);
        if (raw) {
          return JSON.parse(raw);
        }
      }
    } catch {
      // Ignore storage parse errors
    }
    return null;
  }

  logoutAndReleaseZone(): void {
    if (this.isLoggingOut) return;
    this.isLoggingOut = true;

    const s = this.session as any;
    const token = s.getToken?.() ?? undefined;
    const zoneCode =
      this.activeZoneCode ||
      this.route.snapshot.queryParamMap.get('zoneCode') ||
      this.route.snapshot.paramMap.get('zoneCode') ||
      localStorage.getItem('hexabyte_active_zone_code') ||
      localStorage.getItem('hexabyte_active_zone_id') ||
      '2';

    console.log('logoutAndReleaseZone ->', { zoneCode, hasToken: Boolean(token) });

    const finishLogout = () => {
      localStorage.removeItem('hexabyte_active_zone_code');
      localStorage.removeItem('hexabyte_active_zone_id');
      localStorage.removeItem('hexabyte_active_agent_name');
      s.clear?.();
      this.router.navigate(['/admin/area']);
    };

    this.zoneSessionService
      .updateZoneStatus(
        zoneCode,
        {
          status: 'available',
          agentPseudo: undefined,
          token,
          reason: 'agent_logout'
        },
        token
      )
      .pipe(finalize(() => (this.isLoggingOut = false)))
      .subscribe({
        next: (res) => {
          console.log('PATCH status success:', res);
          finishLogout();
        },
        error: (err) => {
          console.error('PATCH status error:', err);
          finishLogout();
        }
      });
  }

  loadReclamations(): void {
    this.isLoading = true;
    this.errorMessage = '';

    this.reclamationService.getReclamations().subscribe({
      next: (data: any) => {
        if (Array.isArray(data)) {
          this.reclamations = data;
        } else if (data && Array.isArray(data.content)) {
          this.reclamations = data.content;
        } else {
          this.reclamations = [];
        }

        this.isLoading = false;
      },
      error: (err) => {
        console.error('Erreur lors du chargement des réclamations :', err);
        this.errorMessage = 'Impossible de charger les réclamations.';
        this.isLoading = false;
        this.reclamations = [];
      }
    });
  }

  openClientDetails(client: any, reference: string): void {
    this.selectedClient = client;
    this.selectedReclamationRef = reference;
    this.isClientModalOpen = true;
  }

  closeClientModal(): void {
    this.isClientModalOpen = false;
    this.selectedClient = null;
  }

  private startClock(): void {
    this.updateClock();
    this.clockInterval = setInterval(() => this.updateClock(), 1000);
  }

  private updateClock(): void {
    const now = new Date();
    let hours = now.getHours();
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';

    hours = hours % 12;
    hours = hours ? hours : 12;
    this.currentTimeFormatted = `${String(hours).padStart(2, '0')}:${minutes}:${seconds} ${ampm}`;
  }

  closeReclamationDetails(): void {
    this.isReclamationModalOpen = false;
    this.selectedReclamationDetails = null;
  }

  changerPriorite(reclamationId: number, nouvellePriorite: string): void {
    this.reclamationService.updatePriorite(reclamationId, nouvellePriorite).subscribe({
      next: (response) => {
        console.log('Priorité mise à jour avec succès', response);
        if (this.selectedReclamationDetails && this.selectedReclamationDetails.reclamation) {
          this.selectedReclamationDetails.reclamation.priorite = nouvellePriorite;
        }
        this.loadReclamations();
      },
      error: (err) => {
        console.error('Erreur lors de la mise à jour de la priorité :', err);
        alert('Impossible de mettre à jour la priorité.');
      }
    });
  }

  openReclamationDetails(item: any): void {
    this.selectedReclamationDetails = item;
    this.isReclamationModalOpen = true;
    this.reponseClientTexte = '';
    this.isConversationOpen = false;

    const recId = item.reclamation?.id;
    if (recId) {
      this.chargerMessages(recId);
    }
  }

  chargerMessages(reclamationId: number): void {
    this.reclamationService.getMessages(reclamationId).subscribe({
      next: (messages) => {
        this.messagesConversation = messages || [];
      },
      error: (err) => {
        console.error('Erreur lors du chargement des messages :', err);
        this.messagesConversation = [];
      }
    });
  }

  envoyerReponseClient(reclamationId: number): void {
    if (!this.reponseClientTexte.trim()) return;

    this.reclamationService.repondreClient(reclamationId, this.reponseClientTexte).subscribe({
      next: () => {
        alert('Réponse envoyée avec succès au client !');
        this.reponseClientTexte = '';
        this.chargerMessages(reclamationId);
      },
      error: (err) => {
        console.error("Erreur lors de l'envoi de la réponse :", err);
      }
    });
  }

  chargerCarnet(reclamationId: number): void {
    this.chargementCarnet = true;
    this.reclamationService.getCarnetReclamation(reclamationId).subscribe({
      next: (entrees) => {
        this.carnetEntrees = Array.isArray(entrees) ? entrees : [];
        this.chargementCarnet = false;
      },
      error: (err) => {
        console.error('Erreur lors du chargement du carnet :', err);
        this.carnetEntrees = [];
        this.chargementCarnet = false;
      }
    });
  }

  loadMessages(reclamationId: number): void {
    this.reclamationService.getMessages(reclamationId).subscribe({
      next: (messages) => {
        this.messagesList = messages;
      },
      error: (err) => {
        console.error('Erreur chargement messages :', err);
        this.messagesList = [];
      }
    });
  }

  sauvegarderCarnet(reclamationId: number | undefined): void {
    const contenu = this.carnetNote?.trim();
    if (!reclamationId || !contenu) return;

    this.reclamationService.ajouterNoteCarnet(reclamationId, contenu).subscribe({
      next: () => {
        this.carnetNote = '';
        this.chargerCarnet(reclamationId);
      },
      error: (err) => {
        console.error('Erreur lors de l’enregistrement dans le carnet :', err);
      }
    });
  }

  envoyerReponse(reclamationId: number): void {
    if (!this.reponseMessage.trim()) return;

    this.reclamationService.repondreClient(reclamationId, this.reponseMessage).subscribe({
      next: () => {
        alert('Réponse envoyée avec succès au client !');
        this.reponseMessage = '';
        this.loadMessages(reclamationId);
      },
      error: (err) => {
        console.error("Erreur lors de l'envoi de la réponse :", err);
      }
    });
  }

  get supportNotifications(): any[] {
    if (!Array.isArray(this.reclamations)) return [];

    return this.reclamations
      .filter((item) => item.reclamation?.statut === 'ESCALADEE_SUPPORT')
      .map((item, index) => ({
        id: item.reclamation.id || index,
        message: `Réclamation ${item.reclamation.reference} escaladée (${item.client?.nom || 'Client'})`,
        time: 'Action requise',
        unread: true
      }));
  }

  get unreadNotificationsCount(): number {
    return this.supportNotifications.filter((n) => n.unread).length;
  }

  markAllAsRead(): void {
    this.notifications.forEach((n) => (n.unread = false));
  }

  get filteredItems(): SupportReclamationResponse[] {
    if (!Array.isArray(this.reclamations)) {
      return [];
    }

    return this.reclamations.filter((item: SupportReclamationResponse) => {
      const search = this.searchTerm ? this.searchTerm.toLowerCase() : '';

      const nom = item.client?.nom || '';
      const prenom = item.client?.prenom || '';
      const numClient = item.client?.numeroClient || '';

      const categorieCode = item.reclamation?.categorieCode || '';
      const reference = item.reclamation?.reference || '';
      const sousCat = item.reclamation?.sousCategorieLibelle || '';
      const description = item.reclamation?.description || '';

      const matchesSearch =
        nom.toLowerCase().includes(search) ||
        prenom.toLowerCase().includes(search) ||
        numClient.toLowerCase().includes(search) ||
        categorieCode.toLowerCase().includes(search) ||
        reference.toLowerCase().includes(search) ||
        sousCat.toLowerCase().includes(search) ||
        description.toLowerCase().includes(search);

      const matchesStatus =
        this.selectedStatusFilter === 'TOUS' ||
        !this.selectedStatusFilter ||
        item.reclamation?.statut === this.selectedStatusFilter;

      return matchesSearch && matchesStatus;
    });
  }

  chargerRendezVous(): void {
    this.reclamationService.getRendezVous(0, 20).subscribe({
      next: (pageData) => {
        console.log('GET /api/rendez-vous response:', pageData);
        this.rendezVousList = Array.isArray(pageData?.content) ? pageData.content : [];
        console.log('Rendez-vous chargés :', this.rendezVousList);
      },
      error: (err) => {
        console.error('Error on GET /api/rendez-vous:', err);
        this.rendezVousList = [];
      }
    });
  }

  marquerRendezVousRealise(): void {
    if (!this.selectedRendezVousId) {
      alert('Veuillez sélectionner un rendez-vous valide.');
      return;
    }

    this.reclamationService.confirmerRealisationRendezVous(this.selectedRendezVousId).subscribe({
      next: () => {
        this.rendezVousRealise = true;
        const rdv = this.rendezVousList.find((r) => r.id === this.selectedRendezVousId);

        if (rdv) {
          rdv.statut = 'REALISE';
        }
        alert(`Rendez-vous #${this.selectedRendezVousId} marqué comme réalisé !`);
      },
      error: (err) => {
        console.error('Erreur confirmation réalisation RDV :', err);
        alert('Impossible de confirmer la réalisation du rendez-vous.');
      }
    });
  }

  confirmerCloture(reclamationId: number | undefined): void {
    const motif = this.motifCloture?.trim();
    if (!reclamationId || !motif) return;

    this.reclamationService.cloturerReclamation(reclamationId, motif).subscribe({
      next: (updated) => {
        this.motifCloture = '';
        if (this.selectedReclamationDetails?.reclamation) {
          this.selectedReclamationDetails.reclamation.statut = updated?.statut ?? 'CLOTUREE';
        }
      },
      error: (err) => {
        console.error('Erreur lors de la clôture de la réclamation :', err);
      }
    });
  }
}