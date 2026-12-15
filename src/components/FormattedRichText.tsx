import React, { useRef, useState } from 'react';
import {
  Bold,
  Code,
  Eye,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Quote,
} from 'lucide-react';
import { BLUEPRINT_LIMITS } from '../types';
import { parseFormattedBlocks, parseInlineSegments } from '../utils/formattedText';

function renderInlineSegments(text: string): React.ReactNode {
  const segments = parseInlineSegments(text);
  return segments.map((seg, idx) => {
    if (seg.type === 'bold') {
      return (
        <strong key={idx} className="font-semibold text-slate-950">
          {seg.value}
        </strong>
      );
    }
    if (seg.type === 'italic') {
      return (
        <em key={idx} className="italic text-slate-800">
          {seg.value}
        </em>
      );
    }
    if (seg.type === 'code') {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 mx-0.5 text-[11px] font-mono bg-slate-100 border border-slate-200 rounded text-emerald-900"
        >
          {seg.value}
        </code>
      );
    }
    return <React.Fragment key={idx}>{seg.value}</React.Fragment>;
  });
}

interface FormattedRichTextProps {
  text: string;
  compact?: boolean;
}

export const FormattedRichText: React.FC<FormattedRichTextProps> = ({ text, compact = false }) => {
  const blocks = parseFormattedBlocks(text);
  if (blocks.length === 0) return null;

  return (
    <div className={compact ? 'space-y-1.5 text-xs text-slate-700' : 'space-y-2 text-[13px] text-slate-700 leading-relaxed'}>
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          return (
            <h4
              key={idx}
              className={
                block.level === 1
                  ? 'text-sm font-bold text-slate-900 pt-1 border-b border-slate-100 pb-0.5'
                  : 'text-xs font-bold uppercase tracking-wide text-emerald-900 pt-1'
              }
            >
              {renderInlineSegments(block.text)}
            </h4>
          );
        }
        if (block.type === 'bullet') {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" />
              <div className="flex-1">{renderInlineSegments(block.text)}</div>
            </div>
          );
        }
        if (block.type === 'numbered') {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="font-mono text-[11px] font-semibold text-emerald-800 shrink-0 min-w-[18px]">
                {block.indexLabel}
              </span>
              <div className="flex-1">{renderInlineSegments(block.text)}</div>
            </div>
          );
        }
        if (block.type === 'quote') {
          return (
            <blockquote
              key={idx}
              className="border-l-3 border-emerald-600 bg-emerald-50/50 pl-3 pr-2 py-1.5 text-slate-800 rounded-r"
            >
              {renderInlineSegments(block.text)}
            </blockquote>
          );
        }
        return (
          <p key={idx} className="leading-relaxed">
            {renderInlineSegments(block.text)}
          </p>
        );
      })}
    </div>
  );
};

interface FormattedDescriptionEditorProps {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  rows?: number;
  label?: string;
}

export const FormattedDescriptionEditor: React.FC<FormattedDescriptionEditorProps> = ({
  value,
  onChange,
  placeholder = 'Descreva em detalhes técnicos ou editoriais o que foi implementado para constar no Relatório Diário...\n\nExemplos de formatação:\n## Contexto\n- **Alteração principal** aplicada em `App.tsx`\n> Nota importante para o relatório diário',
  rows = 4,
  label = 'Descrição formatada para o Relatório Diário (texto longo opcional)',
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [previewMode, setPreviewMode] = useState(false);

  const applyWrap = (prefix: string, suffix: string, fallbackText: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${prefix}${fallbackText}${suffix}`.slice(0, BLUEPRINT_LIMITS.UPDATE_FORMATTED_DESC_MAX));
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || fallbackText;
    const next = `${value.slice(0, start)}${prefix}${selected}${suffix}${value.slice(end)}`.slice(
      0,
      BLUEPRINT_LIMITS.UPDATE_FORMATTED_DESC_MAX
    );
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursorEnd = Math.min(next.length, start + prefix.length + selected.length + suffix.length);
      el.setSelectionRange(cursorEnd, cursorEnd);
    });
  };

  const applyLinePrefix = (linePrefix: string, fallbackText: string) => {
    const el = textareaRef.current;
    if (!el) {
      const sep = value && !value.endsWith('\n') ? '\n' : '';
      onChange(`${value}${sep}${linePrefix}${fallbackText}`.slice(0, BLUEPRINT_LIMITS.UPDATE_FORMATTED_DESC_MAX));
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const before = value.slice(0, start);
    const selected = value.slice(start, end) || fallbackText;
    const needsLeadingNewline = before.length > 0 && !before.endsWith('\n');
    const insertBlock = `${needsLeadingNewline ? '\n' : ''}${linePrefix}${selected}`;
    const next = `${before}${insertBlock}${value.slice(end)}`.slice(
      0,
      BLUEPRINT_LIMITS.UPDATE_FORMATTED_DESC_MAX
    );
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = Math.min(next.length, before.length + insertBlock.length);
      el.setSelectionRange(pos, pos);
    });
  };

  return (
    <div className="bg-white border border-slate-300 rounded-lg overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-50 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[11px] font-medium text-slate-700 mr-1.5">{label}</span>
          {!previewMode && (
            <>
              <button
                type="button"
                onClick={() => applyWrap('**', '**', 'destaque')}
                title="Negrito (**texto**)"
                className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded cursor-pointer"
              >
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => applyWrap('_', '_', 'itálico')}
                title="Itálico (_texto_)"
                className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded cursor-pointer"
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => applyLinePrefix('## ', 'Subtítulo da seção')}
                title="Subtítulo (## )"
                className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded cursor-pointer"
              >
                <Heading2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => applyLinePrefix('- ', 'Item detalhado')}
                title="Lista com marcadores (- )"
                className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded cursor-pointer"
              >
                <List className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => applyLinePrefix('1. ', 'Primeiro passo')}
                title="Lista numerada (1. )"
                className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded cursor-pointer"
              >
                <ListOrdered className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => applyLinePrefix('> ', 'Observação do relatório diário')}
                title="Citação / Destaque (> )"
                className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded cursor-pointer"
              >
                <Quote className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => applyWrap('`', '`', 'código')}
                title="Código (`código`)"
                className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded cursor-pointer"
              >
                <Code className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono tabular-nums text-slate-400">
            {value.length}/{BLUEPRINT_LIMITS.UPDATE_FORMATTED_DESC_MAX}
          </span>
          <button
            type="button"
            onClick={() => setPreviewMode((prev) => !prev)}
            className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded border cursor-pointer ${
              previewMode
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Eye className="w-3 h-3" />
            <span>{previewMode ? 'Voltar a editar' : 'Prévia formatada'}</span>
          </button>
        </div>
      </div>

      {previewMode ? (
        <div className="p-3 min-h-[104px] max-h-56 overflow-y-auto bg-slate-50/40">
          {value.trim() ? (
            <FormattedRichText text={value} compact />
          ) : (
            <p className="text-xs text-slate-400 italic">
              Nenhum texto formatado inserido ainda.
            </p>
          )}
        </div>
      ) : (
        <textarea
          ref={textareaRef}
          rows={rows}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          maxLength={BLUEPRINT_LIMITS.UPDATE_FORMATTED_DESC_MAX}
          placeholder={placeholder}
          className="w-full p-2.5 text-xs text-slate-900 bg-white focus:outline-none resize-y"
        />
      )}
    </div>
  );
};
