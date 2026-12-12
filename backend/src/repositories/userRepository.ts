import type { Queryable } from '../db/queryable';
import type { Role, User } from '../domain/types';

export interface NewUser {
  name: string;
  email: string;
  passwordHash: string;
}

export interface UpsertResult {
  user: User;
  created: boolean;
}

export interface UserRepository {
  create(user: NewUser): Promise<User>;
  findByEmail(email: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
  /** Inserts an admin, or promotes the existing user with that email and resets their password. */
  upsertAdmin(user: NewUser): Promise<UpsertResult>;
}

interface UserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: Role;
  created_at: Date;
}

const USER_COLUMNS = 'id, name, email, password_hash, role, created_at';

const toUser = (row: UserRow): User => ({
  id: row.id,
  name: row.name,
  email: row.email,
  passwordHash: row.password_hash,
  role: row.role,
  createdAt: row.created_at,
});

export function createUserRepository(db: Queryable): UserRepository {
  return {
    async create({ name, email, passwordHash }) {
      const { rows } = await db.query<UserRow>(
        `INSERT INTO users (name, email, password_hash)
         VALUES ($1, $2, $3)
         RETURNING ${USER_COLUMNS}`,
        [name, email, passwordHash],
      );
      const [row] = rows;
      if (!row) throw new Error('INSERT INTO users returned no row');
      return toUser(row);
    },

    async findByEmail(email) {
      const { rows } = await db.query<UserRow>(
        `SELECT ${USER_COLUMNS} FROM users WHERE lower(email) = lower($1)`,
        [email],
      );
      const [row] = rows;
      return row ? toUser(row) : null;
    },

    async findById(id) {
      const { rows } = await db.query<UserRow>(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [
        id,
      ]);
      const [row] = rows;
      return row ? toUser(row) : null;
    },

    async upsertAdmin({ name, email, passwordHash }) {
      // xmax = 0 only for a freshly inserted row, which tells insert and update apart.
      const { rows } = await db.query<UserRow & { created: boolean }>(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ($1, $2, $3, 'admin')
         ON CONFLICT ((lower(email)))
         DO UPDATE SET role = 'admin', password_hash = EXCLUDED.password_hash
         RETURNING ${USER_COLUMNS}, (xmax = 0) AS created`,
        [name, email, passwordHash],
      );
      const [row] = rows;
      if (!row) throw new Error('Admin upsert returned no row');
      return { user: toUser(row), created: row.created };
    },
  };
}
