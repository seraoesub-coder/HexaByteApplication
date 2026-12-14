import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
 
import { AuthService } from '../../../auth/auth.service';
import { ClientProfile, UpdateProfileRequest } from '../../client.model';
import { ClientService } from '../../client.service';
import { Reclamation } from '../../../reclamation/reclamation.model';
import { ReclamationService } from '../../../reclamation/reclamation.service';
import { SessionService } from '../../../core/services/session.service';
import { toApiError } from '../../../core/utils/api-error.util';

import { RendezVousService } from '../../../rendez-vous/rendez-vous.service';

import { CreateRendezVousRequest, RendezVous} from '../../../rendez-vous/rendez-vous.model';

type Statut = Reclamation['statut'];
 
@Component({
  selector: 'app-client-espace',
  templateUrl: './client-espace.component.html',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  styleUrls: ['./client-espace.component.css']
})



export class ClientEspaceComponent {

  // ----------------------------- Profil -----------------------------
  profile: ClientProfile | null = null;
  loadingProfile = true;
  profileError = '';
  profileNotice = '';
  editing = false;
  saving = false;
  form = { telephone: '', adresseInstallation: '', gouvernorat: '' };
  formErrors: Record<string, string> = {};
 
  // ----------------------------- Réclamations -----------------------------
  reclamations: Reclamation[] = [];
  totalReclamations = 0;
  loadingReclamations = true;
  reclamationsError = '';
  search = '';
  statutFiltre: '' | Statut = '';
  page = 0;
  readonly pageSize = 5;
 

  rendezVousList: any[] = [];
  totalRendezVous = 0;
  loadingRendezVous = true;
  rendezVousError: string | null = null;

  rdvFiltres: any[] = [];
  rdvPageCourante: any[] = [];
  rdvSearch = '';
  rdvStatutFiltre = '';
  showNewRdvForm = false;
  creatingRdv = false;
  createRdvError: string | null = null;
  newRdv: CreateRendezVousRequest = {
    reclamationId: undefined,
    motif: '',
  };
  rdvActionLoadingId: number | null = null;
  rdvActionMessage: string | null = null;
  rdvActionError: string | null = null;

  readonly rdvStatuts: { value: '' | RendezVous['statut']; label: string }[] = [
    { value: '', label: 'All statuses' },
    { value: 'PROPOSE', label: 'Proposed' },
    { value: 'CONFIRME', label: 'Confirmed' },
    { value: 'REALISE', label: 'Completed' },
    { value: 'ANNULE', label: 'Cancelled' },
  ];
  readonly statuts: { value: '' | Statut; label: string }[] = [
    { value: '', label: 'All statuses' },
    { value: 'OUVERTE', label: 'Open' },
    { value: 'EN_COURS_IA', label: 'In progress' },
    { value: 'RESOLUE_PAR_IA', label: 'Resolved' },
    { value: 'ESCALADEE_SUPPORT', label: 'Transferred to an advisor' },
    { value: 'CLOTUREE', label: 'Closed' },
  ];
 
  readonly gouvernorats: string[] = [
    'Ariana', 'Béja', 'Ben Arous', 'Bizerte', 'Gabès', 'Gafsa', 'Jendouba', 'Kairouan',
    'Kasserine', 'Kébili', 'Le Kef', 'Mahdia', 'La Manouba', 'Médenine', 'Monastir', 'Nabeul',
    'Sfax', 'Sidi Bouzid', 'Siliana', 'Sousse', 'Tataouine', 'Tozeur', 'Tunis', 'Zaghouan',
  ];
 
  constructor(
    private clientService: ClientService,
    private reclamationService: ReclamationService,
    private rendezVousService: RendezVousService,
    private authService: AuthService,
    public session: SessionService,
    private router: Router,
  ) {}
 
  ngOnInit(): void {
    if (!this.session.isLoggedIn()) {
      this.loadingProfile = false;      // le gabarit affiche l'invitation à se connecter
      this.loadingReclamations = false;
      return;
    }
    this.chargerProfil();
    this.chargerReclamations();
    this.chargerRendezVous();
  }
 
  // ----------------------------- Profil : lecture et modification -----------------------------
 
  private chargerProfil(): void {
    this.clientService.getProfile().subscribe({
      next: (profile) => { this.profile = profile; this.loadingProfile = false; },
      error: (err: HttpErrorResponse) => {
        this.loadingProfile = false;
        this.profileError = toApiError(err).message;
      },
    });
  }
 
