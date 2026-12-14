import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../environments/environment'; // adapte selon le chemin de ton environment

export interface Client {
  clientId: number;
  numeroClient: string;
  nom: string;
  prenom: string;
  telephone: string;
  email: string;
  adresseInstallation: string;
  gouvernorat: string;
  dateCreation: Date;
}

@Injectable({
  providedIn: 'root'
})
export class ClientsService {
  private readonly baseUrl = `${environment.apiUrl ?? 'http://localhost:8080/api'}/support/clients`;

  constructor(private http: HttpClient) {}

  getAllClients(search?: string): Observable<Client[]> {
    let params = new HttpParams();
    if (search && search.trim()) {
      params = params.set('search', search.trim());
    }

    return this.http.get<any[]>(this.baseUrl, { params }).pipe(
      map((rows) => (Array.isArray(rows) ? rows.map((row) => this.mapClient(row)) : []))
    );
  }

  getClientById(clientId: number): Observable<Client> {
    return this.http.get<any>(`${this.baseUrl}/${clientId}`).pipe(
      map((row) => this.mapClient(row))
    );
  }

  getClientByNumero(numeroClient: string): Observable<Client> {
    const cleanNumero = encodeURIComponent(numeroClient.trim().toUpperCase());
    return this.http.get<any>(`${this.baseUrl}/numero/${cleanNumero}`).pipe(
      map((row) => this.mapClient(row))
    );
  }

  getClientsByTelephone(telephone: string): Observable<Client[]> {
    const cleanPhone = encodeURIComponent(telephone.trim());
    return this.http.get<any[]>(`${this.baseUrl}/telephone/${cleanPhone}`).pipe(
      map((rows) => (Array.isArray(rows) ? rows.map((row) => this.mapClient(row)) : []))
    );
  }

  private mapClient(raw: any): Client {
    return {
      clientId: Number(raw?.clientId ?? raw?.id ?? 0),
      numeroClient: raw?.numeroClient ?? '',
      nom: raw?.nom ?? '',
      prenom: raw?.prenom ?? '',
      telephone: raw?.telephone ?? '',
      email: raw?.email ?? '',
      adresseInstallation: raw?.adresseInstallation ?? '',
      gouvernorat: raw?.gouvernorat ?? '',
      dateCreation: raw?.dateCreation ? new Date(raw.dateCreation) : new Date(0)
    };
  }
}