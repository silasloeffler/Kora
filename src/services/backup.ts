import { Capacitor, registerPlugin } from '@capacitor/core';
import { KoraSnapshot, RoadmapItem } from '../types/kora';
import { exportSnapshotToJson } from './storage';

interface SaveDocumentResult {
  saved: boolean;
  cancelled: boolean;
  uri?: string;
  filename?: string;
}

interface ShareFileResult {
  shared: boolean;
  filename?: string;
}

interface KoraBackupPluginInterface {
  saveDocument(options: {
    filename: string;
    mimeType: string;
    content: string;
  }): Promise<SaveDocumentResult>;
  shareFile(options: {
    filename: string;
    mimeType: string;
    content: string;
    title?: string;
  }): Promise<ShareFileResult>;
}

const KoraBackup = registerPlugin<KoraBackupPluginInterface>('KoraBackup');

export interface BackupExportResult {
  status: 'saved' | 'shared' | 'cancelled' | 'error';
  filename: string;
  message: string;
}

function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function buildBackupFilename(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `kora-backup-${year}-${month}-${day}.json`;
}

export async function exportBackupFile(
  snapshot: KoraSnapshot,
  mode: 'save' | 'share' = 'save'
): Promise<BackupExportResult> {
  const json = exportSnapshotToJson(snapshot);
  const filename = buildBackupFilename();

  if (isNativePlatform()) {
    if (mode === 'share') {
      try {
        await KoraBackup.shareFile({
          filename,
          mimeType: 'application/json',
          content: json,
          title: 'Kora Backup teilen / in Drive speichern'
        });
        return {
          status: 'shared',
          filename,
          message: 'Teilen-Menü geöffnet'
        };
      } catch {
        return {
          status: 'error',
          filename,
          message: 'Teilen fehlgeschlagen'
        };
      }
    }

    try {
      const res = await KoraBackup.saveDocument({
        filename,
        mimeType: 'application/json',
        content: json
      });
      if (res.cancelled) {
        return {
          status: 'cancelled',
          filename,
          message: 'Export abgebrochen'
        };
      }
      if (res.saved) {
        return {
          status: 'saved',
          filename: res.filename || filename,
          message: `Backup gespeichert (${res.filename || filename})`
        };
      }
    } catch {
      // Fallback to native share chooser if SAF ACTION_CREATE_DOCUMENT fails on OEM ROMs
    }

    try {
      await KoraBackup.shareFile({
        filename,
        mimeType: 'application/json',
        content: json,
        title: 'Kora Backup teilen / in Drive speichern'
      });
      return {
        status: 'shared',
        filename,
        message: 'Teilen-Menü geöffnet'
      };
    } catch {
      return {
        status: 'error',
        filename,
        message: 'Backup-Export fehlgeschlagen'
      };
    }
  }

  // Web / Browser path
  if (mode === 'share' && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([json], filename, { type: 'application/json' });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: filename
        });
        return {
          status: 'shared',
          filename,
          message: 'Backup geteilt'
        };
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return {
          status: 'cancelled',
          filename,
          message: 'Export abgebrochen'
        };
      }
      // Fall through to standard Blob download if Web Share rejects
    }
  }

  if (typeof document === 'undefined') {
    return {
      status: 'error',
      filename,
      message: 'Download in dieser Umgebung nicht verfügbar'
    };
  }

  try {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return {
      status: 'saved',
      filename,
      message: `Backup heruntergeladen (${filename})`
    };
  } catch {
    return {
      status: 'error',
      filename,
      message: 'Backup-Download fehlgeschlagen'
    };
  }
}

export function formatRoadmapForClipboard(items: RoadmapItem[]): string {
  if (!items.length) {
    return 'Keine Roadmap-Einträge vorhanden.';
  }
  return items
    .map((item) => {
      const checked = item.status === 'done' ? 'x' : ' ';
      const tag =
        item.status === 'idea'
          ? ' (Idee)'
          : item.status === 'planned'
            ? ' (Geplant)'
            : '';
      const suffix = item.desc ? ` — ${item.desc}` : '';
      return `- [${checked}] ${item.title}${tag}${suffix}`;
    })
    .join('\n');
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall back to execCommand below (needed on some Android WebViews)
    }
  }

  if (typeof document === 'undefined') return false;

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}