  startEdit(): void {
    if (!this.profile) { return; }
    this.form = {
      telephone: this.profile.telephone ?? '',
      adresseInstallation: this.profile.adresseInstallation ?? '',
      gouvernorat: this.profile.gouvernorat ?? '',
    };
    this.formErrors = {};
    this.profileError = '';
    this.profileNotice = '';
    this.editing = true;
  }
 
  cancelEdit(): void {
    this.editing = false;
    this.formErrors = {};
  }
 
  /** PATCH /api/clients/me : on n'envoie que les champs réellement modifiés. */
  save(): void {
    if (!this.profile || this.saving) { return; }
    this.formErrors = this.valider(this.profile);
    if (Object.keys(this.formErrors).length > 0) { return; }
 
    const changes = this.champsModifies(this.profile);
    if (Object.keys(changes).length === 0) {
      this.editing = false;
      this.profileNotice = 'No changes to save.';
      return;
    }
 
    this.saving = true;
    this.profileError = '';
    this.clientService.updateProfile(changes).subscribe({
      next: (profile) => {
        this.profile = profile;
        this.saving = false;
        this.editing = false;
        this.profileNotice = 'Your information has been updated.';
      },
      error: (err: HttpErrorResponse) => {
        this.saving = false;
        this.profileError = toApiError(err).message;
      },
    });
  }
 
  /**
   * Le serveur ne contrôle pas encore le format du téléphone dans le PATCH :
   * on valide ici avant d'envoyer, pour ne jamais lui transmettre une valeur invalide.
   */
  private valider(p: ClientProfile): Record<string, string> {
    const erreurs: Record<string, string> = {};
    const tel = this.form.telephone.replace(/\s/g, '');
    const adresse = this.form.adresseInstallation.trim();
 
    if (tel === '' && p.telephone) {
      erreurs['telephone'] = 'Phone number cannot be empty.';
    } else if (tel !== '' && !/^(\+216)?[0-9]{8}$/.test(tel)) {
      erreurs['telephone'] = 'Phone number must be 8 digits (with optional +216).';
    }
    if (adresse === '' && p.adresseInstallation) {
      erreurs['adresseInstallation'] = 'Installation address cannot be empty.';
    } else if (adresse.length > 255) {
      erreurs['adresseInstallation'] = 'Address is too long (255 characters max).';
    }
    return erreurs;
  }
 
  private champsModifies(p: ClientProfile): UpdateProfileRequest {
    const tel = this.form.telephone.replace(/\s/g, '');
    const adresse = this.form.adresseInstallation.trim();
    const gouvernorat = this.form.gouvernorat;
    const changes: UpdateProfileRequest = {};
 
    if (tel !== '' && tel !== (p.telephone ?? '')) { changes.telephone = tel; }
    if (adresse !== '' && adresse !== (p.adresseInstallation ?? '')) { changes.adresseInstallation = adresse; }
    if (gouvernorat !== '' && gouvernorat !== (p.gouvernorat ?? '')) { changes.gouvernorat = gouvernorat; }
    return changes;
  }
 
  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
 
  // ----------------------------- Réclamations : recherche, filtre, pagination -----------------------------
 
  /** Le client charge ses 100 plus récentes réclamations ; la recherche et le filtre se font ici. */
  private chargerReclamations(): void {
    this.reclamationService.lister(0, 100).subscribe({
      next: (page) => {
        this.reclamations = page.content;
        this.totalReclamations = page.totalElements;
        this.loadingReclamations = false;
      },
      error: (err: HttpErrorResponse) => {
        this.loadingReclamations = false;
        this.reclamationsError = toApiError(err).message;
      },
    });
  }
 

  /** Le client charge ses 100 plus récents rendez-vous ; la recherche et le filtre se font ici. */
  private chargerRendezVous(): void {
    this.loadingRendezVous = true;
    this.rendezVousError = null;

    this.rendezVousService.lister(0, 100).subscribe({
      next: (page: any) => {
        this.rendezVousList = Array.isArray(page) ? page : (page?.content ?? []);
        this.totalRendezVous = page?.totalElements ?? this.rendezVousList.length;
        this.loadingRendezVous = false;
        this.onRdvFiltreChange();
      },
      error: (err: HttpErrorResponse) => {
        this.loadingRendezVous = false;
        this.rendezVousError = toApiError(err).message;
      },
    });
  }

