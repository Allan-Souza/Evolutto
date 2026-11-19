import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { delay } from 'rxjs/operators';

interface StoredUser {
  id: string;
  username: string;
  password?: string;
  role: string;
  avatar: string;
  currentXp: number;
  currentCoins: number;
  level: number;
  debuffCounter: number;
  shopStatus: string;
  totalHabitsCompleted: number;
  guardianId?: string | null;
}

const STORAGE_KEYS = {
  USERS: 'evolutto_cloud_users',
  HABITS: 'evolutto_cloud_habits',
  LOGS: 'evolutto_cloud_logs',
  REWARDS: 'evolutto_cloud_rewards',
  PURCHASES: 'evolutto_cloud_purchases',
  MISSIONS: 'evolutto_cloud_missions'
};

function loadList<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveList<T>(key: string, list: T[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

function uuid(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : 'id-' + Math.random().toString(36).substring(2, 11) + '-' + Date.now();
}

export const vercelDemoInterceptor: HttpInterceptorFn = (req, next) => {
  const isLocal =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  if (isLocal || !req.url.includes('/api/v1/')) {
    return next(req);
  }

  const url = new URL(req.url);
  const path = url.pathname;
  const method = req.method.toUpperCase();
  const body: any = req.body || {};

  const authHeader = req.headers.get('Authorization') || '';
  const tokenUserId = authHeader.startsWith('Bearer cloud-jwt-')
    ? authHeader.replace('Bearer cloud-jwt-', '')
    : '';

  const users = loadList<StoredUser>(STORAGE_KEYS.USERS);
  const currentUser = users.find(u => u.id === tokenUserId) || null;

  const incrementMissionsForHabit = (userId: string, habitId: string) => {
    const missions = loadList<any>(STORAGE_KEYS.MISSIONS);
    let changed = false;
    for (const m of missions) {
      if (m.isActive !== false && m.targetId === userId && m.status === 'ACTIVE') {
        const related: string[] = m.relatedHabitIds || [];
        if (related.length === 0 || related.includes(habitId)) {
          m.currentSteps = Math.min((m.currentSteps || 0) + 1, m.totalSteps);
          if (m.currentSteps >= m.totalSteps) {
            m.status = 'COMPLETED';
          }
          changed = true;
        }
      }
    }
    if (changed) {
      saveList(STORAGE_KEYS.MISSIONS, missions);
    }
  };

  // --- AUTH ---
  if (path === '/api/v1/auth/register' && method === 'POST') {
    const existing = users.find(u => u.username.toLowerCase() === String(body.username || '').toLowerCase());
    if (existing) {
      return throwError(() => ({ status: 400, error: { error: 'Nome de usuário já está em uso.' } }));
    }
    const newUser: StoredUser = {
      id: uuid(),
      username: body.username,
      password: body.password,
      role: body.role || 'SOLO',
      avatar: body.role === 'GUARDIAN' ? 'lucideShield' : 'lucideUser',
      currentXp: 0,
      currentCoins: 0,
      level: 1,
      debuffCounter: 0,
      shopStatus: 'ACTIVE',
      totalHabitsCompleted: 0,
      guardianId: null
    };
    users.push(newUser);
    saveList(STORAGE_KEYS.USERS, users);
    const { password, ...userProfile } = newUser;
    return of(new HttpResponse({ status: 200, body: { token: `cloud-jwt-${newUser.id}`, user: userProfile } })).pipe(delay(150));
  }

  if (path === '/api/v1/auth/login' && method === 'POST') {
    const found = users.find(
      u => u.username.toLowerCase() === String(body.username || '').toLowerCase() && u.password === body.password
    );
    if (!found) {
      return throwError(() => ({ status: 401, error: { error: 'Usuário ou senha inválidos.' } }));
    }
    const { password, ...userProfile } = found;
    return of(new HttpResponse({ status: 200, body: { token: `cloud-jwt-${found.id}`, user: userProfile } })).pipe(delay(150));
  }

  if (!currentUser) {
    return throwError(() => ({ status: 401, error: { error: 'Não autenticado.' } }));
  }

  // --- HABITS ---
  if (path === '/api/v1/habits' && method === 'GET') {
    const habits = loadList<any>(STORAGE_KEYS.HABITS).filter(h => h.userId === currentUser.id && h.isActive !== false);
    return of(new HttpResponse({ status: 200, body: habits })).pipe(delay(100));
  }

  if (path === '/api/v1/habits' && method === 'POST') {
    const habits = loadList<any>(STORAGE_KEYS.HABITS);
    const newHabit = {
      id: uuid(),
      userId: currentUser.id,
      title: body.title,
      description: body.description || '',
      type: body.type,
      difficulty: body.difficulty,
      isActive: true,
      streak: 0
    };
    habits.push(newHabit);
    saveList(STORAGE_KEYS.HABITS, habits);
    return of(new HttpResponse({ status: 200, body: newHabit })).pipe(delay(120));
  }

  const habitExecMatch = path.match(/^\/api\/v1\/habits\/([^/]+)\/execute$/);
  if (habitExecMatch && method === 'POST') {
    const habitId = habitExecMatch[1];
    const habits = loadList<any>(STORAGE_KEYS.HABITS);
    const habit = habits.find(h => h.id === habitId && h.userId === currentUser.id);
    if (!habit) {
      return throwError(() => ({ status: 404, error: { error: 'Hábito não encontrado.' } }));
    }

    let xpRewarded = 0;
    let coinsRewarded = 0;
    let status = 'COMPLETED';

    if (habit.type === 'GOOD') {
      habit.streak = (habit.streak || 0) + 1;
      xpRewarded = habit.difficulty === 'HARD' ? 30 : habit.difficulty === 'MEDIUM' ? 20 : 10;
      coinsRewarded = habit.difficulty === 'HARD' ? 15 : habit.difficulty === 'MEDIUM' ? 10 : 5;

      if (currentUser.guardianId) {
        status = 'PENDING_APPROVAL';
      } else {
        currentUser.currentXp += xpRewarded;
        currentUser.currentCoins += coinsRewarded;
        currentUser.totalHabitsCompleted += 1;
        const xpTarget = currentUser.level * 1000;
        if (currentUser.currentXp >= xpTarget) {
          currentUser.level += 1;
          currentUser.currentXp -= xpTarget;
        }
        incrementMissionsForHabit(currentUser.id, habit.id);
      }
    } else {
      habit.streak = 0;
      if (currentUser.role === 'SOLO') {
        currentUser.currentXp = Math.max(0, currentUser.currentXp - 10);
        currentUser.currentCoins = Math.max(0, currentUser.currentCoins - 10);
      } else {
        currentUser.debuffCounter += 1;
      }
    }

    saveList(STORAGE_KEYS.HABITS, habits);
    saveList(STORAGE_KEYS.USERS, users);

    const logs = loadList<any>(STORAGE_KEYS.LOGS);
    const log = {
      id: uuid(),
      userId: currentUser.id,
      habitId: habit.id,
      habitTitle: habit.title,
      executedAt: new Date().toISOString(),
      status,
      xpRewarded,
      coinsRewarded
    };
    logs.unshift(log);
    saveList(STORAGE_KEYS.LOGS, logs);

    return of(
      new HttpResponse({
        status: 200,
        body: {
          logId: log.id,
          status,
          xpRewarded: status === 'PENDING_APPROVAL' ? 0 : xpRewarded,
          coinsRewarded: status === 'PENDING_APPROVAL' ? 0 : coinsRewarded,
          newTotalXp: currentUser.currentXp,
          newTotalCoins: currentUser.currentCoins,
          currentDebuffCounter: currentUser.debuffCounter
        }
      })
    ).pipe(delay(120));
  }

  const habitItemMatch = path.match(/^\/api\/v1\/habits\/([^/]+)$/);
  if (habitItemMatch && method === 'PUT') {
    const habitId = habitItemMatch[1];
    const habits = loadList<any>(STORAGE_KEYS.HABITS);
    const habit = habits.find(h => h.id === habitId && h.userId === currentUser.id);
    if (!habit) return throwError(() => ({ status: 404 }));
    habit.title = body.title;
    habit.description = body.description || '';
    habit.type = body.type;
    habit.difficulty = body.difficulty;
    saveList(STORAGE_KEYS.HABITS, habits);
    return of(new HttpResponse({ status: 200, body: habit })).pipe(delay(100));
  }

  if (habitItemMatch && method === 'DELETE') {
    const habitId = habitItemMatch[1];
    const habits = loadList<any>(STORAGE_KEYS.HABITS);
    const habit = habits.find(h => h.id === habitId && h.userId === currentUser.id);
    if (habit) {
      habit.isActive = false;
      saveList(STORAGE_KEYS.HABITS, habits);
    }
    return of(new HttpResponse({ status: 200, body: null })).pipe(delay(100));
  }

  // --- REWARDS / SHOP ---
  if (path === '/api/v1/rewards/me' && method === 'GET') {
    const rewards = loadList<any>(STORAGE_KEYS.REWARDS).filter(r => r.targetId === currentUser.id && r.isActive !== false);
    return of(new HttpResponse({ status: 200, body: rewards })).pipe(delay(100));
  }

  if (path === '/api/v1/rewards' && method === 'POST') {
    const rewards = loadList<any>(STORAGE_KEYS.REWARDS);
    const targetId = currentUser.role === 'SOLO' ? currentUser.id : body.targetId;
    const reward = {
      id: uuid(),
      creatorId: currentUser.id,
      targetId,
      title: body.title,
      description: body.description || '',
      cost: Number(body.cost),
      isActive: true
    };
    rewards.push(reward);
    saveList(STORAGE_KEYS.REWARDS, rewards);
    return of(new HttpResponse({ status: 200, body: reward })).pipe(delay(100));
  }

  const rewardBuyMatch = path.match(/^\/api\/v1\/rewards\/([^/]+)\/buy$/);
  if (rewardBuyMatch && method === 'POST') {
    const rewardId = rewardBuyMatch[1];
    const rewards = loadList<any>(STORAGE_KEYS.REWARDS);
    const reward = rewards.find(r => r.id === rewardId && r.targetId === currentUser.id && r.isActive !== false);
    if (!reward || currentUser.currentCoins < reward.cost) {
      return throwError(() => ({ status: 400, error: { error: 'Moedas insuficientes.' } }));
    }
    currentUser.currentCoins -= reward.cost;
    saveList(STORAGE_KEYS.USERS, users);

    const purchases = loadList<any>(STORAGE_KEYS.PURCHASES);
    const purchase = {
      id: uuid(),
      rewardId: reward.id,
      creatorId: reward.creatorId,
      rewardTitle: reward.title,
      cost: reward.cost,
      adventurerId: currentUser.id,
      adventurerUsername: currentUser.username,
      status: currentUser.role === 'SOLO' || !currentUser.guardianId ? 'DELIVERED' : 'PENDING_DELIVERY',
      purchasedAt: new Date().toISOString()
    };
    purchases.unshift(purchase);
    saveList(STORAGE_KEYS.PURCHASES, purchases);
    return of(new HttpResponse({ status: 200, body: purchase })).pipe(delay(120));
  }

  if (path === '/api/v1/rewards/pending' && method === 'GET') {
    const purchases = loadList<any>(STORAGE_KEYS.PURCHASES).filter(
      p => p.creatorId === currentUser.id && p.status === 'PENDING_DELIVERY'
    );
    return of(new HttpResponse({ status: 200, body: purchases })).pipe(delay(100));
  }

  const deliverMatch = path.match(/^\/api\/v1\/rewards\/purchases\/([^/]+)\/deliver$/);
  if (deliverMatch && method === 'POST') {
    const purchaseId = deliverMatch[1];
    const purchases = loadList<any>(STORAGE_KEYS.PURCHASES);
    const purchase = purchases.find(p => p.id === purchaseId);
    if (purchase) {
      purchase.status = 'DELIVERED';
      saveList(STORAGE_KEYS.PURCHASES, purchases);
    }
    return of(new HttpResponse({ status: 200, body: null })).pipe(delay(100));
  }

  const rewardItemMatch = path.match(/^\/api\/v1\/rewards\/([^/]+)$/);
  if (rewardItemMatch && method === 'PUT') {
    const rewardId = rewardItemMatch[1];
    const rewards = loadList<any>(STORAGE_KEYS.REWARDS);
    const reward = rewards.find(r => r.id === rewardId && r.creatorId === currentUser.id);
    if (!reward) return throwError(() => ({ status: 404 }));
    reward.title = body.title;
    reward.description = body.description || '';
    reward.cost = Number(body.cost);
    saveList(STORAGE_KEYS.REWARDS, rewards);
    return of(new HttpResponse({ status: 200, body: reward })).pipe(delay(100));
  }

  if (rewardItemMatch && method === 'DELETE') {
    const rewardId = rewardItemMatch[1];
    const rewards = loadList<any>(STORAGE_KEYS.REWARDS);
    const reward = rewards.find(r => r.id === rewardId && r.creatorId === currentUser.id);
    if (reward) {
      reward.isActive = false;
      saveList(STORAGE_KEYS.REWARDS, rewards);
    }
    return of(new HttpResponse({ status: 200, body: null })).pipe(delay(100));
  }

  // --- MISSIONS ---
  if (path === '/api/v1/missions/me' && method === 'GET') {
    const missions = loadList<any>(STORAGE_KEYS.MISSIONS).filter(m => m.targetId === currentUser.id && m.isActive !== false);
    return of(new HttpResponse({ status: 200, body: missions })).pipe(delay(100));
  }

  if (path === '/api/v1/missions' && method === 'POST') {
    const missions = loadList<any>(STORAGE_KEYS.MISSIONS);
    const targetId = currentUser.role === 'SOLO' ? currentUser.id : body.targetId;
    const mission = {
      id: uuid(),
      creatorId: currentUser.id,
      targetId,
      title: body.title,
      description: body.description || '',
      type: body.type || 'DAILY',
      currentSteps: 0,
      totalSteps: Math.max(1, Number(body.totalSteps || 1)),
      xpReward: Math.max(1, Number(body.xpReward || 50)),
      coinReward: Math.max(0, Number(body.coinReward || 20)),
      status: 'ACTIVE',
      relatedHabitIds: body.relatedHabitIds || [],
      isActive: true
    };
    missions.push(mission);
    saveList(STORAGE_KEYS.MISSIONS, missions);
    return of(new HttpResponse({ status: 200, body: mission })).pipe(delay(100));
  }

  const missionClaimMatch = path.match(/^\/api\/v1\/missions\/([^/]+)\/claim$/);
  if (missionClaimMatch && method === 'POST') {
    const missionId = missionClaimMatch[1];
    const missions = loadList<any>(STORAGE_KEYS.MISSIONS);
    const mission = missions.find(m => m.id === missionId && m.targetId === currentUser.id && m.status === 'COMPLETED');
    if (!mission) return throwError(() => ({ status: 400 }));

    mission.status = 'CLAIMED';
    saveList(STORAGE_KEYS.MISSIONS, missions);

    currentUser.currentXp += mission.xpReward;
    currentUser.currentCoins += mission.coinReward;
    while (currentUser.currentXp >= currentUser.level * 1000) {
      currentUser.currentXp -= currentUser.level * 1000;
      currentUser.level += 1;
    }
    saveList(STORAGE_KEYS.USERS, users);

    return of(
      new HttpResponse({
        status: 200,
        body: {
          missionId: mission.id,
          xpRewarded: mission.xpReward,
          coinsRewarded: mission.coinReward,
          newTotalXp: currentUser.currentXp,
          newTotalCoins: currentUser.currentCoins,
          newLevel: currentUser.level,
          currentDebuffCounter: currentUser.debuffCounter
        }
      })
    ).pipe(delay(120));
  }

  const missionItemMatch = path.match(/^\/api\/v1\/missions\/([^/]+)$/);
  if (missionItemMatch && method === 'PUT') {
    const missionId = missionItemMatch[1];
    const missions = loadList<any>(STORAGE_KEYS.MISSIONS);
    const mission = missions.find(m => m.id === missionId && m.creatorId === currentUser.id);
    if (!mission) return throwError(() => ({ status: 404 }));
    mission.title = body.title;
    mission.description = body.description || '';
    mission.type = body.type || mission.type;
    mission.totalSteps = Math.max(1, Number(body.totalSteps || 1));
    mission.xpReward = Math.max(1, Number(body.xpReward || 50));
    mission.coinReward = Math.max(0, Number(body.coinReward || 0));
    mission.relatedHabitIds = body.relatedHabitIds || [];
    if (mission.status !== 'CLAIMED') {
      if (mission.currentSteps >= mission.totalSteps) {
        mission.currentSteps = mission.totalSteps;
        mission.status = 'COMPLETED';
      } else {
        mission.status = 'ACTIVE';
      }
    }
    saveList(STORAGE_KEYS.MISSIONS, missions);
    return of(new HttpResponse({ status: 200, body: mission })).pipe(delay(100));
  }

  if (missionItemMatch && method === 'DELETE') {
    const missionId = missionItemMatch[1];
    const missions = loadList<any>(STORAGE_KEYS.MISSIONS);
    const mission = missions.find(m => m.id === missionId && m.creatorId === currentUser.id);
    if (mission) {
      mission.isActive = false;
      saveList(STORAGE_KEYS.MISSIONS, missions);
    }
    return of(new HttpResponse({ status: 200, body: null })).pipe(delay(100));
  }

  // --- PARENTAL ---
  if (path === '/api/v1/parental/adventurers' && method === 'GET') {
    const advs = users.filter(u => u.guardianId === currentUser.id);
    return of(new HttpResponse({ status: 200, body: advs })).pipe(delay(100));
  }

  if (path === '/api/v1/parental/link' && method === 'POST') {
    const adv = users.find(
      u => u.username.toLowerCase() === String(body.username || '').toLowerCase() && u.role === 'ADVENTURER'
    );
    if (!adv) {
      return throwError(() => ({ status: 404, error: { error: 'Aventureiro não encontrado.' } }));
    }
    adv.guardianId = currentUser.id;
    saveList(STORAGE_KEYS.USERS, users);
    return of(new HttpResponse({ status: 200, body: adv })).pipe(delay(100));
  }

  const advLogsMatch = path.match(/^\/api\/v1\/parental\/adventurer\/([^/]+)\/logs$/);
  if (advLogsMatch && method === 'GET') {
    const advId = advLogsMatch[1];
    const logs = loadList<any>(STORAGE_KEYS.LOGS).filter(l => l.userId === advId).slice(0, 10);
    return of(new HttpResponse({ status: 200, body: logs })).pipe(delay(100));
  }

  const advHabitsMatch = path.match(/^\/api\/v1\/parental\/adventurer\/([^/]+)\/habits$/);
  if (advHabitsMatch && method === 'GET') {
    const advId = advHabitsMatch[1];
    const habits = loadList<any>(STORAGE_KEYS.HABITS).filter(
      h => h.userId === advId && h.isActive !== false && h.type === 'GOOD'
    );
    return of(new HttpResponse({ status: 200, body: habits })).pipe(delay(100));
  }

  const advPardonMatch = path.match(/^\/api\/v1\/parental\/adventurer\/([^/]+)\/pardon$/);
  if (advPardonMatch && method === 'POST') {
    const advId = advPardonMatch[1];
    const adv = users.find(u => u.id === advId && u.guardianId === currentUser.id);
    if (adv) {
      adv.debuffCounter = 0;
      saveList(STORAGE_KEYS.USERS, users);
    }
    return of(new HttpResponse({ status: 204, body: null })).pipe(delay(100));
  }

  const reviewMatch = path.match(/^\/api\/v1\/parental\/review\/([^/]+)$/);
  if (reviewMatch && method === 'POST') {
    const logId = reviewMatch[1];
    const approved = url.searchParams.get('approved') === 'true';
    const logs = loadList<any>(STORAGE_KEYS.LOGS);
    const log = logs.find(l => l.id === logId);
    if (log && log.status === 'PENDING_APPROVAL') {
      const adv = users.find(u => u.id === log.userId);
      if (approved && adv) {
        log.status = 'COMPLETED';
        adv.currentXp += log.xpRewarded;
        adv.currentCoins += log.coinsRewarded;
        adv.totalHabitsCompleted += 1;
        if (adv.currentXp >= adv.level * 1000) {
          adv.currentXp -= adv.level * 1000;
          adv.level += 1;
        }
        saveList(STORAGE_KEYS.USERS, users);
        incrementMissionsForHabit(adv.id, log.habitId);
      } else {
        log.status = 'REJECTED';
      }
      saveList(STORAGE_KEYS.LOGS, logs);
    }
    return of(new HttpResponse({ status: 200, body: null })).pipe(delay(100));
  }

  return next(req);
};
