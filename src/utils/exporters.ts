import { jsPDF } from 'jspdf';
import { AppState, UnifiedLedgerItem, VehicleFilter, PeriodPreset } from '../types';
import { FinancialSummary, VaultStats } from './calculations';
import { formatBRL, formatDateBR, formatKM, formatKmPerL, getTodayISO } from './formatters';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportJSONBackup(state: AppState): void {
  const json = JSON.stringify(state, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  triggerDownload(blob, `controle-rota-pro-backup-${getTodayISO()}.json`);
}

export function parseJSONBackup(rawText: string): AppState {
  const parsed = JSON.parse(rawText);
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !parsed.vehicles ||
    !parsed.vehicles.moto ||
    !parsed.vehicles.carro ||
    !Array.isArray(parsed.shifts) ||
    !Array.isArray(parsed.fuelLogs) ||
    !Array.isArray(parsed.expenses)
  ) {
    throw new Error('Arquivo JSON inválido ou incompatível com o Controle Rota Pro.');
  }
  return {
    version: parsed.version || 1,
    vehicles: parsed.vehicles,
    shifts: parsed.shifts || [],
    fuelLogs: parsed.fuelLogs || [],
    expenses: parsed.expenses || [],
    maintenanceItems: parsed.maintenanceItems || [],
    maintenanceLogs: parsed.maintenanceLogs || [],
    vaultRedemptions: parsed.vaultRedemptions || [],
    settings: parsed.settings || { dailyNetGoal: 180 },
    routePlan: parsed.routePlan || {
      startPoint: null,
      stops: [],
      autoOptimize: true,
      totalKm: 0,
    },
  };
}

function escapeCSV(val: string | number): string {
  const str = String(val ?? '');
  if (str.includes(';') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportCSVReport(
  items: UnifiedLedgerItem[],
  summary: FinancialSummary,
  periodLabel: string
): void {
  const headers = [
    'Data',
    'Tipo',
    'Veículo',
    'Descrição',
    'Detalhes',
    'Movimentação',
    'Valor (R$)',
  ];

  const typeLabelMap: Record<UnifiedLedgerItem['type'], string> = {
    shift: 'Turno / Corridas',
    fuel: 'Abastecimento',
    expense: 'Outro Gasto',
    maintenance: 'Manutenção',
    vault_redemption: 'Resgate do Cofre',
  };

  const rows = items.map((item) => [
    formatDateBR(item.date),
    typeLabelMap[item.type],
    item.vehicleId === 'geral' ? 'Geral' : item.vehicleId === 'moto' ? 'Moto' : 'Carro',
    item.title,
    item.subtitle,
    item.isIncome ? 'Entrada' : 'Saída',
    item.amount.toFixed(2).replace('.', ','),
  ]);

  const summaryRows = [
    [],
    ['RESUMO DO PERÍODO', periodLabel],
    ['Faturamento Bruto', summary.grossRevenue.toFixed(2).replace('.', ',')],
    ['Gastos Operacionais', summary.operationalCosts.toFixed(2).replace('.', ',')],
    ['Reserva Retida (Cofre)', summary.reserveRetained.toFixed(2).replace('.', ',')],
    ['Lucro Líquido Real', summary.netProfit.toFixed(2).replace('.', ',')],
    ['KM Rodados', summary.kmDriven.toFixed(0)],
  ];

  const csvContent =
    '\uFEFF' +
    [headers, ...rows, ...summaryRows]
      .map((row) => row.map(escapeCSV).join(';'))
      .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `relatorio-rota-pro-${getTodayISO()}.csv`);
}

export function exportPDFReport(
  items: UnifiedLedgerItem[],
  summary: FinancialSummary,
  vault: VaultStats,
  periodLabel: string,
  vehicleFilter: VehicleFilter,
  periodPreset: PeriodPreset
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  let y = 16;

  // Header
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageW, 28, 'F');
  doc.setTextColor(248, 250, 252);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('Controle Rota Pro - Relatório Financeiro', 14, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(148, 163, 184);
  const vehicleText =
    vehicleFilter === 'todos' ? 'Todos os Veículos' : vehicleFilter === 'moto' ? 'Moto' : 'Carro';
  doc.text(
    `Período: ${periodLabel} (${periodPreset})  |  Veículo: ${vehicleText}  |  Gerado em ${formatDateBR(getTodayISO())}`,
    14,
    21
  );

  y = 36;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Resumo Financeiro & Operacional', 14, y);
  y += 5;

  const metrics: [string, string][] = [
    ['Faturamento Bruto', formatBRL(summary.grossRevenue)],
    ['Gastos Operacionais', formatBRL(summary.operationalCosts)],
    ['Reserva Retida no Período', formatBRL(summary.reserveRetained)],
    ['Lucro Líquido Real (Livre)', `${formatBRL(summary.netProfit)} (${summary.profitMarginPct.toFixed(1)}%)`],
    ['Distância Rodada', formatKM(summary.kmDriven)],
    ['Ganho por KM / Hora', `${summary.earningsPerKm ? formatBRL(summary.earningsPerKm) : '—'}/km  |  ${summary.earningsPerHour ? formatBRL(summary.earningsPerHour) : '—'}/h`],
    ['Consumo Médio', formatKmPerL(summary.avgKmPerLiter)],
    ['Saldo Atual no Cofre', formatBRL(vault.currentBalance)],
  ];

  doc.setFontSize(9.5);
  metrics.forEach(([label, val], index) => {
    const colX = index % 2 === 0 ? 14 : 108;
    const rowY = y + Math.floor(index / 2) * 7.5;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(label, colX, rowY);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(val, colX + 46, rowY);
  });

  y += Math.ceil(metrics.length / 2) * 7.5 + 8;

  // Ledger table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`Lançamentos (${items.length})`, 14, y);
  y += 5;

  // Table header
  doc.setFillColor(241, 245, 249);
  doc.rect(14, y, pageW - 28, 7, 'F');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('Data', 16, y + 4.8);
  doc.text('Descrição', 38, y + 4.8);
  doc.text('Detalhes', 96, y + 4.8);
  doc.text('Valor', pageW - 16, y + 4.8, { align: 'right' });
  y += 10;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);

  const maxRows = items.slice(0, 180);
  for (const item of maxRows) {
    if (y > 278) {
      doc.addPage();
      y = 16;
    }
    doc.setTextColor(71, 85, 105);
    doc.text(formatDateBR(item.date), 16, y);

    doc.setTextColor(15, 23, 42);
    const titleTrimmed = item.title.length > 30 ? item.title.slice(0, 29) + '…' : item.title;
    doc.text(titleTrimmed, 38, y);

    doc.setTextColor(100, 116, 139);
    const subTrimmed = item.subtitle.length > 44 ? item.subtitle.slice(0, 43) + '…' : item.subtitle;
    doc.text(subTrimmed, 96, y);

    doc.setFont('helvetica', 'bold');
    if (item.isIncome) {
      doc.setTextColor(5, 150, 105);
    } else {
      doc.setTextColor(225, 29, 72);
    }
    const sign = item.isIncome ? '+' : '-';
    doc.text(`${sign} ${formatBRL(item.amount)}`, pageW - 16, y, { align: 'right' });
    doc.setFont('helvetica', 'normal');

    doc.setDrawColor(226, 232, 240);
    doc.line(14, y + 2, pageW - 14, y + 2);
    y += 6.5;
  }

  doc.save(`relatorio-controle-rota-pro-${getTodayISO()}.pdf`);
}
