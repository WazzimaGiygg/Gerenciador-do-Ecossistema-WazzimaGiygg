import React from 'react';
import { Calendar, X } from 'lucide-react';
import {
  createDefaultDateFilter,
  createYesterdayDateFilter,
  DateFilterMode,
  DateFilterValue,
  formatIsoDatePt,
  getYesterdayIsoDate,
  isDateFilterActive,
  MONTH_NAMES_PT,
} from '../utils/dateFilter';

interface DatePeriodFilterBarProps {
  value: DateFilterValue;
  onChange: (next: DateFilterValue) => void;
  availableYears: number[];
  compact?: boolean;
}

const DAYS_OF_MONTH = Array.from({ length: 31 }, (_, idx) => idx + 1);

export const DatePeriodFilterBar: React.FC<DatePeriodFilterBarProps> = ({
  value,
  onChange,
  availableYears,
  compact = false,
}) => {
  const heightCls = compact ? 'h-8' : 'h-9';
  const active = isDateFilterActive(value);
  const yesterdayDayMonth = formatIsoDatePt(getYesterdayIsoDate()).slice(0, 5);

  const handleModeChange = (mode: DateFilterMode) => {
    if (mode === 'all') {
      onChange({ ...value, mode: 'all' });
      return;
    }
    if (mode === 'yesterday') {
      onChange(createYesterdayDateFilter());
      return;
    }
    const defaults = createDefaultDateFilter();
    onChange({
      mode,
      exactDate: value.exactDate || defaults.exactDate,
      day: value.day === 'all' && mode === 'day' ? defaults.day : value.day,
      month: value.month === 'all' && mode === 'month' ? defaults.month : value.month,
      year: value.year === 'all' && mode === 'year' ? defaults.year : value.year,
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <div className="relative flex items-center">
        <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
        <select
          value={value.mode}
          onChange={(e) => handleModeChange(e.target.value as DateFilterMode)}
          aria-label="Filtrar por data, dia, mês ou ano"
          className={`${heightCls} pl-8 pr-2.5 text-xs border rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 transition-colors cursor-pointer ${
            active
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-medium'
              : 'bg-slate-50 border-slate-200 text-slate-700 focus:bg-white'
          }`}
        >
          <option value="yesterday">Dia anterior ({yesterdayDayMonth})</option>
          <option value="all">Todas as datas</option>
          <option value="exact">Data exata</option>
          <option value="day">Por Dia</option>
          <option value="month">Por Mês</option>
          <option value="year">Por Ano</option>
          <option value="custom">Dia / Mês / Ano</option>
        </select>
      </div>

      {value.mode === 'exact' && (
        <input
          type="date"
          value={value.exactDate}
          onChange={(e) => onChange({ ...value, exactDate: e.target.value })}
          aria-label="Selecionar data exata"
          className={`${heightCls} px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600`}
        />
      )}

      {value.mode === 'day' && (
        <select
          value={value.day}
          onChange={(e) =>
            onChange({
              ...value,
              day: e.target.value === 'all' ? 'all' : Number(e.target.value),
            })
          }
          aria-label="Selecionar dia do mês"
          className={`${heightCls} px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600`}
        >
          <option value="all">Todos os dias</option>
          {DAYS_OF_MONTH.map((d) => (
            <option key={d} value={d}>
              Dia {String(d).padStart(2, '0')}
            </option>
          ))}
        </select>
      )}

      {value.mode === 'month' && (
        <>
          <select
            value={value.month}
            onChange={(e) =>
              onChange({
                ...value,
                month: e.target.value === 'all' ? 'all' : Number(e.target.value),
              })
            }
            aria-label="Selecionar mês"
            className={`${heightCls} px-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600`}
          >
            <option value="all">Todos os meses</option>
            {MONTH_NAMES_PT.map((name, idx) => (
              <option key={name} value={idx + 1}>
                {name}
              </option>
            ))}
          </select>
          <select
            value={value.year}
            onChange={(e) =>
              onChange({
                ...value,
                year: e.target.value === 'all' ? 'all' : Number(e.target.value),
              })
            }
            aria-label="Selecionar ano do mês"
            className={`${heightCls} px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600`}
          >
            <option value="all">Todos os anos</option>
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </>
      )}

      {value.mode === 'year' && (
        <select
          value={value.year}
          onChange={(e) =>
            onChange({
              ...value,
              year: e.target.value === 'all' ? 'all' : Number(e.target.value),
            })
          }
          aria-label="Selecionar ano"
          className={`${heightCls} px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600`}
        >
          <option value="all">Todos os anos</option>
          {availableYears.map((yr) => (
            <option key={yr} value={yr}>
              {yr}
            </option>
          ))}
        </select>
      )}

      {value.mode === 'custom' && (
        <>
          <select
            value={value.day}
            onChange={(e) =>
              onChange({
                ...value,
                day: e.target.value === 'all' ? 'all' : Number(e.target.value),
              })
            }
            aria-label="Dia"
            className={`${heightCls} px-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600`}
          >
            <option value="all">Dia: Todos</option>
            {DAYS_OF_MONTH.map((d) => (
              <option key={d} value={d}>
                Dia {String(d).padStart(2, '0')}
              </option>
            ))}
          </select>

          <select
            value={value.month}
            onChange={(e) =>
              onChange({
                ...value,
                month: e.target.value === 'all' ? 'all' : Number(e.target.value),
              })
            }
            aria-label="Mês"
            className={`${heightCls} px-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600`}
          >
            <option value="all">Mês: Todos</option>
            {MONTH_NAMES_PT.map((name, idx) => (
              <option key={name} value={idx + 1}>
                {name}
              </option>
            ))}
          </select>

          <select
            value={value.year}
            onChange={(e) =>
              onChange({
                ...value,
                year: e.target.value === 'all' ? 'all' : Number(e.target.value),
              })
            }
            aria-label="Ano"
            className={`${heightCls} px-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600`}
          >
            <option value="all">Ano: Todos</option>
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </>
      )}

      {active && (
        <button
          type="button"
          onClick={() => onChange({ ...value, mode: 'all' })}
          title="Limpar filtro por data"
          aria-label="Limpar filtro por data"
          className={`${heightCls} px-2 text-xs text-slate-500 hover:text-slate-900 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer`}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
