import { useCallback, useEffect, useState } from 'react';
import {
  User,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../firebase';
import {
  AppState,
  ExpenseEntry,
  FuelEntry,
  MaintenanceItem,
  MaintenanceLog,
  RoutePlan,
  ShiftEntry,
  VaultRedemption,
  Vehicle,
  VehicleType,
} from '../types';
import { getHighestOdometerForVehicle } from '../utils/calculations';
import { createEmptyState } from '../utils/seedData';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'info' | 'warning' | 'error';
}

const POPUP_FALLBACK_CODES = new Set([
  'auth/popup-blocked',
  'auth/operation-not-supported-in-this-environment',
]);

function getAuthErrorCode(error: unknown): string | null {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code: unknown }).code;
    return typeof code === 'string' ? code : null;
  }
  return null;
}

function describeAuthError(error: unknown): string {
  const code = getAuthErrorCode(error);
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  switch (code) {
    case 'auth/unauthorized-domain':
      return `O domínio "${host}" não está autorizado no Firebase. No Firebase Console, abra Authentication > Settings > Authorized domains e adicione "${host}".`;
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Login cancelado. Toque no botão para tentar novamente.';
    case 'auth/network-request-failed':
      return 'Sem conexão com a internet. Verifique sua rede e tente novamente.';
    case 'auth/operation-not-allowed':
      return 'O login com Google não está ativado no Firebase. Ative o provedor Google em Authentication > Sign-in method.';
    case 'auth/popup-blocked':
      return 'O navegador bloqueou a janela de login. Permita pop-ups para este site e tente novamente.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.';
    case 'auth/user-disabled':
      return 'Esta conta Google foi desativada neste aplicativo.';
    default:
      return `Não foi possível entrar com o Google${code ? ` (${code})` : ''}. Tente novamente.`;
  }
}

function describeFirestoreError(error: unknown): string {
  const code = getAuthErrorCode(error) ?? '';
  const message = error instanceof Error ? error.message : String(error ?? '');
  const has = (text: string) => code.includes(text) || message.includes(text);

  if (has('permission-denied') || has('insufficient permissions')) {
    return 'O banco de dados recusou o acesso aos seus dados (permission-denied). Confira se as regras do Firestore estão publicadas no banco usado pelo app e se você entrou com o mesmo e-mail Google de antes.';
  }
  if (has('unavailable') || has('offline') || has('network')) {
    return 'Não foi possível conectar ao banco de dados. Verifique sua internet e toque em "Tentar novamente".';
  }
  if (has('not-found') || has('does not exist')) {
    return 'O banco de dados do app não foi encontrado no Firebase. Confira a configuração do projeto.';
  }
  if (has('failed-precondition') || has('index')) {
    return 'O banco de dados precisa de um índice para essa consulta. Veja o console do navegador para o link de criação.';
  }
  if (has('unauthenticated')) {
    return 'Sua sessão expirou. Saia e entre novamente com sua conta Google.';
  }
  return `Não foi possível carregar seus dados${code ? ` (${code})` : ''}. Toque em "Tentar novamente".`;
}

function generateId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      result[k] = v;
    }
  }
  return result as T;
}

