import type { Request, Response } from 'express';
import type { User } from '../domain/types';
import type { AuthResult, AuthService, LoginInput, RegisterInput } from '../services/authService';

const toPublicUser = ({ id, name, email, role }: User) => ({ id, name, email, role });

const toAuthResponse = ({ token, user }: AuthResult) => ({ token, user: toPublicUser(user) });

export function createAuthController(auth: AuthService) {
  return {
    async register(req: Request<object, unknown, RegisterInput>, res: Response): Promise<void> {
      res.status(201).json(toAuthResponse(await auth.register(req.body)));
    },

    async login(req: Request<object, unknown, LoginInput>, res: Response): Promise<void> {
      res.json(toAuthResponse(await auth.login(req.body)));
    },
  };
}

export type AuthController = ReturnType<typeof createAuthController>;
