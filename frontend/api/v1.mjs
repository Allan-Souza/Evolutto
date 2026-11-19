import { neon } from '@neondatabase/serverless';
import crypto from 'node:crypto';

let schemaInitialized = false;

function getSql() {
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!dbUrl) {
    throw new Error('DATABASE_URL environment variable is not configured');
  }
  return neon(dbUrl);
}

async function ensureSchema(sql) {
  if (schemaInitialized) return;

  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id VARCHAR(64) PRIMARY KEY,
      username VARCHAR(50) UNIQUE NOT NULL,
      password VARCHAR(255) NOT NULL,
      role VARCHAR(30) NOT NULL,
      avatar VARCHAR(50) DEFAULT 'lucideUser',
      current_xp INT DEFAULT 0,
      current_coins INT DEFAULT 0,
      level INT DEFAULT 1,
      debuff_counter INT DEFAULT 0,
      shop_status VARCHAR(20) DEFAULT 'ACTIVE',
      total_habits_completed INT DEFAULT 0,
      guardian_id VARCHAR(64) REFERENCES users(id)
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS habits (
      id VARCHAR(64) PRIMARY KEY,
      user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title VARCHAR(100) NOT NULL,
      description TEXT,
      type VARCHAR(20) NOT NULL,
      difficulty VARCHAR(20) NOT NULL,
      is_active BOOLEAN DEFAULT TRUE,
      streak INT DEFAULT 0
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS habit_logs (
      id VARCHAR(64) PRIMARY KEY,
      user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      habit_id VARCHAR(64) NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
      executed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      status VARCHAR(30) NOT NULL,
      xp_rewarded INT DEFAULT 0,
      coins_rewarded INT DEFAULT 0
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS rewards (
      id VARCHAR(64) PRIMARY KEY,
      creator_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title VARCHAR(100) NOT NULL,
      description TEXT,
      cost INT NOT NULL,
      is_active BOOLEAN DEFAULT TRUE
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS reward_purchases (
      id VARCHAR(64) PRIMARY KEY,
      reward_id VARCHAR(64) NOT NULL REFERENCES rewards(id) ON DELETE CASCADE,
      adventurer_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status VARCHAR(30) NOT NULL,
      purchased_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS missions (
      id VARCHAR(64) PRIMARY KEY,
      creator_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title VARCHAR(100) NOT NULL,
      description TEXT,
      type VARCHAR(20) NOT NULL,
      current_steps INT DEFAULT 0,
      total_steps INT NOT NULL,
      xp_reward INT NOT NULL,
      coin_reward INT NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
      related_habit_ids TEXT DEFAULT '[]',
      is_active BOOLEAN DEFAULT TRUE
    )
  `;

  schemaInitialized = true;
}

const JWT_SECRET = process.env.JWT_SECRET || 'evolutto-neon-vercel-jwt-secret-key-2026';

function signToken(userId, role) {
  const payload = Buffer.from(JSON.stringify({ sub: userId, role, exp: Date.now() + 86400000 })).toString('base64url');
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', JWT_SECRET).update(payload).digest('base64url');
  if (sig !== expected) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (data.exp && Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function checkPassword(password, stored) {
  if (!stored || !stored.startsWith('scrypt$')) return false;
  const [, salt, hash] = stored.split('$');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(derived, 'hex'));
}

function mapUser(row) {
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    avatar: row.avatar || 'lucideUser',
    currentXp: Number(row.current_xp || 0),
    currentCoins: Number(row.current_coins || 0),
    level: Number(row.level || 1),
    debuffCounter: Number(row.debuff_counter || 0),
    shopStatus: row.shop_status || 'ACTIVE',
    totalHabitsCompleted: Number(row.total_habits_completed || 0)
  };
}

function mapHabit(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description || '',
    type: row.type,
    difficulty: row.difficulty,
    isActive: row.is_active !== false,
    streak: Number(row.streak || 0)
  };
}

function mapReward(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description || '',
    cost: Number(row.cost),
    targetId: row.target_id
  };
}

function parseRelatedHabits(val) {
  if (Array.isArray(val)) return val;
  if (!val) return [];
  try {
    const parsed = JSON.parse(val);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function mapMission(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description || '',
    type: row.type,
    currentSteps: Number(row.current_steps || 0),
    totalSteps: Number(row.total_steps || 1),
    xpReward: Number(row.xp_reward || 0),
    coinReward: Number(row.coin_reward || 0),
    status: row.status,
    relatedHabitIds: parseRelatedHabits(row.related_habit_ids),
    targetId: row.target_id
  };
}

async function incrementMissionsForHabit(sql, userId, habitId) {
  const activeMissions = await sql`
    SELECT * FROM missions
    WHERE target_id = ${userId} AND status = 'ACTIVE' AND is_active = TRUE
  `;
  for (const m of activeMissions) {
    const related = parseRelatedHabits(m.related_habit_ids);
    if (related.length === 0 || related.includes(habitId)) {
      const nextSteps = Math.min(Number(m.current_steps || 0) + 1, Number(m.total_steps || 1));
      const nextStatus = nextSteps >= Number(m.total_steps || 1) ? 'COMPLETED' : 'ACTIVE';
      await sql`
        UPDATE missions
        SET current_steps = ${nextSteps}, status = ${nextStatus}
        WHERE id = ${m.id}
      `;
    }
  }
}

export default async function handler(req, res) {
  try {
    const sql = getSql();
    await ensureSchema(sql);

    const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const rewrittenSubpath = parsedUrl.searchParams.get('__path');
    const path = rewrittenSubpath
      ? `/api/v1/${rewrittenSubpath.replace(/^\/+/, '')}`
      : parsedUrl.pathname;
    const method = req.method.toUpperCase();
    const body = typeof req.body === 'string' && req.body ? JSON.parse(req.body) : (req.body || {});

    // --- AUTH ---
    if (path === '/api/v1/auth/register' && method === 'POST') {
      const username = String(body.username || '').trim();
      const password = String(body.password || '');
      const role = String(body.role || 'SOLO');
      if (!username || !password) {
        return res.status(400).json({ error: 'Username e senha são obrigatórios.' });
      }

      const existing = await sql`SELECT id FROM users WHERE LOWER(username) = LOWER(${username}) LIMIT 1`;
      if (existing.length > 0) {
        return res.status(400).json({ error: 'Username is already taken!' });
      }

      const id = crypto.randomUUID();
      const avatar = role === 'GUARDIAN' ? 'lucideShield' : 'lucideUser';
      const hashed = hashPassword(password);

      const inserted = await sql`
        INSERT INTO users (id, username, password, role, avatar, current_xp, current_coins, level, debuff_counter, shop_status, total_habits_completed)
        VALUES (${id}, ${username}, ${hashed}, ${role}, ${avatar}, 0, 0, 1, 0, 'ACTIVE', 0)
        RETURNING *
      `;
      const user = mapUser(inserted[0]);
      const token = signToken(user.id, user.role);
      return res.status(200).json({ token, user });
    }

    if (path === '/api/v1/auth/login' && method === 'POST') {
      const username = String(body.username || '').trim();
      const password = String(body.password || '');
      const rows = await sql`SELECT * FROM users WHERE LOWER(username) = LOWER(${username}) LIMIT 1`;
      if (rows.length === 0 || !checkPassword(password, rows[0].password)) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }
      const user = mapUser(rows[0]);
      const token = signToken(user.id, user.role);
      return res.status(200).json({ token, user });
    }

    // --- AUTHENTICATED ROUTES ---
    const tokenData = verifyToken(req.headers.authorization || req.headers.Authorization);
    if (!tokenData) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const userRows = await sql`SELECT * FROM users WHERE id = ${tokenData.sub} LIMIT 1`;
    if (userRows.length === 0) {
      return res.status(401).json({ error: 'User not found' });
    }
    const currentUser = userRows[0];

    // --- HABITS ---
    if (path === '/api/v1/habits' && method === 'GET') {
      const rows = await sql`SELECT * FROM habits WHERE user_id = ${currentUser.id} AND is_active = TRUE`;
      return res.status(200).json(rows.map(mapHabit));
    }

    if (path === '/api/v1/habits' && method === 'POST') {
      const id = crypto.randomUUID();
      const rows = await sql`
        INSERT INTO habits (id, user_id, title, description, type, difficulty, is_active, streak)
        VALUES (${id}, ${currentUser.id}, ${body.title}, ${body.description || ''}, ${body.type}, ${body.difficulty}, TRUE, 0)
        RETURNING *
      `;
      return res.status(200).json(mapHabit(rows[0]));
    }

    const habitExecMatch = path.match(/^\/api\/v1\/habits\/([^/]+)\/execute$/);
    if (habitExecMatch && method === 'POST') {
      const habitId = habitExecMatch[1];
      const hRows = await sql`SELECT * FROM habits WHERE id = ${habitId} AND user_id = ${currentUser.id} LIMIT 1`;
      if (hRows.length === 0) {
        return res.status(404).json({ error: 'Habit not found' });
      }
      const habit = hRows[0];
      let xpRewarded = 0;
      let coinsRewarded = 0;
      let status = 'COMPLETED';
      let nextXp = Number(currentUser.current_xp || 0);
      let nextCoins = Number(currentUser.current_coins || 0);
      let nextLevel = Number(currentUser.level || 1);
      let nextDebuff = Number(currentUser.debuff_counter || 0);
      let nextTotalCompleted = Number(currentUser.total_habits_completed || 0);
      let nextStreak = Number(habit.streak || 0);

      if (habit.type === 'GOOD') {
        nextStreak += 1;
        xpRewarded = habit.difficulty === 'HARD' ? 30 : habit.difficulty === 'MEDIUM' ? 20 : 10;
        coinsRewarded = habit.difficulty === 'HARD' ? 15 : habit.difficulty === 'MEDIUM' ? 10 : 5;

        if (currentUser.guardian_id) {
          status = 'PENDING_APPROVAL';
        } else {
          nextXp += xpRewarded;
          nextCoins += coinsRewarded;
          nextTotalCompleted += 1;
          const xpTarget = nextLevel * 1000;
          if (nextXp >= xpTarget) {
            nextLevel += 1;
            nextXp -= xpTarget;
          }
          await incrementMissionsForHabit(sql, currentUser.id, habit.id);
        }
      } else {
        nextStreak = 0;
        if (currentUser.role === 'SOLO') {
          nextXp = Math.max(0, nextXp - 10);
          nextCoins = Math.max(0, nextCoins - 10);
        } else {
          nextDebuff += 1;
        }
      }

      await sql`UPDATE habits SET streak = ${nextStreak} WHERE id = ${habit.id}`;
      await sql`
        UPDATE users
        SET current_xp = ${nextXp}, current_coins = ${nextCoins}, level = ${nextLevel},
            debuff_counter = ${nextDebuff}, total_habits_completed = ${nextTotalCompleted}
        WHERE id = ${currentUser.id}
      `;

      const logId = crypto.randomUUID();
      await sql`
        INSERT INTO habit_logs (id, user_id, habit_id, executed_at, status, xp_rewarded, coins_rewarded)
        VALUES (${logId}, ${currentUser.id}, ${habit.id}, NOW(), ${status}, ${xpRewarded}, ${coinsRewarded})
      `;

      return res.status(200).json({
        logId,
        status,
        xpRewarded: status === 'PENDING_APPROVAL' ? 0 : xpRewarded,
        coinsRewarded: status === 'PENDING_APPROVAL' ? 0 : coinsRewarded,
        newTotalXp: nextXp,
        newTotalCoins: nextCoins,
        currentDebuffCounter: nextDebuff
      });
    }

    const habitItemMatch = path.match(/^\/api\/v1\/habits\/([^/]+)$/);
    if (habitItemMatch && method === 'PUT') {
      const habitId = habitItemMatch[1];
      const rows = await sql`
        UPDATE habits
        SET title = ${body.title}, description = ${body.description || ''}, type = ${body.type}, difficulty = ${body.difficulty}
        WHERE id = ${habitId} AND user_id = ${currentUser.id}
        RETURNING *
      `;
      if (rows.length === 0) return res.status(404).json({ error: 'Habit not found' });
      return res.status(200).json(mapHabit(rows[0]));
    }

    if (habitItemMatch && method === 'DELETE') {
      const habitId = habitItemMatch[1];
      await sql`UPDATE habits SET is_active = FALSE WHERE id = ${habitId} AND user_id = ${currentUser.id}`;
      return res.status(204).end();
    }

    // --- REWARDS / SHOP ---
    if (path === '/api/v1/rewards/me' && method === 'GET') {
      const rows = await sql`SELECT * FROM rewards WHERE target_id = ${currentUser.id} AND is_active = TRUE`;
      return res.status(200).json(rows.map(mapReward));
    }

    if (path === '/api/v1/rewards' && method === 'POST') {
      let targetId = currentUser.id;
      if (currentUser.role === 'SOLO') {
        targetId = currentUser.id;
      } else if (currentUser.role === 'GUARDIAN') {
        const advRows = await sql`SELECT * FROM users WHERE id = ${body.targetId} AND guardian_id = ${currentUser.id} LIMIT 1`;
        if (advRows.length === 0) return res.status(403).json({ error: 'Unauthorized' });
        targetId = advRows[0].id;
      } else {
        return res.status(403).json({ error: 'Unauthorized' });
      }

      const id = crypto.randomUUID();
      const rows = await sql`
        INSERT INTO rewards (id, creator_id, target_id, title, description, cost, is_active)
        VALUES (${id}, ${currentUser.id}, ${targetId}, ${body.title}, ${body.description || ''}, ${Number(body.cost)}, TRUE)
        RETURNING *
      `;
      return res.status(200).json(mapReward(rows[0]));
    }

    if (path === '/api/v1/rewards/pending' && method === 'GET') {
      const rows = await sql`
        SELECT p.id, p.status, p.purchased_at, p.adventurer_id, r.title AS reward_title, r.cost, u.username AS adventurer_username
        FROM reward_purchases p
        JOIN rewards r ON r.id = p.reward_id
        JOIN users u ON u.id = p.adventurer_id
        WHERE r.creator_id = ${currentUser.id} AND p.status = 'PENDING_DELIVERY'
        ORDER BY p.purchased_at DESC
      `;
      return res.status(200).json(
        rows.map(row => ({
          id: row.id,
          rewardTitle: row.reward_title,
          cost: Number(row.cost),
          adventurerId: row.adventurer_id,
          adventurerUsername: row.adventurer_username,
          status: row.status,
          purchasedAt: row.purchased_at
        }))
      );
    }

    const deliverMatch = path.match(/^\/api\/v1\/rewards\/purchases\/([^/]+)\/deliver$/);
    if (deliverMatch && method === 'POST') {
      const purchaseId = deliverMatch[1];
      await sql`
        UPDATE reward_purchases p
        SET status = 'DELIVERED'
        FROM rewards r
        WHERE p.id = ${purchaseId} AND p.reward_id = r.id AND r.creator_id = ${currentUser.id}
      `;
      return res.status(200).end();
    }

    const rewardBuyMatch = path.match(/^\/api\/v1\/rewards\/([^/]+)\/buy$/);
    if (rewardBuyMatch && method === 'POST') {
      const rewardId = rewardBuyMatch[1];
      const rRows = await sql`SELECT * FROM rewards WHERE id = ${rewardId} AND target_id = ${currentUser.id} AND is_active = TRUE LIMIT 1`;
      if (rRows.length === 0) return res.status(404).json({ error: 'Reward not available' });
      const reward = rRows[0];
      const coins = Number(currentUser.current_coins || 0);
      if (coins < Number(reward.cost)) {
        return res.status(400).json({ error: 'Not enough coins' });
      }

      const newCoins = coins - Number(reward.cost);
      await sql`UPDATE users SET current_coins = ${newCoins} WHERE id = ${currentUser.id}`;

      const purchaseId = crypto.randomUUID();
      const initialStatus = currentUser.role === 'SOLO' || !currentUser.guardian_id ? 'DELIVERED' : 'PENDING_DELIVERY';
      const pRows = await sql`
        INSERT INTO reward_purchases (id, reward_id, adventurer_id, status, purchased_at)
        VALUES (${purchaseId}, ${reward.id}, ${currentUser.id}, ${initialStatus}, NOW())
        RETURNING *
      `;
      return res.status(200).json({
        id: pRows[0].id,
        rewardTitle: reward.title,
        cost: Number(reward.cost),
        adventurerId: currentUser.id,
        adventurerUsername: currentUser.username,
        status: initialStatus,
        purchasedAt: pRows[0].purchased_at
      });
    }

    const rewardItemMatch = path.match(/^\/api\/v1\/rewards\/([^/]+)$/);
    if (rewardItemMatch && method === 'PUT') {
      const rewardId = rewardItemMatch[1];
      const rows = await sql`
        UPDATE rewards
        SET title = ${body.title}, description = ${body.description || ''}, cost = ${Number(body.cost)}
        WHERE id = ${rewardId} AND creator_id = ${currentUser.id}
        RETURNING *
      `;
      if (rows.length === 0) return res.status(404).json({ error: 'Reward not found' });
      return res.status(200).json(mapReward(rows[0]));
    }

    if (rewardItemMatch && method === 'DELETE') {
      const rewardId = rewardItemMatch[1];
      await sql`UPDATE rewards SET is_active = FALSE WHERE id = ${rewardId} AND creator_id = ${currentUser.id}`;
      return res.status(200).end();
    }

    // --- MISSIONS ---
    if (path === '/api/v1/missions/me' && method === 'GET') {
      const rows = await sql`SELECT * FROM missions WHERE target_id = ${currentUser.id} AND is_active = TRUE`;
      return res.status(200).json(rows.map(mapMission));
    }

    if (path === '/api/v1/missions' && method === 'POST') {
      let targetId = currentUser.id;
      if (currentUser.role === 'SOLO') {
        targetId = currentUser.id;
      } else if (currentUser.role === 'GUARDIAN') {
        const advRows = await sql`SELECT * FROM users WHERE id = ${body.targetId} AND guardian_id = ${currentUser.id} LIMIT 1`;
        if (advRows.length === 0) return res.status(403).json({ error: 'Unauthorized' });
        targetId = advRows[0].id;
      } else {
        return res.status(403).json({ error: 'Unauthorized' });
      }

      const id = crypto.randomUUID();
      const totalSteps = Math.max(1, Number(body.totalSteps || 1));
      const xpReward = Math.max(1, Number(body.xpReward || 50));
      const coinReward = Math.max(0, Number(body.coinReward || 0));
      const relatedJson = JSON.stringify(Array.isArray(body.relatedHabitIds) ? body.relatedHabitIds : []);

      const rows = await sql`
        INSERT INTO missions (id, creator_id, target_id, title, description, type, current_steps, total_steps, xp_reward, coin_reward, status, related_habit_ids, is_active)
        VALUES (${id}, ${currentUser.id}, ${targetId}, ${body.title}, ${body.description || ''}, ${body.type || 'DAILY'}, 0, ${totalSteps}, ${xpReward}, ${coinReward}, 'ACTIVE', ${relatedJson}, TRUE)
        RETURNING *
      `;
      return res.status(200).json(mapMission(rows[0]));
    }

    const missionClaimMatch = path.match(/^\/api\/v1\/missions\/([^/]+)\/claim$/);
    if (missionClaimMatch && method === 'POST') {
      const missionId = missionClaimMatch[1];
      const mRows = await sql`SELECT * FROM missions WHERE id = ${missionId} AND target_id = ${currentUser.id} AND is_active = TRUE LIMIT 1`;
      if (mRows.length === 0 || mRows[0].status !== 'COMPLETED') {
        return res.status(400).json({ error: 'Mission is not ready to be claimed' });
      }
      const mission = mRows[0];
      await sql`UPDATE missions SET status = 'CLAIMED' WHERE id = ${mission.id}`;

      let nextXp = Number(currentUser.current_xp || 0) + Number(mission.xp_reward || 0);
      const nextCoins = Number(currentUser.current_coins || 0) + Number(mission.coin_reward || 0);
      let nextLevel = Number(currentUser.level || 1);

      while (nextXp >= nextLevel * 1000) {
        nextXp -= nextLevel * 1000;
        nextLevel += 1;
      }

      await sql`
        UPDATE users
        SET current_xp = ${nextXp}, current_coins = ${nextCoins}, level = ${nextLevel}
        WHERE id = ${currentUser.id}
      `;

      return res.status(200).json({
        missionId: mission.id,
        xpRewarded: Number(mission.xp_reward),
        coinsRewarded: Number(mission.coin_reward),
        newTotalXp: nextXp,
        newTotalCoins: nextCoins,
        newLevel: nextLevel,
        currentDebuffCounter: Number(currentUser.debuff_counter || 0)
      });
    }

    const missionItemMatch = path.match(/^\/api\/v1\/missions\/([^/]+)$/);
    if (missionItemMatch && method === 'PUT') {
      const missionId = missionItemMatch[1];
      const existing = await sql`SELECT * FROM missions WHERE id = ${missionId} AND creator_id = ${currentUser.id} LIMIT 1`;
      if (existing.length === 0) return res.status(404).json({ error: 'Mission not found' });

      const m = existing[0];
      const totalSteps = Math.max(1, Number(body.totalSteps || 1));
      const xpReward = Math.max(1, Number(body.xpReward || 50));
      const coinReward = Math.max(0, Number(body.coinReward || 0));
      const relatedJson = JSON.stringify(Array.isArray(body.relatedHabitIds) ? body.relatedHabitIds : []);
      let nextSteps = Number(m.current_steps || 0);
      let nextStatus = m.status;
      if (nextStatus !== 'CLAIMED') {
        if (nextSteps >= totalSteps) {
          nextSteps = totalSteps;
          nextStatus = 'COMPLETED';
        } else {
          nextStatus = 'ACTIVE';
        }
      }

      const rows = await sql`
        UPDATE missions
        SET title = ${body.title}, description = ${body.description || ''}, type = ${body.type || m.type},
            total_steps = ${totalSteps}, current_steps = ${nextSteps}, xp_reward = ${xpReward},
            coin_reward = ${coinReward}, status = ${nextStatus}, related_habit_ids = ${relatedJson}
        WHERE id = ${missionId}
        RETURNING *
      `;
      return res.status(200).json(mapMission(rows[0]));
    }

    if (missionItemMatch && method === 'DELETE') {
      const missionId = missionItemMatch[1];
      await sql`UPDATE missions SET is_active = FALSE WHERE id = ${missionId} AND creator_id = ${currentUser.id}`;
      return res.status(200).end();
    }

    // --- PARENTAL ---
    if (path === '/api/v1/parental/adventurers' && method === 'GET') {
      const rows = await sql`SELECT * FROM users WHERE guardian_id = ${currentUser.id}`;
      return res.status(200).json(rows.map(mapUser));
    }

    if (path === '/api/v1/parental/link' && method === 'POST') {
      if (currentUser.role !== 'GUARDIAN') {
        return res.status(403).json({ error: 'Only guardians can link adventurers.' });
      }
      const advUsername = String(body.username || '').trim();
      const advRows = await sql`SELECT * FROM users WHERE LOWER(username) = LOWER(${advUsername}) AND role = 'ADVENTURER' LIMIT 1`;
      if (advRows.length === 0) {
        return res.status(404).json({ error: 'Adventurer username not found' });
      }
      const updated = await sql`
        UPDATE users SET guardian_id = ${currentUser.id} WHERE id = ${advRows[0].id} RETURNING *
      `;
      return res.status(200).json(mapUser(updated[0]));
    }

    const advPardonMatch = path.match(/^\/api\/v1\/parental\/adventurer\/([^/]+)\/pardon$/);
    if (advPardonMatch && method === 'POST') {
      const advId = advPardonMatch[1];
      await sql`UPDATE users SET debuff_counter = 0 WHERE id = ${advId} AND guardian_id = ${currentUser.id}`;
      return res.status(204).end();
    }

    const advLogsMatch = path.match(/^\/api\/v1\/parental\/adventurer\/([^/]+)\/logs$/);
    if (advLogsMatch && method === 'GET') {
      const advId = advLogsMatch[1];
      const advCheck = await sql`SELECT id FROM users WHERE id = ${advId} AND guardian_id = ${currentUser.id} LIMIT 1`;
      if (advCheck.length === 0) return res.status(403).json({ error: 'Unauthorized' });

      const logs = await sql`
        SELECT l.id, l.executed_at, l.status, l.xp_rewarded, l.coins_rewarded, h.title AS habit_title
        FROM habit_logs l
        JOIN habits h ON h.id = l.habit_id
        WHERE l.user_id = ${advId}
        ORDER BY l.executed_at DESC
        LIMIT 10
      `;
      return res.status(200).json(
        logs.map(l => ({
          id: l.id,
          habitTitle: l.habit_title,
          executedAt: l.executed_at,
          status: l.status,
          xpRewarded: Number(l.xp_rewarded || 0),
          coinsRewarded: Number(l.coins_rewarded || 0)
        }))
      );
    }

    const advHabitsMatch = path.match(/^\/api\/v1\/parental\/adventurer\/([^/]+)\/habits$/);
    if (advHabitsMatch && method === 'GET') {
      const advId = advHabitsMatch[1];
      const advCheck = await sql`SELECT id FROM users WHERE id = ${advId} AND guardian_id = ${currentUser.id} LIMIT 1`;
      if (advCheck.length === 0) return res.status(403).json({ error: 'Unauthorized' });

      const rows = await sql`
        SELECT * FROM habits WHERE user_id = ${advId} AND is_active = TRUE AND type = 'GOOD'
      `;
      return res.status(200).json(rows.map(mapHabit));
    }

    const reviewMatch = path.match(/^\/api\/v1\/parental\/review\/([^/]+)$/);
    if (reviewMatch && method === 'POST') {
      const logId = reviewMatch[1];
      const isApproved = parsedUrl.searchParams.get('approved') === 'true';
      const lRows = await sql`
        SELECT l.*, h.type AS habit_type, u.guardian_id, u.current_xp, u.current_coins, u.level, u.total_habits_completed
        FROM habit_logs l
        JOIN habits h ON h.id = l.habit_id
        JOIN users u ON u.id = l.user_id
        WHERE l.id = ${logId}
        LIMIT 1
      `;
      if (lRows.length === 0) return res.status(404).json({ error: 'Habit log not found' });
      const log = lRows[0];
      if (log.guardian_id !== currentUser.id) return res.status(403).json({ error: 'Unauthorized' });
      if (log.status !== 'PENDING_APPROVAL') return res.status(400).json({ error: 'Not pending approval' });

      if (isApproved) {
        await sql`UPDATE habit_logs SET status = 'COMPLETED' WHERE id = ${logId}`;
        let nextXp = Number(log.current_xp || 0) + Number(log.xp_rewarded || 0);
        const nextCoins = Number(log.current_coins || 0) + Number(log.coins_rewarded || 0);
        let nextLevel = Number(log.level || 1);
        const nextTotal = Number(log.total_habits_completed || 0) + 1;
        if (nextXp >= nextLevel * 1000) {
          nextXp -= nextLevel * 1000;
          nextLevel += 1;
        }
        await sql`
          UPDATE users
          SET current_xp = ${nextXp}, current_coins = ${nextCoins}, level = ${nextLevel}, total_habits_completed = ${nextTotal}
          WHERE id = ${log.user_id}
        `;
        if (log.habit_type === 'GOOD') {
          await incrementMissionsForHabit(sql, log.user_id, log.habit_id);
        }
      } else {
        await sql`UPDATE habit_logs SET status = 'REJECTED' WHERE id = ${logId}`;
      }
      return res.status(200).end();
    }

    return res.status(404).json({ error: `Route not found: ${method} ${path}` });
  } catch (err) {
    console.error('Vercel API Error:', err);
    return res.status(500).json({ error: err.message || 'Internal Server Error' });
  }
}
