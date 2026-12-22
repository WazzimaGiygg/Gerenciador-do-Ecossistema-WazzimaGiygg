import React, { useMemo, useState } from 'react';
import { FileText, Upload, X } from 'lucide-react';
import { BLUEPRINT_LIMITS } from '../types';
import { computeJsonBytes, formatBytes } from '../utils/firebaseTelemetry';

interface JsonUploadModalProps {
  onClose: () => void;
  onSaveJsonFile: (data: {
    fileName: string;
    folder: string;
    description: string;
    payload: Record<string, unknown>;
    sizeBytes: number;
    published: boolean;
  }) => Promise<void>;
}

export const JsonUploadModal: React.FC<JsonUploadModalProps> = ({ onClose, onSaveJsonFile }) => {
  const [fileName, setFileName] = useState('updates_config.json');
  const [folder, setFolder] = useState('configs');
  const [description, setDescription] = useState('');
  const [rawJson, setRawJson] = useState(
    JSON.stringify(
      {
        schemaVersion: '1.0',
        project: 'wzzm-ce3fc',
        notes: 'Configuração estruturada gravada nativamente no Firestore',
      },
      null,
      2
    )
  );
  const [published, setPublished] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const validation = useMemo(() => {
    try {
      const parsed: unknown = JSON.parse(rawJson);
      let normalizedMap: Record<string, unknown>;
      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
        normalizedMap = parsed as Record<string, unknown>;
      } else {
        normalizedMap = { rootValue: parsed };
      }
      const sizeBytes = computeJsonBytes(normalizedMap);
      const topLevelKeys = Object.keys(normalizedMap).length;
      let validationError: string | null = null;
      if (sizeBytes > BLUEPRINT_LIMITS.JSON_MAX_BYTES) {
        validationError = 'Excede o limite de 900 KB por documento.';
      } else if (topLevelKeys > 100) {
        validationError = `O JSON tem ${topLevelKeys} chaves no nível principal (máximo permitido: 100).`;
      }
      return {
        valid: true,
        payload: normalizedMap,
        sizeBytes,
        error: validationError,
      };
    } catch (err) {
      return {
        valid: false,
        payload: null,
        sizeBytes: 0,
        error: err instanceof Error ? `JSON inválido: ${err.message}` : 'JSON inválido.',
      };
    }
  }, [rawJson]);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const sanitizedName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, BLUEPRINT_LIMITS.JSON_FILE_NAME_MAX);
    if (sanitizedName) setFileName(sanitizedName);

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawJson(reader.result);
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const trimmedName = fileName.trim();
    const trimmedFolder = folder.trim() || 'geral';

    if (
      !trimmedName ||
      trimmedName.length > BLUEPRINT_LIMITS.JSON_FILE_NAME_MAX ||
      !BLUEPRINT_LIMITS.JSON_FILE_NAME_PATTERN.test(trimmedName) ||
      trimmedName.includes('..')
    ) {
      setSubmitError('Nome do arquivo deve usar apenas letras, números, ".", "_" ou "-" (sem "..").');
      return;
    }

    if (trimmedFolder.includes('..') || /[<>:"|?*\\]/.test(trimmedFolder)) {
      setSubmitError('A pasta destino contém caracteres não permitidos (como ".." ou barras invertidas).');
      return;
    }

    if (!validation.valid || !validation.payload || validation.error) {
      setSubmitError(validation.error || 'Corrija o conteúdo JSON antes de gravar.');
      return;
    }

    setSaving(true);
    try {
      await onSaveJsonFile({
        fileName: trimmedName,
        folder: trimmedFolder.slice(0, BLUEPRINT_LIMITS.JSON_FOLDER_MAX),
        description: description.trim().slice(0, BLUEPRINT_LIMITS.JSON_DESC_MAX),
        payload: validation.payload,
        sizeBytes: validation.sizeBytes,
        published,
      });
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Erro ao gravar arquivo JSON no Firestore.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-sky-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Gravar Arquivo de Texto (JSON) no Firestore
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nome do arquivo de texto (JSON)
              </label>
              <input
                type="text"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                maxLength={BLUEPRINT_LIMITS.JSON_FILE_NAME_MAX}
                placeholder="ex: manifesto_updates.json"
                className="w-full h-9 px-3 font-mono text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Pasta destino
              </label>
              <input
                type="text"
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
                maxLength={BLUEPRINT_LIMITS.JSON_FOLDER_MAX}
                placeholder="configs"
                className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                required
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={BLUEPRINT_LIMITS.JSON_DESC_MAX}
              placeholder="Descrição breve do arquivo de texto (opcional)"
              className="flex-1 min-w-[200px] h-9 px-3 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer shrink-0">
              <Upload className="w-3.5 h-3.5" />
              <span>Carregar .json / .txt</span>
              <input
                type="file"
                accept=".json,.txt,application/json,text/plain"
                onChange={handleFileInput}
                className="sr-only"
              />
            </label>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <label className="font-medium text-slate-700">
                Conteúdo do Arquivo de Texto (estrutura JSON)
              </label>
              <span className="font-mono text-slate-500 tabular-nums">
                {formatBytes(validation.sizeBytes)} / {formatBytes(BLUEPRINT_LIMITS.JSON_MAX_BYTES)}
              </span>
            </div>
            <textarea
              value={rawJson}
              onChange={(e) => setRawJson(e.target.value)}
              rows={9}
              className="w-full p-3 font-mono text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            {validation.error && <p className="text-xs text-red-700 mt-1">{validation.error}</p>}
          </div>

          <div className="flex items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={published}
                onChange={(e) => setPublished(e.target.checked)}
                className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              Permitir leitura pública deste JSON
            </label>
          </div>

          {submitError && <p className="text-xs font-medium text-red-700">{submitError}</p>}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || !validation.valid || Boolean(validation.error)}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Gravando...' : 'Gravar no Firestore'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
