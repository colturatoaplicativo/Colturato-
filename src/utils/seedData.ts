import { AppState } from '../types';

export function createEmptyState(): AppState {
  return {
    version: 1,
    vehicles: {
      moto: {
        id: 'moto',
        label: 'Moto',
        active: true,
        model: 'Minha Moto',
        year: '2024',
        plate: '',
        odometer: 0,
        reserveRatePerKm: 0.22,
        reserveSplit: { ipvaSeguro: 0.3, manutencao: 0.45, depreciacao: 0.25 },
        reserveConfig: {
          mode: 'manual',
          annualIpva: 650,
          annualInsurance: 1400,
          annualDepreciation: 2200,
          annualMaintenance: 3200,
          annualKm: 34000,
        },
      },
      carro: {
        id: 'carro',
        label: 'Carro',
        active: false,
        model: 'Meu Carro',
        year: '2023',
        plate: '',
        odometer: 0,
        reserveRatePerKm: 0.45,
        reserveSplit: { ipvaSeguro: 0.35, manutencao: 0.35, depreciacao: 0.3 },
        reserveConfig: {
          mode: 'manual',
          annualIpva: 2200,
          annualInsurance: 3400,
          annualDepreciation: 5500,
          annualMaintenance: 4800,
          annualKm: 36000,
        },
      },
    },
    shifts: [],
    fuelLogs: [],
    expenses: [],
    maintenanceItems: [],
    maintenanceLogs: [],
    vaultRedemptions: [],
    settings: {
      dailyNetGoal: 180,
    },
    routePlan: {
      startPoint: null,
      stops: [],
      autoOptimize: true,
      totalKm: 0,
    },
  };
}
