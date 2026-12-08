import React from 'react';
import { Download, History } from 'lucide-react';
import { AuditLog, PublishedDisplaySnapshot } from '../../types/signage';

interface AuditAndBackupViewProps {
  auditLogs: AuditLog[];
  snapshot: PublishedDisplaySnapshot;
}

export function AuditAndBackupView({ auditLogs, snapshot }: AuditAndBackupViewProps) {
  const handleDownloadBackup = () => {
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lumisign-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Sauvegarde de la configuration</h2>
          <p className="text-xs text-slate-500 mt-1">
            Exportez l’intégralité de vos mises en page, playlists, médias, consignes et programmations au format JSON.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadBackup}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>Télécharger une sauvegarde</span>
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <History className="w-4 h-4 text-slate-600" />
          <h2 className="text-base font-semibold text-slate-900">Journal complet des modifications</h2>
        </div>

        {auditLogs.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">Aucune action enregistrée.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="pb-2.5 font-medium">Action</th>
                  <th className="pb-2.5 font-medium">Détails</th>
                  <th className="pb-2.5 font-medium">Administrateur</th>
                  <th className="pb-2.5 font-medium text-right">Date & Heure</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="h-10">
                    <td className="py-2.5 font-semibold text-slate-900 whitespace-nowrap pr-4">{log.action}</td>
                    <td className="py-2.5 text-slate-600 pr-4">{log.details}</td>
                    <td className="py-2.5 text-slate-500 whitespace-nowrap pr-4">{log.actorEmail}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {log.createdAt
                        ? new Date(log.createdAt).toLocaleString('fr-FR', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
