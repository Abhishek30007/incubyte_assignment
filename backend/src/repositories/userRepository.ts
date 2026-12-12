import type { Queryable } from '../db/queryable';
import type { Role, User } from '../domain/types';

export interface NewUser {
  name: string;
  email: string;
  passwordHash: string;
}

export interface UserRepository {
  create(user: NewUser): Promise<User>;
  findByEmail(email: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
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
  };
}
