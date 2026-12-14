import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  CloseSessionRequest,
  CreateZoneRequest,
  OpenSessionRequest,
  SessionStatus,
  ZoneSessionResponse,
  ZoneStateResponse,
  ZoneStatusRequest
} from './zone_session.model';

@Injectable({
  providedIn: 'root'
})
export class ZoneSessionService {
  private readonly baseUrl = 'http://localhost:8080/api/zone-sessions';

  constructor(private http: HttpClient) {}

  private authHeaders(bearerToken?: string): { headers?: HttpHeaders } {
    if (!bearerToken) {
      return {};
    }
    const normalized = bearerToken.startsWith('Bearer ')
      ? bearerToken
      : `Bearer ${bearerToken}`;
    return {
      headers: new HttpHeaders({ Authorization: normalized })
    };
  }

  listZones(bearerToken?: string): Observable<ZoneStateResponse[]> {
    return this.http.get<ZoneStateResponse[]>(
      `${this.baseUrl}/zones`,
      this.authHeaders(bearerToken)
    );
  }

  createZone(payload: CreateZoneRequest, bearerToken?: string): Observable<ZoneStateResponse> {
    return this.http.post<ZoneStateResponse>(
      `${this.baseUrl}/zones`,
      payload,
      this.authHeaders(bearerToken)
    );
  }

  listSessions(status?: SessionStatus, bearerToken?: string): Observable<ZoneSessionResponse[]> {
    let params = new HttpParams();
    if (status) {
      params = params.set('status', status);
    }
    return this.http.get<ZoneSessionResponse[]>(this.baseUrl, {
      params,
      ...this.authHeaders(bearerToken)
    });
  }

  listActiveSessions(bearerToken?: string): Observable<ZoneSessionResponse[]> {
    return this.http.get<ZoneSessionResponse[]>(
      `${this.baseUrl}/active`,
      this.authHeaders(bearerToken)
    );
  }

  getZoneSessions(zoneCode: string, bearerToken?: string): Observable<ZoneSessionResponse[]> {
    return this.http.get<ZoneSessionResponse[]>(
      `${this.baseUrl}/zones/${encodeURIComponent(zoneCode)}`,
      this.authHeaders(bearerToken)
    );
  }

  openSession(
    zoneCode: string,
    payload: OpenSessionRequest = {},
    bearerToken?: string
  ): Observable<ZoneSessionResponse> {
    return this.http.post<ZoneSessionResponse>(
      `${this.baseUrl}/zones/${encodeURIComponent(zoneCode)}/open`,
      payload,
      this.authHeaders(bearerToken)
    );
  }

  closeSession(
    zoneCode: string,
    payload: CloseSessionRequest = {},
    bearerToken?: string
  ): Observable<void> {
    return this.http.post<void>(
      `${this.baseUrl}/zones/${encodeURIComponent(zoneCode)}/close`,
      payload,
      this.authHeaders(bearerToken)
    );
  }

  updateZoneStatus(
    zoneCode: string,
    payload: ZoneStatusRequest,
    bearerToken?: string
  ): Observable<ZoneStateResponse> {
    return this.http.patch<ZoneStateResponse>(
      `${this.baseUrl}/zones/${encodeURIComponent(zoneCode)}/status`,
      payload,
      this.authHeaders(bearerToken)
    );
  }
}