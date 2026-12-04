import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { Dashboard, ReportRange, SalesReport } from './reports.models';

export type ExportKind = 'sales' | 'inventory' | 'customers';

/** Dashboard [DASHBOARD_VIEW], sales report [REPORT_VIEW] and CSV exports [REPORT_EXPORT + the data's permission]. */
@Injectable({ providedIn: 'root' })
export class ReportsService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl.replace(/\/$/, '')}/api/admin`;

  dashboard(from: string, to: string) {
    return this.http.get<Dashboard>(`${this.base}/dashboard`, { params: new HttpParams().set('from', from).set('to', to) });
  }

  sales(range: ReportRange) {
    return this.http.get<SalesReport>(`${this.base}/reports/sales`, { params: this.params(range) });
  }

  export(kind: ExportKind, range?: ReportRange) {
    return this.http.get(`${this.base}/reports/${kind}/export`, { params: range ? this.params(range) : undefined, responseType: 'blob' });
  }

  private params(range: ReportRange): HttpParams {
    return new HttpParams().set('from', range.from).set('to', range.to).set('grouping', range.grouping);
  }
}