  onRdvFiltreChange(): void {
    const q = (this.rdvSearch || '').toLowerCase().trim();
    this.rdvFiltres = (this.rendezVousList || []).filter((rdv) => {
      const matchStatut = !this.rdvStatutFiltre || rdv.statut === this.rdvStatutFiltre;
      const matchText =
        !q ||
        (rdv.reference || '').toLowerCase().includes(q) ||
        (rdv.adresse || '').toLowerCase().includes(q) ||
        (rdv.motif || '').toLowerCase().includes(q) ||
        (rdv.reclamationReference || '').toLowerCase().includes(q);
      return matchStatut && matchText;
    });
    this.rdvPageCourante = this.rdvFiltres;
  }

  rdvStatutLibelle(statut: RendezVous['statut']): string {
    const map: Record<RendezVous['statut'], string> = {
      PROPOSE: 'Proposed',
      CONFIRME: 'Confirmed',
      REALISE: 'Completed',
      ANNULE: 'Cancelled',
    };
    return map[statut] || statut;
  }

  rdvStatutClasse(statut: RendezVous['statut']): string {
    const map: Record<RendezVous['statut'], string> = {
      PROPOSE: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
      CONFIRME: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300',
      REALISE: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
      ANNULE: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
    };
    return map[statut] || 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300';
  }

  toggleNewRdvForm(): void {
    this.showNewRdvForm = !this.showNewRdvForm;
    this.createRdvError = null;
  }


  prendreRendezVous(): void {
    this.creatingRdv = true;
    this.createRdvError = null;

    const payload: CreateRendezVousRequest = {
      ...(this.newRdv.reclamationId ? { reclamationId: Number(this.newRdv.reclamationId) } : {}),
      ...(this.newRdv.motif?.trim() ? { motif: this.newRdv.motif.trim() } : {}),
    };

    this.rendezVousService.demander (payload).subscribe({
      next: () => {
        this.creatingRdv = false;
        this.showNewRdvForm = false;
        this.newRdv = { reclamationId: undefined, motif: '' };
        this.chargerRendezVous();
      },
      error: (err: HttpErrorResponse) => {
        this.creatingRdv = false;
        this.createRdvError = toApiError(err).message;
      },
    });
  }
  confirmerRdv(rdv: RendezVous): void {
    this.rdvActionLoadingId = rdv.id;
    this.rdvActionMessage = null;
    this.rdvActionError = null;

    this.rendezVousService.confirmer(rdv.id).subscribe({
      next: () => {
        this.rdvActionLoadingId = null;
        this.rdvActionMessage = `Appointment ${rdv.reference} confirmed.`;
        this.chargerRendezVous();
      },
      error: (err: HttpErrorResponse) => {
        this.rdvActionLoadingId = null;
        this.rdvActionError = toApiError(err).message;
      },
    });
  }

  annulerRdv(rdv: RendezVous): void {
    this.rdvActionLoadingId = rdv.id;
    this.rdvActionMessage = null;
    this.rdvActionError = null;

    this.rendezVousService.annuler(rdv.id).subscribe({
      next: () => {
        this.rdvActionLoadingId = null;
        this.rdvActionMessage = `Appointment ${rdv.reference} cancelled.`;
        this.chargerRendezVous();
      },
      error: (err: HttpErrorResponse) => {
        this.rdvActionLoadingId = null;
        this.rdvActionError = toApiError(err).message;
      },
    });
  }

  get filtrees(): Reclamation[] {
    const q = this.search.trim().toLowerCase();
    return this.reclamations.filter(r =>
      (this.statutFiltre === '' || r.statut === this.statutFiltre) &&
      (q === '' ||
        r.reference.toLowerCase().includes(q) ||
        r.categorieLibelle.toLowerCase().includes(q) ||
        r.sousCategorieLibelle.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)));
  }
 
  get pageCourante(): Reclamation[] {
    return this.filtrees.slice(this.page * this.pageSize, (this.page + 1) * this.pageSize);
  }
 
  get totalPages(): number {
    return Math.max(1, Math.ceil(this.filtrees.length / this.pageSize));
  }
 
  onFiltreChange(): void { this.page = 0; }
  pagePrecedente(): void { if (this.page > 0) { this.page--; } }
  pageSuivante(): void { if (this.page < this.totalPages - 1) { this.page++; } }
 
  statutLibelle(statut: Statut): string {
    return this.statuts.find(s => s.value === statut)?.label ?? statut;
  }
 
  statutClasse(statut: Statut): string {
    switch (statut) {
      case 'EN_COURS_IA': return 'bg-blue-100 text-blue-800';
      case 'RESOLUE_PAR_IA': return 'bg-green-100 text-green-800';
      case 'ESCALADEE_SUPPORT': return 'bg-orange-100 text-orange-800';
      default: return 'bg-gray-200 text-gray-800';
    }
  }
}
