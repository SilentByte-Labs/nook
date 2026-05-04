import "hono";

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image?: string | null;
  createdAt: Date;
  updatedAt: Date;
};

declare module "hono" {
  interface ContextVariableMap {
    user: AuthUser;
  }
}