export function useRotaStore() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [cloudState, setCloudState] = useState<AppState>(createEmptyState);
  const [cloudReady, setCloudReady] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncAttempt, setSyncAttempt] = useState(0);
  const [retryingSync, setRetryingSync] = useState(false);

  const state = cloudState;

  const showToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'success') => {
      const id = generateId('toast');
      setToast({ id, text, tone });
      setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 3600);
    },
    []
  );

  const dismissToast = useCallback(() => setToast(null), []);

  const reportSyncError = useCallback((error: unknown, path: string) => {
    console.error(`[sync] Failed to load ${path}:`, error);
    setSyncError(describeFirestoreError(error));
  }, []);

  // Ensure user profile and default empty vehicles exist in Firestore
  const ensureCloudUserInitialized = useCallback(async (u: User) => {
    const userPath = `users/${u.uid}`;
    const userRef = doc(db, 'users', u.uid);
    let snap;
    try {
      snap = await getDoc(userRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, userPath);
    }

    const empty = createEmptyState();

    if (!snap.exists()) {
      try {
        await setDoc(userRef, {
          uid: u.uid,
          email: (u.email || '').slice(0, 200),
          displayName: (u.displayName || 'Motorista').slice(0, 120),
          dailyNetGoal: empty.settings.dailyNetGoal,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const batch = writeBatch(db);
        (['moto', 'carro'] as VehicleType[]).forEach((vId) => {
          const v = empty.vehicles[vId];
          batch.set(doc(db, 'users', u.uid, 'vehicles', vId), {
            ...v,
            userId: u.uid,
            updatedAt: serverTimestamp(),
          });
        });
        batch.set(doc(db, 'users', u.uid, 'routes', 'active'), {
          id: 'active',
          userId: u.uid,
          startPoint: null,
          stops: [],
          autoOptimize: true,
          totalKm: 0,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, userPath);
      }
      return;
    }

    // Backfill default vehicle/route docs if user profile already exists from an earlier session
    try {
      const [motoSnap, carroSnap, routeSnap] = await Promise.all([
        getDoc(doc(db, 'users', u.uid, 'vehicles', 'moto')),
        getDoc(doc(db, 'users', u.uid, 'vehicles', 'carro')),
        getDoc(doc(db, 'users', u.uid, 'routes', 'active')),
      ]);

      const batch = writeBatch(db);
      let hasMissing = false;

      if (!motoSnap.exists()) {
        batch.set(doc(db, 'users', u.uid, 'vehicles', 'moto'), {
          ...empty.vehicles.moto,
          userId: u.uid,
          updatedAt: serverTimestamp(),
        });
        hasMissing = true;
      }
      if (!carroSnap.exists()) {
        batch.set(doc(db, 'users', u.uid, 'vehicles', 'carro'), {
          ...empty.vehicles.carro,
          userId: u.uid,
          updatedAt: serverTimestamp(),
        });
        hasMissing = true;
      }
      if (!routeSnap.exists()) {
        batch.set(doc(db, 'users', u.uid, 'routes', 'active'), {
          id: 'active',
          userId: u.uid,
          startPoint: null,
          stops: [],
          autoOptimize: true,
          totalKm: 0,
          updatedAt: serverTimestamp(),
        });
        hasMissing = true;
      }

      if (hasMissing) {
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      try {
        if (nextUser) {
          setAuthError(null);
          setSyncError(null);
          setCloudReady(false);
          try {
            await ensureCloudUserInitialized(nextUser);
          } catch (error) {
            console.error('[auth] Failed to initialize user data:', error);
            setSyncError(describeFirestoreError(error));
          }
          setCloudReady(true);
        } else {
          setSyncError(null);
          setCloudReady(false);
          setCloudState(createEmptyState());
        }
      } finally {
        setAuthLoading(false);
      }
    });
    return () => unsub();
  }, [ensureCloudUserInitialized, showToast]);

  // Firestore real-time listeners (strictly when authenticated and initialized)
  useEffect(() => {
    if (!user || !cloudReady) return;
    const uid = user.uid;

    const unsubs: Array<() => void> = [];

    // 1. User profile / settings
    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            setCloudState((prev) => ({
              ...prev,
              settings: {
                dailyNetGoal:
                  typeof data.dailyNetGoal === 'number' ? data.dailyNetGoal : 180,
              },
            }));
          }
        },
        (err) => reportSyncError(err, `users/${uid}`)
      )
    );

    // 2. Vehicles
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'vehicles'), where('userId', '==', uid)),
        (snap) => {
          const defaults = createEmptyState().vehicles;
          const nextVehicles = { ...defaults };
          snap.forEach((d) => {
            const data = d.data() as Vehicle & { userId?: string };
            if (data.id === 'moto' || data.id === 'carro') {
              nextVehicles[data.id] = {
                id: data.id,
                label: data.label,
                active: Boolean(data.active),
                model: data.model || '',
                year: data.year || '',
                plate: data.plate || '',
                odometer: Number(data.odometer) || 0,
                reserveRatePerKm: Number(data.reserveRatePerKm) || 0,
                reserveSplit: data.reserveSplit || defaults[data.id].reserveSplit,
                reserveConfig: data.reserveConfig || defaults[data.id].reserveConfig,
              };
            }
          });
          setCloudState((prev) => ({ ...prev, vehicles: nextVehicles }));
        },
        (err) =>
          reportSyncError(err, `users/${uid}/vehicles`)
      )
    );

    // 3. Shifts
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'shifts'), where('userId', '==', uid)),
        (snap) => {
          const list: ShiftEntry[] = [];
          snap.forEach((d) => {
            list.push(d.data() as ShiftEntry);
          });
          list.sort(
            (a, b) =>
              b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
          );
          setCloudState((prev) => ({ ...prev, shifts: list }));
        },
        (err) =>
          reportSyncError(err, `users/${uid}/shifts`)
      )
    );

    // 4. Fuel Logs
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'fuelLogs'), where('userId', '==', uid)),
        (snap) => {
          const list: FuelEntry[] = [];
          snap.forEach((d) => list.push(d.data() as FuelEntry));
          list.sort(
            (a, b) =>
              b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
          );
          setCloudState((prev) => ({ ...prev, fuelLogs: list }));
        },
        (err) =>
          reportSyncError(err, `users/${uid}/fuelLogs`)
      )
    );

    // 5. Expenses
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'expenses'), where('userId', '==', uid)),
        (snap) => {
          const list: ExpenseEntry[] = [];
          snap.forEach((d) => list.push(d.data() as ExpenseEntry));
          list.sort(
            (a, b) =>
              b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
          );
          setCloudState((prev) => ({ ...prev, expenses: list }));
        },
        (err) =>
          reportSyncError(err, `users/${uid}/expenses`)
      )
    );

    // 6. Maintenance Items
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'maintenanceItems'), where('userId', '==', uid)),
        (snap) => {
          const list: MaintenanceItem[] = [];
          snap.forEach((d) => list.push(d.data() as MaintenanceItem));
          setCloudState((prev) => ({ ...prev, maintenanceItems: list }));
        },
        (err) =>
          reportSyncError(err, `users/${uid}/maintenanceItems`
          )
      )
    );

    // 7. Maintenance Logs
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'maintenanceLogs'), where('userId', '==', uid)),
        (snap) => {
          const list: MaintenanceLog[] = [];
          snap.forEach((d) => list.push(d.data() as MaintenanceLog));
          list.sort(
            (a, b) =>
              b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
          );
          setCloudState((prev) => ({ ...prev, maintenanceLogs: list }));
        },
        (err) =>
          reportSyncError(err, `users/${uid}/maintenanceLogs`
          )
      )
    );

    // 8. Vault Redemptions
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'vaultRedemptions'), where('userId', '==', uid)),
        (snap) => {
          const list: VaultRedemption[] = [];
          snap.forEach((d) => list.push(d.data() as VaultRedemption));
          list.sort(
            (a, b) =>
              b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
          );
          setCloudState((prev) => ({ ...prev, vaultRedemptions: list }));
        },
        (err) =>
          reportSyncError(err, `users/${uid}/vaultRedemptions`
          )
      )
    );

    // 9. Active Route Plan
    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid, 'routes', 'active'),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            setCloudState((prev) => ({
              ...prev,
              routePlan: {
                startPoint: data.startPoint || null,
                stops: Array.isArray(data.stops) ? data.stops : [],
                autoOptimize:
                  typeof data.autoOptimize === 'boolean' ? data.autoOptimize : true,
                totalKm: Number(data.totalKm) || 0,
              },
            }));
          }
        },
        (err) =>
          reportSyncError(err, `users/${uid}/routes/active`
          )
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [user, cloudReady, syncAttempt, reportSyncError]);

  const retrySync = useCallback(async () => {
    if (!user) return;
    setRetryingSync(true);
    setSyncError(null);
    try {
      await ensureCloudUserInitialized(user);
    } catch (error) {
      console.error('[sync] Retry failed:', error);
      setSyncError(describeFirestoreError(error));
    } finally {
      setSyncAttempt((n) => n + 1);
      setRetryingSync(false);
    }
  }, [user, ensureCloudUserInitialized]);

  // Surface errors from a previous redirect-based sign-in attempt
  useEffect(() => {
    getRedirectResult(auth).catch((error) => {
      console.error('[auth] Redirect sign-in failed:', error);
      setAuthError(describeAuthError(error));
    });
  }, []);

  // Auth actions
  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Login realizado com sua conta Google!', 'success');
    } catch (error) {
      const code = getAuthErrorCode(error);
      if (code && POPUP_FALLBACK_CODES.has(code)) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectError) {
          console.error('[auth] Redirect sign-in failed:', redirectError);
          setAuthError(describeAuthError(redirectError));
          return;
        }
      }
      console.error('[auth] Popup sign-in failed:', error);
      setAuthError(describeAuthError(error));
    } finally {
      setSigningIn(false);
    }
  }, [showToast]);

  const signOutUser = useCallback(async () => {
    try {
      await signOut(auth);
      showToast('Você saiu da sua conta Google.', 'info');
    } catch {
      showToast('Erro ao sair da conta.', 'error');
    }
  }, [showToast]);

  // Helper to update vehicle odometer in Firestore
  const syncVehicleOdometerCloud = useCallback(
    async (uid: string, vehicleId: VehicleType, nextOdo: number) => {
      const path = `users/${uid}/vehicles/${vehicleId}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'vehicles', vehicleId), {
          odometer: nextOdo,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    []
  );

  // --- Shifts ---
  const addShift = useCallback(
    async (
      input: Omit<
        ShiftEntry,
        'id' | 'kmDriven' | 'reservaRetida' | 'reservaSplit' | 'createdAt'
      >
    ) => {
      const vehicle = state.vehicles[input.vehicleId];
      const kmDriven = Math.max(0, input.kmEnd - input.kmStart);
      const reservaRetida = Number((kmDriven * vehicle.reserveRatePerKm).toFixed(2));
      const newShift: ShiftEntry = {
        ...input,
        id: generateId('shift'),
        kmDriven,
        reservaRetida,
        reservaSplit: { ...vehicle.reserveSplit },
        notes: input.notes ? input.notes.slice(0, 300) : undefined,
        createdAt: new Date().toISOString(),
      };
      const nextOdo = Math.max(vehicle.odometer, input.kmEnd);

      if (!user) return;
      const path = `users/${user.uid}/shifts/${newShift.id}`;
      try {
        await setDoc(
          doc(db, 'users', user.uid, 'shifts', newShift.id),
          stripUndefined({
            ...newShift,
            userId: user.uid,
            serverCreatedAt: serverTimestamp(),
          })
        );
        if (nextOdo !== vehicle.odometer) {
          await syncVehicleOdometerCloud(user.uid, input.vehicleId, nextOdo);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
      showToast('Turno registrado e reserva atualizada.', 'success');
    },
    [state.vehicles, user, syncVehicleOdometerCloud, showToast]
  );

  const updateShift = useCallback(
    async (
      id: string,
      updates: Omit<
        ShiftEntry,
        'id' | 'kmDriven' | 'reservaRetida' | 'reservaSplit' | 'createdAt'
      >
    ) => {
      const existing = state.shifts.find((s) => s.id === id);
      if (!existing) return;
      const vehicle = state.vehicles[updates.vehicleId];
      const kmDriven = Math.max(0, updates.kmEnd - updates.kmStart);
      const reservaRetida = Number((kmDriven * vehicle.reserveRatePerKm).toFixed(2));

      const nextShifts = state.shifts.map((s) =>
        s.id === id
          ? {
              ...s,
              ...updates,
              kmDriven,
              reservaRetida,
              reservaSplit: { ...vehicle.reserveSplit },
            }
          : s
      );
      const tempState: AppState = { ...state, shifts: nextShifts };

      if (!user) return;
      const path = `users/${user.uid}/shifts/${id}`;
      try {
        await updateDoc(doc(db, 'users', user.uid, 'shifts', id), {
          date: updates.date,
          vehicleId: updates.vehicleId,
          platforms: updates.platforms,
          tripsCount: updates.tripsCount,
          grossAmount: updates.grossAmount,
          tipsAmount: updates.tipsAmount,
          kmStart: updates.kmStart,
          kmEnd: updates.kmEnd,
          kmDriven,
          hoursWorked: updates.hoursWorked,
          reservaRetida,
          reservaSplit: { ...vehicle.reserveSplit },
          notes: (updates.notes || '').slice(0, 300),
        });
        const highest = getHighestOdometerForVehicle(tempState, updates.vehicleId);
        await syncVehicleOdometerCloud(
          user.uid,
          updates.vehicleId,
          Math.max(highest, updates.kmEnd)
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
      showToast('Turno atualizado com sucesso.', 'info');
    },
    [state, user, syncVehicleOdometerCloud, showToast]
  );

  const deleteShift = useCallback(
    async (id: string) => {
      const target = state.shifts.find((s) => s.id === id);
      if (!target) return;
      const nextShifts = state.shifts.filter((s) => s.id !== id);
      const tempState: AppState = { ...state, shifts: nextShifts };
      const vehicle = state.vehicles[target.vehicleId];
      const highestRemaining = getHighestOdometerForVehicle(tempState, target.vehicleId);
      const nextOdo =
        vehicle.odometer === target.kmEnd
          ? Math.max(highestRemaining, target.kmStart)
          : vehicle.odometer;

      if (!user) return;
      const path = `users/${user.uid}/shifts/${id}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'shifts', id));
        if (nextOdo !== vehicle.odometer) {
          await syncVehicleOdometerCloud(user.uid, target.vehicleId, nextOdo);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
      showToast('Turno excluído e odômetro/cofre recalculados.', 'warning');
    },
    [state, user, syncVehicleOdometerCloud, showToast]
  );

  // --- Fuel Logs ---
  const addFuel = useCallback(
    async (input: Omit<FuelEntry, 'id' | 'liters' | 'createdAt'>) => {
      const liters =
        input.pricePerLiter > 0
          ? Number((input.totalPaid / input.pricePerLiter).toFixed(2))
          : 0;
      const newFuel: FuelEntry = {
        ...input,
        id: generateId('fuel'),
        liters,
        createdAt: new Date().toISOString(),
      };
      const vehicle = state.vehicles[input.vehicleId];
      const nextOdo = Math.max(vehicle.odometer, input.odometerKm);

      if (!user) return;
      const path = `users/${user.uid}/fuelLogs/${newFuel.id}`;
      try {
        await setDoc(doc(db, 'users', user.uid, 'fuelLogs', newFuel.id), {
          ...newFuel,
          userId: user.uid,
          serverCreatedAt: serverTimestamp(),
        });
        if (nextOdo !== vehicle.odometer) {
          await syncVehicleOdometerCloud(user.uid, input.vehicleId, nextOdo);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
      showToast('Abastecimento registrado.', 'success');
    },
    [state.vehicles, user, syncVehicleOdometerCloud, showToast]
  );

  const updateFuel = useCallback(
    async (id: string, updates: Omit<FuelEntry, 'id' | 'liters' | 'createdAt'>) => {
      const liters =
        updates.pricePerLiter > 0
          ? Number((updates.totalPaid / updates.pricePerLiter).toFixed(2))
          : 0;
      const nextFuel = state.fuelLogs.map((f) =>
        f.id === id ? { ...f, ...updates, liters } : f
      );
      const tempState: AppState = { ...state, fuelLogs: nextFuel };
      const highest = getHighestOdometerForVehicle(tempState, updates.vehicleId);
      const nextOdo = Math.max(highest, state.vehicles[updates.vehicleId].odometer);

      if (!user) return;
      const path = `users/${user.uid}/fuelLogs/${id}`;
      try {
        await updateDoc(doc(db, 'users', user.uid, 'fuelLogs', id), {
          date: updates.date,
          vehicleId: updates.vehicleId,
          fuelType: updates.fuelType,
          totalPaid: updates.totalPaid,
          pricePerLiter: updates.pricePerLiter,
          liters,
          odometerKm: updates.odometerKm,
          fullTank: updates.fullTank,
        });
        if (nextOdo !== state.vehicles[updates.vehicleId].odometer) {
          await syncVehicleOdometerCloud(user.uid, updates.vehicleId, nextOdo);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
      showToast('Abastecimento atualizado.', 'info');
    },
    [state, user, syncVehicleOdometerCloud, showToast]
  );

  const deleteFuel = useCallback(
    async (id: string) => {
      const target = state.fuelLogs.find((f) => f.id === id);
      if (!target) return;
      const nextFuel = state.fuelLogs.filter((f) => f.id !== id);
      const tempState: AppState = { ...state, fuelLogs: nextFuel };
      const vehicle = state.vehicles[target.vehicleId];
      const highest = getHighestOdometerForVehicle(tempState, target.vehicleId);
      const nextOdo =
        vehicle.odometer === target.odometerKm && highest > 0
          ? highest
          : vehicle.odometer;

      if (!user) return;
      const path = `users/${user.uid}/fuelLogs/${id}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'fuelLogs', id));
        if (nextOdo !== vehicle.odometer) {
          await syncVehicleOdometerCloud(user.uid, target.vehicleId, nextOdo);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
      showToast('Abastecimento removido.', 'warning');
    },
    [state, user, syncVehicleOdometerCloud, showToast]
  );

  // --- Other Expenses ---
  const addExpense = useCallback(
    async (input: Omit<ExpenseEntry, 'id' | 'createdAt'>) => {
      const newExp: ExpenseEntry = {
        ...input,
        id: generateId('exp'),
        notes: input.notes ? input.notes.slice(0, 300) : undefined,
        createdAt: new Date().toISOString(),
      };
      if (!user) return;
      const path = `users/${user.uid}/expenses/${newExp.id}`;
      try {
        await setDoc(
          doc(db, 'users', user.uid, 'expenses', newExp.id),
          stripUndefined({
            ...newExp,
            userId: user.uid,
            serverCreatedAt: serverTimestamp(),
          })
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
      showToast('Gasto registrado.', 'success');
    },
    [user, showToast]
  );

  const updateExpense = useCallback(
    async (id: string, updates: Omit<ExpenseEntry, 'id' | 'createdAt'>) => {
      if (!user) return;
      const path = `users/${user.uid}/expenses/${id}`;
      try {
        await updateDoc(doc(db, 'users', user.uid, 'expenses', id), {
          date: updates.date,
          vehicleId: updates.vehicleId,
          category: updates.category,
          amount: updates.amount,
          notes: (updates.notes || '').slice(0, 300),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
      showToast('Gasto atualizado.', 'info');
    },
    [user, showToast]
  );

  const deleteExpense = useCallback(
    async (id: string) => {
      if (!user) return;
      const path = `users/${user.uid}/expenses/${id}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'expenses', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
      showToast('Gasto excluído.', 'warning');
    },
    [user, showToast]
  );

  // --- Vehicles & Reserve Rate ---
  const updateVehicle = useCallback(
    async (vehicleId: VehicleType, updates: Partial<Vehicle>) => {
      if (!user) return;
      const path = `users/${user.uid}/vehicles/${vehicleId}`;
      try {
        const cleanUpdates = stripUndefined({
          ...updates,
          model: updates.model !== undefined ? updates.model.slice(0, 80) : undefined,
          year: updates.year !== undefined ? updates.year.slice(0, 10) : undefined,
          plate: updates.plate !== undefined ? updates.plate.slice(0, 20) : undefined,
          updatedAt: serverTimestamp(),
        });
        delete (cleanUpdates as { id?: unknown }).id;
        await updateDoc(doc(db, 'users', user.uid, 'vehicles', vehicleId), cleanUpdates);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
      showToast(`Veículo ${vehicleId === 'moto' ? 'Moto' : 'Carro'} atualizado.`, 'success');
    },
    [user, showToast]
  );

  // --- Vault Redemptions ---
  const addVaultRedemption = useCallback(
    async (input: Omit<VaultRedemption, 'id' | 'createdAt'>) => {
      if (!user) return;
      const item: VaultRedemption = {
        ...input,
        id: generateId('red'),
        description: input.description.slice(0, 200),
        createdAt: new Date().toISOString(),
      };
      const path = `users/${user.uid}/vaultRedemptions/${item.id}`;
      try {
        await setDoc(doc(db, 'users', user.uid, 'vaultRedemptions', item.id), {
          ...item,
          userId: user.uid,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
      showToast('Resgate registrado no Cofre de Reserva.', 'success');
    },
    [user, showToast]
  );

  const deleteVaultRedemption = useCallback(
    async (id: string) => {
      if (!user) return;
      const path = `users/${user.uid}/vaultRedemptions/${id}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'vaultRedemptions', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
      showToast('Resgate removido e saldo restaurado.', 'warning');
    },
    [user, showToast]
  );

  // --- Preventive Maintenance ---
  const addMaintenanceItem = useCallback(
    async (input: Omit<MaintenanceItem, 'id'>) => {
      if (!user) return;
      const newItem: MaintenanceItem = {
        ...input,
        id: generateId('mitem'),
        name: input.name.slice(0, 100),
      };
      const path = `users/${user.uid}/maintenanceItems/${newItem.id}`;
      try {
        await setDoc(
          doc(db, 'users', user.uid, 'maintenanceItems', newItem.id),
          stripUndefined({
            ...newItem,
            userId: user.uid,
          })
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
      showToast('Item de manutenção preventiva adicionado.', 'success');
    },
    [user, showToast]
  );

  const deleteMaintenanceItem = useCallback(
    async (id: string) => {
      if (!user) return;
      const path = `users/${user.uid}/maintenanceItems/${id}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'maintenanceItems', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
      showToast('Item preventivo removido.', 'warning');
    },
    [user, showToast]
  );

  const completeMaintenance = useCallback(
    async (params: {
      itemId?: string;
      vehicleId: VehicleType;
      itemName: string;
      odometerKm: number;
      amount: number;
      date: string;
      workshop?: string;
      notes?: string;
      paidFromVault: boolean;
    }) => {
      let vaultRedemptionId: string | undefined;
      let redemption: VaultRedemption | null = null;

      if (params.paidFromVault && params.amount > 0) {
        vaultRedemptionId = generateId('red');
        redemption = {
          id: vaultRedemptionId,
          date: params.date,
          vehicleId: params.vehicleId,
          category: 'manutencao',
          amount: params.amount,
          description: `Manutenção: ${params.itemName}`.slice(0, 200),
          createdAt: new Date().toISOString(),
        };
      }

      const log: MaintenanceLog = {
        id: generateId('mlog'),
        date: params.date,
        vehicleId: params.vehicleId,
        itemId: params.itemId,
        itemName: params.itemName.slice(0, 100),
        odometerKm: params.odometerKm,
        amount: params.amount,
        workshop: params.workshop ? params.workshop.slice(0, 100) : undefined,
        notes: params.notes ? params.notes.slice(0, 300) : undefined,
        paidFromVault: params.paidFromVault,
        vaultRedemptionId,
        createdAt: new Date().toISOString(),
      };

      const targetItem = params.itemId
        ? state.maintenanceItems.find((i) => i.id === params.itemId)
        : undefined;
      const vehicle = state.vehicles[params.vehicleId];
      const nextOdo = Math.max(vehicle.odometer, params.odometerKm);

      if (!user) return;
      const uid = user.uid;
      try {
        if (redemption) {
          await setDoc(doc(db, 'users', uid, 'vaultRedemptions', redemption.id), {
            ...redemption,
            userId: uid,
          });
        }
        await setDoc(
          doc(db, 'users', uid, 'maintenanceLogs', log.id),
          stripUndefined({ ...log, userId: uid })
        );
        if (targetItem) {
          await updateDoc(doc(db, 'users', uid, 'maintenanceItems', targetItem.id), {
            lastChangeKm: params.odometerKm,
            nextChangeKm: params.odometerKm + targetItem.intervalKm,
            lastChangeDate: params.date,
          });
        }
        if (nextOdo !== vehicle.odometer) {
          await syncVehicleOdometerCloud(uid, params.vehicleId, nextOdo);
        }
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.WRITE,
          `users/${uid}/maintenanceLogs/${log.id}`
        );
      }
      showToast('Troca registrada e próxima revisão programada!', 'success');
    },
    [state.maintenanceItems, state.vehicles, user, syncVehicleOdometerCloud, showToast]
  );

  const deleteMaintenanceLog = useCallback(
    async (id: string) => {
      if (!user) return;
      const target = state.maintenanceLogs.find((m) => m.id === id);
      if (!target) return;

      const uid = user.uid;
      try {
        await deleteDoc(doc(db, 'users', uid, 'maintenanceLogs', id));
        if (target.vaultRedemptionId) {
          await deleteDoc(
            doc(db, 'users', uid, 'vaultRedemptions', target.vaultRedemptionId)
          );
        }
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.DELETE,
          `users/${uid}/maintenanceLogs/${id}`
        );
      }
      showToast('Registro de manutenção excluído.', 'warning');
    },
    [state.maintenanceLogs, user, showToast]
  );

  // --- Route Plan ---
  const saveRoutePlan = useCallback(
    async (nextPlan: RoutePlan) => {
      if (!user) return;
      const boundedPlan: RoutePlan = {
        ...nextPlan,
        stops: nextPlan.stops.slice(0, 50),
        totalKm: Number(nextPlan.totalKm.toFixed(2)),
      };
      const uid = user.uid;
      const routeRef = doc(db, 'users', uid, 'routes', 'active');
      try {
        const snap = await getDoc(routeRef);
        if (snap.exists()) {
          await updateDoc(routeRef, {
            startPoint: boundedPlan.startPoint,
            stops: boundedPlan.stops,
            autoOptimize: boundedPlan.autoOptimize,
            totalKm: boundedPlan.totalKm,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(routeRef, {
            id: 'active',
            userId: uid,
            startPoint: boundedPlan.startPoint,
            stops: boundedPlan.stops,
            autoOptimize: boundedPlan.autoOptimize,
            totalKm: boundedPlan.totalKm,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.WRITE,
          `users/${uid}/routes/active`
        );
      }
    },
    [user]
  );

  // --- Settings & Bulk Operations ---
  const updateDailyGoal = useCallback(
    async (goal: number) => {
      if (!user) return;
      const safeGoal = Math.max(0, goal);
      const path = `users/${user.uid}`;
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          dailyNetGoal: safeGoal,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
      showToast('Meta diária atualizada.', 'success');
    },
    [user, showToast]
  );

  const replaceCloudState = useCallback(
    async (uid: string, targetState: AppState) => {
      const subcollections = [
        'shifts',
        'fuelLogs',
        'expenses',
        'maintenanceItems',
        'maintenanceLogs',
        'vaultRedemptions',
      ] as const;

      // Delete existing subcollection docs
      for (const colName of subcollections) {
        const snap = await getDocs(
          query(collection(db, 'users', uid, colName), where('userId', '==', uid))
        );
        const batch = writeBatch(db);
        let count = 0;
        snap.forEach((d) => {
          batch.delete(d.ref);
          count++;
        });
        if (count > 0) await batch.commit();
      }

      // Update profile goal
      await updateDoc(doc(db, 'users', uid), {
        dailyNetGoal: targetState.settings.dailyNetGoal,
        updatedAt: serverTimestamp(),
      });

      // Update vehicles
      for (const vId of ['moto', 'carro'] as VehicleType[]) {
        await setDoc(doc(db, 'users', uid, 'vehicles', vId), {
          ...targetState.vehicles[vId],
          userId: uid,
          updatedAt: serverTimestamp(),
        });
      }

      // Write routePlan
      await setDoc(doc(db, 'users', uid, 'routes', 'active'), {
        id: 'active',
        userId: uid,
        startPoint: targetState.routePlan?.startPoint || null,
        stops: (targetState.routePlan?.stops || []).slice(0, 50),
        autoOptimize: targetState.routePlan?.autoOptimize ?? true,
        totalKm: targetState.routePlan?.totalKm || 0,
        updatedAt: serverTimestamp(),
      });

      // Batch insert all collections
      const batch = writeBatch(db);
      targetState.shifts.forEach((s) => {
        batch.set(
          doc(db, 'users', uid, 'shifts', s.id),
          stripUndefined({ ...s, userId: uid, serverCreatedAt: serverTimestamp() })
        );
      });
      targetState.fuelLogs.forEach((f) => {
        batch.set(doc(db, 'users', uid, 'fuelLogs', f.id), {
          ...f,
          userId: uid,
          serverCreatedAt: serverTimestamp(),
        });
      });
      targetState.expenses.forEach((e) => {
        batch.set(
          doc(db, 'users', uid, 'expenses', e.id),
          stripUndefined({ ...e, userId: uid, serverCreatedAt: serverTimestamp() })
        );
      });
      targetState.maintenanceItems.forEach((m) => {
        batch.set(
          doc(db, 'users', uid, 'maintenanceItems', m.id),
          stripUndefined({ ...m, userId: uid })
        );
      });
      targetState.maintenanceLogs.forEach((ml) => {
        batch.set(
          doc(db, 'users', uid, 'maintenanceLogs', ml.id),
          stripUndefined({ ...ml, userId: uid })
        );
      });
      targetState.vaultRedemptions.forEach((vr) => {
        batch.set(doc(db, 'users', uid, 'vaultRedemptions', vr.id), {
          ...vr,
          userId: uid,
        });
      });
      await batch.commit();
    },
    []
  );

  const clearAllData = useCallback(async () => {
    if (!user) return;
    const empty = createEmptyState();
    try {
      await replaceCloudState(user.uid, empty);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    }
    showToast('Todos os dados foram limpos. Pronto para começar do zero.', 'info');
  }, [user, replaceCloudState, showToast]);

  const importState = useCallback(
    async (newState: AppState) => {
      if (!user) return;
      try {
        await replaceCloudState(user.uid, newState);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
      }
      showToast('Backup JSON importado com sucesso!', 'success');
    },
    [user, replaceCloudState, showToast]
  );

  return {
    state,
    user,
    authLoading,
    authError,
    signingIn,
    syncError,
    retryingSync,
    retrySync,
    toast,
    dismissToast,
    showToast,
    signInWithGoogle,
    signOutUser,
    addShift,
    updateShift,
    deleteShift,
    addFuel,
    updateFuel,
    deleteFuel,
    addExpense,
    updateExpense,
    deleteExpense,
    updateVehicle,
    addVaultRedemption,
    deleteVaultRedemption,
    addMaintenanceItem,
    deleteMaintenanceItem,
    completeMaintenance,
    deleteMaintenanceLog,
    saveRoutePlan,
    updateDailyGoal,
    clearAllData,
    importState,
  };
}
